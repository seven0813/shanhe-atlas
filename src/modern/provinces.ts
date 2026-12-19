import type { FeatureCollection } from 'geojson'
import { create } from 'zustand'
import { atlas } from '../store/useAtlasStore'
import type { Coord } from '../types/map'
import { ink, serif, type View } from '../utils/canvas'
import { merc } from '../utils/geoMath'
import { china, mapCenter, modern, shapes, shortName, useModern } from './model'

export const localZoom = 5.1
const detailZoom = 7.1
const bands = 2048
type Province = { name: string; rows: Map<number, number[]> }
let overview: Province[] | undefined, detailed: Province[] | undefined
let requested = false
let current: Province[] = []
let cursor: Coord | undefined
export const useProvince = create(() => ({
  visible: false,
  center: '',
  hover: '',
  selected: '',
}))

// Index edges by Mercator latitude band. Both the stroke and the point-in-polygon
// test use the same coordinates, including islands, holes and enclaves.
function index(data: FeatureCollection) {
  const regions: Province[] = []
  for (const { properties, geometry } of data.features) {
    if (!properties?.code || (geometry.type !== 'MultiPolygon' && geometry.type !== 'Polygon'))
      continue
    const rows = new Map<number, number[]>()
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    for (const polygon of polygons)
      for (const ring of polygon) {
        let [x, y] = merc(ring[0] as Coord)
        for (let i = 1; i < ring.length; i++) {
          const [u, w] = merc(ring[i] as Coord)
          const last = Math.floor(Math.max(y, w) * bands)
          for (let r = Math.floor(Math.min(y, w) * bands); r <= last; r++) {
            let row = rows.get(r)
            if (!row) rows.set(r, (row = []))
            row.push(x, y, u, w)
          }
          x = u
          y = w
        }
      }
    regions.push({ name: properties.name, rows })
  }
  return regions
}

async function loadDetail() {
  requested = true
  try {
    const response = await fetch('/data/modern/provinces.json')
    if (!response.ok) throw new Error('province data')
    detailed = index(await response.json())
    atlas().map?.render()
  } catch {
    useModern.setState({ warning: '详细省界未载入，暂用概览边界。请刷新重试。' })
  }
}

function provinceAt(point: Coord) {
  const [x, y] = merc(point)
  for (const region of current) {
    const row = region.rows.get(Math.floor(y * bands))
    if (!row) continue
    let inside = false
    for (let i = 0; i < row.length; i += 4) {
      const a = row[i],
        b = row[i + 1],
        c = row[i + 2],
        d = row[i + 3]
      if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) inside = !inside
    }
    if (inside) return region.name
  }
  return ''
}

export function trackProvince(pos?: Coord) {
  cursor = pos
  const prev = useProvince.getState()
  const map = atlas().map
  const hover = pos && prev.visible && map ? provinceAt(map.unproject(...pos)) : ''
  if (prev.hover !== hover) useProvince.setState({ hover })
}

function readout(v: View) {
  const prev = useProvince.getState()
  const visible = current.length > 0
  const center = visible ? provinceAt(mapCenter()) : ''
  const hover = visible && cursor ? provinceAt(v.m.unproject(...cursor)) : ''
  const spot = modern().spot
  const selected = visible && spot ? provinceAt(spot.coord) : ''
  if (
    prev.visible !== visible ||
    prev.center !== center ||
    prev.hover !== hover ||
    prev.selected !== selected
  )
    useProvince.setState({ visible, center, hover, selected })
}

