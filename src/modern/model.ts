import { merc, clamp } from '../utils/geoMath'
import { create } from 'zustand'
import type { FeatureCollection } from 'geojson'
import type { Coord, CameraView } from '../types/map'
import { loadJSON } from '../utils/dataLoader'
import { atlas } from '../store/useAtlasStore'

export type Area = {
  code: string
  parent: string
  name: string
  level: 'province' | 'city' | 'county'
  center: Coord
  bbox: [number, number, number, number]
}
export type Landform = { name: string; kind: string; coord: Coord; rank: number; angle?: number }
export type Spot = { name: string; coord: Coord; kind: string; historical?: boolean }
export type Mode = 'admin' | 'terrain' | 'transport' | 'street'
export type Status = 'off' | 'loading' | 'ready' | 'partial' | 'unavailable' | 'overview'
export const china = '100000'
const national: Area = {
  code: china,
  parent: '',
  name: '中国',
  level: 'province',
  center: [104, 35],
  bbox: [71, 2.5, 137, 55.5],
}
export const levelName = { province: '省级', city: '地级', county: '区县' }
export const modeName = {
  admin: '行政区划',
  terrain: '自然地理',
  transport: '交通干线',
  street: '街道地图',
}
export const kindName: Record<string, string> = {
  mountain: '山脉',
  peak: '山峰',
  basin: '盆地',
  river: '河流',
  lake: '湖泊',
  plain: '平原',
  sea: '海域',
  desert: '沙漠',
  plateau: '高原',
}
export const shortName = (name: string) =>
  name.replace(/(壮族自治区|维吾尔自治区|回族自治区|自治区|特别行政区|省|市)$/, '')
export const byCode = new Map<string, Area>([[china, national]])
export const children = new Map<string, Area[]>()
export const shapes = new Map<string, FeatureCollection>()
export const townPoints = new Map<string, Record<string, Coord>>()
export const towns = new Map<string, string[]>()
export const transport: Partial<Record<'rail' | 'roads', FeatureCollection>> = {}
export let landforms: Landform[] = []
export function pathTo(code: string) {
  const chain: Area[] = []
  let a = byCode.get(code)
  while (a) {
    chain.unshift(a)
    a = byCode.get(a.parent)
  }
  return chain
}
export function address(code: string) {
  return pathTo(code)
    .slice(1)
    .map((p) => p.name)
    .join(' · ')
}
const root = '/data/modern/'
let setup: Promise<void> | undefined
async function loadIndex() {
  const [areas, geo, labels, streets, points] = await Promise.all([
    loadJSON<Area[]>(root + 'index.json'),
    loadJSON<FeatureCollection>(root + 'shapes/100000.json'),
    loadJSON<Landform[]>(root + 'physical.json'),
    loadJSON<Record<string, string[]>>(root + 'towns.json'),
    import.meta.env.HAS_TOWN_POINTS
      ? loadJSON<Record<string, Record<string, Coord>>>(root + 'town-points.json')
      : ({} as Record<string, Record<string, Coord>>),
  ])
  for (const a of areas) {
    byCode.set(a.code, a)
    if (!children.has(a.parent)) children.set(a.parent, [])
    children.get(a.parent)!.push(a)
  }
  landforms = labels
  shapes.set(china, geo)
  for (const [k, list] of Object.entries(streets)) towns.set(k, list)
  for (const [k, row] of Object.entries(points)) townPoints.set(k, row)
}
export function getIndex() {
  return (setup ??= loadIndex().catch((err) => {
    setup = undefined
    throw err
  }))
}
const pending = new Set<string>()
export function fetchShape(code: string) {
  if (!children.has(code) || pending.has(code) || shapes.has(code)) return
  pending.add(code)
  loadJSON<FeatureCollection>(root + 'shapes/' + code + '.json')
    .then((f) => {
      shapes.set(code, f)
      atlas().map?.render()
    })
    .catch(() => useModern.setState({ warning: '部分区划轮廓加载失败，请刷新重试。' }))
    .finally(() => pending.delete(code))
}
function fetchLines() {
  for (const k of ['rail', 'roads'] as const) {
    if (transport[k]) continue
    loadJSON<FeatureCollection>(root + k + '.geojson')
      .then((f) => {
        transport[k] = f
        atlas().map?.render()
      })
      .catch(() => useModern.setState({ warning: '交通线暂未加载，请重试。' }))
  }
}

