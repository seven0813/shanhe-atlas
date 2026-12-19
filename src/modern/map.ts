import { atlas } from '../store/useAtlasStore'
import { dot, ink, feature, serif, sans, type View } from '../utils/canvas'
import { drawWater, type Overlays } from '../components/TerritoryLayer'
import {
  modern,
  useModern,
  townPoints,
  townSpot,
  pathTo,
  byCode,
  china,
  fetchShape,
  shapes,
  landforms,
  kindName,
  transport,
  shortName,
  type Area,
} from './model'
import type { Coord } from '../types/map'
import type { Geometry } from 'geojson'
import { drawProvinces, localZoom } from './provinces'
import { drawStreets } from './streets'

const palette = [
  '#deb877',
  '#79b3aa',
  '#dfa294',
  '#98adce',
  '#bda3c5',
  '#c9c57e',
  '#89b89a',
  '#d7b38c',
]
const tones: Record<string, number> = {
  '11': 2,
  '12': 0,
  '13': 3,
  '14': 1,
  '15': 5,
  '21': 4,
  '22': 2,
  '23': 6,
  '31': 2,
  '32': 1,
  '33': 5,
  '34': 0,
  '35': 1,
  '36': 4,
  '37': 2,
  '41': 5,
  '42': 3,
  '43': 6,
  '44': 2,
  '45': 0,
  '46': 4,
  '50': 0,
  '51': 2,
  '52': 4,
  '53': 1,
  '54': 5,
  '61': 2,
  '62': 6,
  '63': 3,
  '64': 0,
  '65': 0,
  '71': 3,
  '81': 5,
  '82': 6,
}
const boxes: { a: Area; g: Geometry }[] = []
function contains([x, y]: Coord, ring: number[][]) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [d, e] = ring[j]
    if (b > y !== e > y && x < ((d - a) * (y - b)) / (e - b) + a) inside = !inside
  }
  return inside
}
export function hitArea(pt: Coord) {
  for (let i = boxes.length - 1; i >= 0; i--) {
    const { a, g } = boxes[i]
    const [x, y, X, Y] = a.bbox
    if (pt[0] < x || pt[0] > X || pt[1] < y || pt[1] > Y) continue
    const parts =
      g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
    if (parts.some((p) => contains(pt, p[0]) && !p.slice(1).some((r) => contains(pt, r)))) return a
  }
}
const nationalLabels: Record<string, Coord> = {
  '11': [116.3, 40.35],
  '12': [117.8, 39.17],
  '13': [115.16, 38.3],
  '14': [112, 37.57],
  '15': [113, 43],
  '21': [122.8, 41.22],
  '22': [126.4, 43.55],
  '23': [127, 48.25],
  '31': [121.5, 31.3],
  '32': [119.18, 33.48],
  '33': [120.1, 29.03],
  '34': [117.3, 31.45],
  '35': [117.88, 26.14],
  '36': [115.7, 27.5],
  '37': [118.5, 36.14],
  '41': [113.8, 33.88],
  '42': [112.5, 30.9],
  '43': [111.83, 27.6],
  '44': [113.67, 23.79],
  '45': [108.4, 23.5],
  '46': [109.8, 19.2],
  '50': [107.65, 29.93],
  '51': [102.7, 30.5],
  '52': [106.5, 26.98],
  '53': [101, 24.8],
  '54': [87.4, 31.5],
  '61': [108.8, 35.45],
  '62': [103.6, 36.1],
  '63': [96, 35.4],
  '64': [106.2, 37.6],
  '65': [85.3, 41.6],
  '71': [121, 23.6],
}
function administrativeLabel(v: View, a: Area, selected: boolean) {
  const { ctx, z, project, text, hits } = v
  const province = a.level === 'province',
    county = a.level === 'county',
    national = province && z < 4.8
  const nm = national ? shortName(a.name) : a.name
  const [x, y] = project((national && nationalLabels[a.code.slice(0, 2)]) || a.center)
  const size =
    (innerWidth <= 760 ? -2 : 0) +
    (national ? (z < 3 ? 13 : 15) : county ? 13 : 15) +
    (selected ? 2 : 0)
  const w = nm.length * (size + 0.8) + 3
  if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) return
  const off = w / 2 + 7
  const options = national
    ? [
        [0, 0],
        [off, 0],
        [-off, 0],
        [0, 18],
        [0, -18],
      ]
    : [
        [off, 0],
        [-off, 0],
        [0, -15],
        [0, 15],
      ]
  const pos = options.find(
    ([u, b]) =>
      x + u - w / 2 > 0 &&
      x + u + w / 2 < innerWidth &&
      text(x + u / 2, y + b / 2, w + (u ? 11 : 0), size + 2 + (b ? 10 : 0)),
  )
  if (!pos) return
  const [u, b] = pos
  if (!national || u || b)
    dot(ctx, [x, y], selected ? 4 : 3, selected ? '#b63822' : '#573c28', '#fff1d3', 1)
  ink(
    ctx,
    nm,
    x + u,
    y + b,
    size,
    selected ? (atlas().night ? '#ffb67f' : '#882816') : '#ffefd6',
    national ? serif : sans,
    selected || national ? 700 : 550,
    0.6,
  )
  hits.push({
    x: x + u / 2,
    y: y + b / 2,
    w: w + (u ? 14 : 0),
    h: size + (b ? 13 : 6),
    hint: [!province && byCode.get(a.code.slice(0, 2) + '0000')?.name, a.name, '点击查看']
      .filter(Boolean)
      .join(' · '),
    click: () => modern().select(a.code),
  })
}
function geoLabels(v: View, waterOnly: boolean) {
  const { project, ctx, text, z, hits } = v
  for (const p of landforms) {
    const water = ['river', 'lake', 'sea'].includes(p.kind)
    if ((water && !modern().rivers) || (waterOnly && !water) || z < ([0, 0, 4.7, 6.1][p.rank] ?? 0))
      continue
    const [x, y] = project(p.coord)
    if (x < 4 || x > innerWidth - 4 || y < 60 || y > innerHeight - 58) continue
    const size = (p.rank === 1 && !water ? 16 : 13) - (innerWidth < 760 ? 2 : 0),
      spacing = p.rank === 1 ? 3 : 1
    const w = p.name.length * (size + spacing)
    const a = ((p.angle ?? 0) * Math.PI) / 180
    const bw = Math.abs(w * Math.cos(a)) + Math.abs(size * Math.sin(a)),
      bh = Math.abs(w * Math.sin(a)) + Math.abs(size * Math.cos(a))
    if (!text(x, y, bw, bh)) continue
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    ink(
      ctx,
      p.name,
      0,
      0,
      size,
      water ? '#a5c3ce' : atlas().night ? '#eadabc' : '#674829',
      serif,
      650,
      spacing,
    )
    ctx.restore()
    hits.push({
      x,
      y,
      w: bw + 2,
      h: bh + 4,
      hint: p.name + ' · ' + kindName[p.kind],
      click: () => modern().locate({ name: p.name, kind: kindName[p.kind], coord: p.coord }),
    })
  }
}
function drawTowns(v: View, a: Area) {
  const row = townPoints.get(a.code)
  if (!row) return
  for (const [name, p] of Object.entries(row)) {
    const [x, y] = v.project(p)
    if (x < 0 || y < 62 || x > innerWidth || y > innerHeight - 70) continue
    const w = name.length * 12 + 10
    if (!v.text(x + w / 2, y, w, 14)) continue
    dot(v.ctx, [x, y], 2.6, '#276464', '#fff4de', 1)
    ink(v.ctx, name, x + w / 2 + 1, y, 12, atlas().night ? '#b5ebdf' : '#21564b', sans, 500)
    v.hits.push({
      x: x + w / 2,
      y,
      w,
      h: 18,
      hint: name + ' · 参考位置',
      click: () => modern().select(a.code, 'admin', townSpot(a.code, name)),
    })
  }
}
export function renderModern(v: View, o: Overlays) {
  const s = modern(),
    night = atlas().night
  const { ctx, z, m } = v
  boxes.length = 0
  if (!s.ready) return
  const actual = s.mode === 'street' && z >= 8
  if (actual && drawStreets(v, drawProvinces)) return
  const showLocal = s.mode === 'admin' || s.mode === 'street'
  if (s.mode === 'street' && !actual && s.status !== 'overview')
    useModern.setState({ status: 'overview', nearby: [] })
  const [left, north] = m.unproject(0, 0),
    [right, south] = m.unproject(innerWidth, innerHeight)
  const chain = new Set(pathTo(s.active).map((a) => a.code))
  const layers = [china]
  const labels: Area[] = []
  const drawn: Area[] = []
  for (const id of layers) {
    const group = shapes.get(id)
    if (!group) continue
    for (const [i, f] of group.features.entries()) {
      const code = f.properties?.code as string,
        a = byCode.get(code)
      if (!a) {
        if (s.provinceBorders) feature(v, f.geometry, '', night ? '#ecc389' : '#664038', 1.3)
        continue
      }
      const [x, y, X, Y] = a.bbox
      if (X < left || x > right || y > north || Y < south) continue
      const province = a.level === 'province'
      const active = code === s.active
      const deeper = chain.has(code) || (province ? z >= localZoom : z >= 7.1)
      if (deeper) {
        fetchShape(code)
        if (shapes.has(code)) layers.push(code)
      }
      const tone = palette[tones[code.slice(0, 2)] ?? 0]
      const opacity = province
        ? night
          ? '55'
          : '8e'
        : (night ? ['48', '61', '55'] : ['7b', '9c', '89'])[i % 3]
      const outline = province ? s.provinceBorders && z < localZoom : s.borders
      const line = night ? '#f9eacd' : '#735944'
      feature(
        v,
        f.geometry,
        showLocal && (!deeper || !shapes.has(code)) ? tone + opacity : '',
        outline ? (night ? '#352f29' : '#fff4dd') : '',
        province ? 3.3 : 2,
      )
      if (outline) feature(v, f.geometry, '', line, province ? 1.1 : 0.85, province ? [] : [4, 1.5])
      boxes.push({ a, g: f.geometry })
      if (active && (!province || z < localZoom)) drawn.push(a)
      if ((!deeper || !shapes.has(code)) && (!province || z < localZoom)) labels.push(a)
    }
  }
  if (s.rivers) drawWater(v, o)
  if (s.mode === 'transport') {
    for (const k of ['roads', 'rail'] as const) {
      if (!s[k]) continue
      for (const f of transport[k]?.features ?? []) {
        const rank = f.properties?.rank ?? 2
        if (z < (rank === 1 ? 0 : rank === 2 ? 4.8 : 6.3)) continue
        const rail = k === 'rail'
        const w = Math.min(2.8, Math.max(0.65, (z - 2) * 0.51)) * (rank === 1 ? 1 : 0.66)
        feature(v, f.geometry, '', rail ? '#823828' : '#df9633', rail ? w * 1.55 : w, [], true)
        if (rail) feature(v, f.geometry, '', '#fff8df', w * 0.57, [4, 4], true)
      }
    }
  }
  for (const a of drawn) {
    const sel = boxes.find((r) => r.a === a)
    if (sel)
      feature(v, sel.g, childrenVisible(a) ? '' : '#ffd47725', night ? '#ffca73' : '#a73924', 2.5)
  }
  drawProvinces(v)
  if (!s.labels) return
  if (s.mode === 'terrain') geoLabels(v, false)
  labels.sort(
    (a, b) =>
      Number(b.code === s.active) - Number(a.code === s.active) ||
      Number(b.parent === s.active) - Number(a.parent === s.active),
  )
  for (const a of labels) administrativeLabel(v, a, a.code === s.active)
  if (showLocal && z >= 8.2) for (const a of labels) drawTowns(v, a)
  if (s.mode !== 'terrain') geoLabels(v, true)
}
function childrenVisible(a: Area) {
  return shapes.has(a.code)
}