// Sample only the visible map, so a province can still be named when its
// capital is off-screen. Look for wide interior stretches away from edges.
function labelProvinces(v: View, left: number, top: number, scale: number, color: string) {
  const mobile = innerWidth <= 760,
    drawer = atlas().drawer
  const right =
    innerWidth - (!mobile && drawer ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 45 : 12)
  const bottom = innerHeight - (mobile && drawer ? innerHeight * 0.4 : 0) - 106
  const start = mobile ? 145 : 175,
    step = mobile ? 16 : 20
  const size = mobile ? 16 : 19
  const spot = modern().spot
  const pin = spot && v.project(spot.coord)
  type Label = { name: string; x: number; y: number; score: number; width: number }
  const labels: Label[] = []
  for (const region of current) {
    const options: Label[] = []
    for (let y = start; y < bottom; y += step) {
      const w = top + y / scale,
        row = region.rows.get(Math.floor(w * bands))
      if (!row) continue
      const cuts: number[] = []
      for (let i = 0; i < row.length; i += 4) {
        const a = row[i],
          b = row[i + 1],
          c = row[i + 2],
          d = row[i + 3]
        if (b > w !== d > w) cuts.push((a + ((w - b) * (c - a)) / (d - b) - left) * scale)
      }
      cuts.sort((a, b) => a - b)
      for (let i = 1; i < cuts.length; i += 2) {
        const l = Math.max(cuts[i - 1], y < 260 || y > bottom - 180 ? (mobile ? 55 : 86) : 16)
        const r = Math.min(cuts[i], right)
        if (r - l < 2 * size + 20) continue
        const name =
          r - l > region.name.length * (size + 2) + 20 ? region.name : shortName(region.name)
        const width = name.length * (size + 2) + 8
        if (r - l < width + 9) continue
        const x = (l + r) / 2
        if (
          pin &&
          Math.abs(pin[0] - x) < 146 + width / 2 &&
          y < pin[1] + 22 &&
          y > pin[1] - (spot?.historical ? 245 : 117)
        )
          continue
        const gap = Math.min(y - start + step, bottom - y + step)
        const score = Math.min(r - l, gap * 3) - Math.abs(y - (start + bottom) / 2) * 0.2
        options.push({ name, x, y, score, width })
      }
    }
    options.sort((a, b) => b.score - a.score)
    const best = options.find(({ x, y, width }) =>
      [-1, 1].every((dir) =>
        [-1, 1].every(
          (side) =>
            provinceAt(v.m.unproject(x + side * width * 0.49, y + dir * (size * 0.65))) ===
            region.name,
        ),
      ),
    )
    if (best) labels.push(best)
  }
  if (labels.length < 2) return
  for (const { name, x, y, width } of labels)
    if (v.text(x, y, width, size + 6)) ink(v.ctx, name, x, y, size, color, serif, 700, 2)
}

export function drawProvinces(v: View) {
  const national = shapes.get(china)
  if (!modern().provinceBorders || v.z < localZoom || !national) {
    current = []
    readout(v)
    return
  }
  if (v.z >= detailZoom && !requested) void loadDetail()
  overview ??= index(national)
  current = v.z >= detailZoom && detailed ? detailed : overview
  readout(v)
  const { ctx } = v
  const night = atlas().night
  const [left, top] = merc(v.m.unproject(0, 0))
  const scale = 512 * 2 ** v.z
  const right = left + innerWidth / scale,
    bottom = top + innerHeight / scale
  const first = Math.floor(top * bands),
    last = Math.floor(bottom * bands)
  const color = night ? '#ffb6dc' : '#78285f'
  ctx.save()
  ctx.beginPath()
  for (const region of current)
    for (let r = first; r <= last; r++) {
      const row = region.rows.get(r)
      if (!row) continue
      for (let i = 0; i < row.length; i += 4) {
        const a = row[i],
          b = row[i + 1],
          c = row[i + 2],
          d = row[i + 3]
        if (
          Math.max(a, c) < left ||
          Math.min(a, c) > right ||
          Math.max(b, d) < top ||
          Math.min(b, d) > bottom
        )
          continue
        if (r > first && Math.min(b, d) * bands < r) continue
        ctx.moveTo((a - left) * scale, (b - top) * scale)
        ctx.lineTo((c - left) * scale, (d - top) * scale)
      }
    }
  ctx.lineCap = 'round'
  ctx.lineWidth = v.z < 7 ? 4.5 : 5.8
  ctx.strokeStyle = night ? '#281e2a' : '#fff8e6'
  ctx.stroke()
  ctx.lineWidth = v.z < 7 ? 2.2 : 3
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()
  if (modern().labels) labelProvinces(v, left, top, scale, color)
}