type State = {
  active: string
  mode: Mode
  ready: boolean
  warning: string
  query: string
  spot: Spot | null
  status: Status
  nearby: Spot[]
  labels: boolean
  rivers: boolean
  provinceBorders: boolean
  borders: boolean
  rail: boolean
  roads: boolean
  select: (code: string, mode?: Mode, spot?: Spot) => void
  switchMode: (mode: Mode) => void
  locate: (p: Spot) => void
}
export const useModern = create<State>((set, get) => ({
  active: china,
  mode: 'admin',
  ready: false,
  query: '',
  warning: '',
  spot: null,
  status: 'off',
  nearby: [],
  labels: true,
  rivers: true,
  provinceBorders: true,
  borders: true,
  rail: true,
  roads: true,
  select: (code, mode, spot) => {
    const target = byCode.get(code)
    if (!target) return
    const prev = get()
    const next = mode ?? (prev.mode === 'street' ? 'admin' : prev.mode)
    for (const a of pathTo(code)) fetchShape(a.code)
    if (next === 'transport') fetchLines()
    set({
      active: code,
      query: '',
      spot: spot ?? null,
      mode: next,
      status: next === 'street' ? 'loading' : 'off',
      warning: '',
      nearby: [],
    })
    atlas().set({ panel: null, pin: null, drawer: innerWidth > 760 })
    fitModern()
    linkTo(code, next, spot)
  },
  switchMode: (mode) => {
    const s = get()
    if (mode === s.mode) {
      fitModern()
      return
    }
    if (mode === 'transport') fetchLines()
    if (mode === 'street' && s.mode !== 'street') {
      const m = atlas().map
      if (!s.spot && s.active === china && (!m || m.zoom() < 4.5))
        return s.select('110000', 'street')
      const pos =
        !s.spot && m && ((s.active === china && m.zoom() >= 4.5) || m.zoom() >= 11)
          ? mapCenter()
          : undefined
      set({ mode, query: '', warning: '', status: 'loading', nearby: [] })
      if (pos) m?.flyTo({ center: pos, zoom: 13.4 })
      else fitModern()
    } else {
      set({
        mode,
        query: '',
        warning: '',
        status: 'off',
        spot: s.spot?.historical || (mode === 'admin' && s.spot?.kind === townKind) ? s.spot : null,
        nearby: [],
      })
      if (s.mode === 'street' || s.spot) fitModern()
    }
    linkTo(s.active, mode, get().spot ?? undefined)
  },
  locate: (spot) => {
    const isStreet = get().mode === 'street'
    set({ spot, query: '' })
    atlas().set({ panel: null, drawer: innerWidth > 760 })
    const m = atlas().map
    m?.flyTo({ center: spot.coord, zoom: isStreet ? Math.max(15.4, m.zoom()) : 6.6 })
    linkTo(get().active, get().mode, spot)
  },
}))
export const modern = useModern.getState
export function mapCenter(): Coord {
  const a = atlas()
  const right =
    a.drawer && innerWidth > 760 ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 16 : 0
  return (
    a.map?.unproject(
      (innerWidth - right + (innerWidth > 760 ? 45 : 0)) / 2,
      innerWidth > 760
        ? (innerHeight - 11) / 2
        : (innerHeight + 58 - (a.drawer ? innerHeight * 0.4 + 84 : 83)) / 2,
    ) ?? national.center
  )
}
// Center on the ancient marker with room to see the surrounding district.
function districtZoom(area: Area, point: Coord) {
  const [x, y, u, v] = area.bbox,
    [cx, cy] = merc(point),
    [left, bottom] = merc([x, y]),
    [right, top] = merc([u, v])
  const wide = innerWidth > 760
  const w =
    innerWidth -
    (wide && atlas().drawer ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 65 : 20)
  const h = Math.max(150, innerHeight - 180)
  const scale = Math.min(w / Math.max(cx - left, right - cx), h / Math.max(cy - top, bottom - cy))
  return clamp(Math.log2(scale / 1150), 7.5, 11.6)
}
export function fitModern(ms = 660) {
  const s = modern(),
    a = byCode.get(s.active) ?? national
  let [x, y, u, v] = a.bbox
  if (a.code === '460000') {
    x = 108.3
    y = 17.7
    u = 111.3
    v = 20.4
  }
  const dx = (u - x) * 0.085,
    dy = (v - y) * 0.085
  const view: CameraView =
    s.mode === 'street'
      ? {
          center: s.spot?.coord ?? a.center,
          zoom: s.spot?.historical ? 13.8 : s.spot ? (s.spot.kind === townKind ? 14 : 15.4) : 13.4,
        }
      : s.spot
        ? {
            center: s.spot.coord,
            zoom: s.spot.historical
              ? districtZoom(a, s.spot.coord)
              : s.spot.kind === townKind
                ? 11.3
                : 6.6,
          }
        : {
            center: a.center,
            zoom: 4,
            bounds:
              a.code === china
                ? [
                    [71, 2],
                    [137, 55.5],
                  ]
                : [
                    [x - dx, y - dy],
                    [u + dx, v + dy],
                  ],
          }
  atlas().map?.flyTo(view, ms)
}
export const townKind = '参考位置'
export function townSpot(code: string, name: string): Spot | undefined {
  const coord = townPoints.get(code)?.[name]
  if (Array.isArray(coord)) return { coord, name, kind: townKind }
}
export function clearSpot() {
  const s = modern()
  useModern.setState({ spot: null })
  linkTo(s.active, s.mode)
}
function linkTo(code: string, mode: Mode, spot?: Spot) {
  const q = new URLSearchParams(location.search)
  q.set('mode', 'modern')
  q.set('area', code)
  q.set('view', mode)
  if (spot?.kind === townKind) q.set('town', spot.name)
  else q.delete('town')
  q.delete('battle')
  q.delete('place')
  const s = atlas()
  if (s.historyView) {
    q.set('era', s.data.dynasties[s.index].id)
    if (s.current) q.set('year', String(s.current.year))
    else q.delete('year')
  }
  history.replaceState(null, '', '?' + q)
}
export function leaveModern() {
  if (new URLSearchParams(location.search).get('mode') !== 'modern') return
  const q = new URLSearchParams(location.search)
  for (const key of ['mode', 'area', 'view', 'town']) q.delete(key)
  const s = atlas(),
    d = s.data.dynasties[s.index]
  if (d) {
    q.set('era', d.id)
    if (s.current) q.set('year', String(s.current.year))
    else q.set('mode', 'overview')
  }
  history.replaceState(null, '', '?' + q)
}
export async function showModern(code = china, view = 'admin', fromHistory = false) {
  const s = atlas()
  s.openModern(fromHistory)
  try {
    await getIndex()
    if (!atlas().modern) return
    useModern.setState({ ready: true })
    const mode: Mode = ['admin', 'terrain', 'transport', 'street'].includes(view)
      ? (view as Mode)
      : 'admin'
    const to = byCode.has(code) ? code : china
    const pin = atlas().historyView?.pin
    const town = new URLSearchParams(location.search).get('town')
    modern().select(
      to === china && mode === 'street' ? '110000' : to,
      mode,
      pin
        ? { name: pin.name, coord: pin.coord, kind: '历史地名', historical: true }
        : town
          ? townSpot(to, town)
          : undefined,
    )
  } catch {
    useModern.setState({ warning: '地图资料加载失败，请刷新页面重试。' })
  }
}
