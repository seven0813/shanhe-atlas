import { VectorTile } from '@mapbox/vector-tile'
import Pbf from 'pbf'
import { atlas } from '../store/useAtlasStore'
import { dot, ink, sans, type View } from '../utils/canvas'
import { merc, lonLat, clamp } from '../utils/geoMath'
import { modern, useModern, type Spot } from './model'

type Label = { name: string; x: number; y: number; angle: number; rank: number; kind: string }
type Tile = { layers: Map<string, Path2D>; labels: Label[] }
type Request = { z: number; x: number; y: number; key: string }
type Point = { x: number; y: number }
const cache = new Map<string, Tile>()
const requests = new Set<string>()
const failed = new Set<string>()
let timer = 0,
  pattern: Promise<string> | undefined
const validName = (n: unknown) => typeof n === 'string' && n.length < 38 && n.trim()
const kindOf: Record<string, string> = {
  railway: '车站',
  railway_station: '火车站',
  subway: '地铁站',
  station: '车站',
  bus: '公交站',
  bus_stop: '公交站',
  school: '学校',
  college: '学院',
  university: '大学',
  hospital: '医院',
  park: '公园',
  museum: '博物馆',
  library: '图书馆',
  restaurant: '餐厅',
  cafe: '咖啡馆',
  shop: '商店',
  hotel: '酒店',
  airport: '机场',
  place_of_worship: '宗教场所',
  town: '城镇',
  village: '村庄',
  neighbourhood: '街区',
  suburb: '片区',
  quarter: '街区',
  city: '城市',
  district: '城区',
}
function midpoint(points: Point[]) {
  let length = 0
  const seg = points.map((p, i) =>
    i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0,
  )
  for (const x of seg) length += x
  let d = length * 0.5
  for (let i = 1; i < points.length; i++) {
    if (d > seg[i]) {
      d -= seg[i]
      continue
    }
    const a = points[i - 1],
      b = points[i],
      r = d / (seg[i] || 1)
    let angle = Math.atan2(b.y - a.y, b.x - a.x)
    if (angle > Math.PI / 2) angle -= Math.PI
    if (angle < -Math.PI / 2) angle += Math.PI
    return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r, angle }
  }
  return { x: points[0].x, y: points[0].y, angle: 0 }
}
// Retain paths in local tile coordinates so panning and zooming can reuse them.
function parseTile(data: ArrayBuffer): Tile {
  const t = new VectorTile(new Pbf(new Uint8Array(data)))
  const layers = new Map<string, Path2D>(),
    labels: Label[] = []
  for (const l of [
    'landcover',
    'landuse',
    'park',
    'water',
    'waterway',
    'building',
    'transportation',
    'place',
    'water_name',
    'transportation_name',
    'poi',
  ]) {
    const layer = t.layers[l]
    if (!layer) continue
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i),
        p = f.properties,
        k = String(p.class || ''),
        scale = 4096 / f.extent
      const road = l === 'transportation_name',
        place = l === 'place'
      if (road || place || l === 'poi' || l === 'water_name') {
        const name =
          validName(p['name:zh-Hans']) ||
          validName(p['name:zh']) ||
          validName(p.name) ||
          validName(p.ref)
        if (!name || (road && /^\d+[a-z]?$/i.test(name))) continue
        const pts = f.loadGeometry().sort((a, b) => b.length - a.length)[0]
        if (!pts?.length) continue
        const { x, y, angle } = midpoint(pts)
        if (x < 0 || y < 0 || x >= f.extent || y >= f.extent) continue
        const kind = road
          ? '道路'
          : l === 'water_name'
            ? '水系'
            : place && name.endsWith('街道')
              ? '街道'
              : place && name.endsWith('区')
                ? '城区'
                : kindOf[String(p.subclass)] || kindOf[k] || (place ? '街区' : '地点')
        labels.push({
          name,
          x: x * scale,
          y: y * scale,
          angle,
          kind,
          rank: place
            ? 1
            : road
              ? k === 'minor'
                ? 5
                : 3
              : l === 'water_name'
                ? 4
                : kind.includes('站')
                  ? 2
                  : 6,
        })
        continue
      }
      let key = ''
      if (l === 'water' || l === 'building' || l === 'waterway') key = l
      else if (l === 'transportation') {
        if (f.type !== 2) continue
        key = ['rail', 'transit'].includes(k)
          ? 'rail'
          : k === 'motorway' || k === 'trunk'
            ? 'highway'
            : ['primary', 'secondary', 'tertiary'].includes(k)
              ? 'artery'
              : k === 'path' || k === 'track'
                ? 'path'
                : 'minor'
      } else if (
        l === 'park' ||
        [
          'wood',
          'forest',
          'grass',
          'park',
          'cemetery',
          'garden',
          'recreation_ground',
          'orchard',
        ].includes(k)
      )
        key = 'green'
      else if (['university', 'college', 'school', 'hospital', 'stadium'].includes(k))
        key = 'school'
      else if (['industrial', 'commercial', 'retail'].includes(k)) key = 'commercial'
      else continue
      if (!layers.has(key)) layers.set(key, new Path2D())
      const path = layers.get(key)!
      for (const points of f.loadGeometry()) {
        for (let j = 0; j < points.length; j++) {
          const { x, y } = points[j]
          if (!j) path.moveTo(x * scale, y * scale)
          else path.lineTo(x * scale, y * scale)
        }
        if (f.type === 3) path.closePath()
      }
    }
  }
  return { layers, labels }
}
async function fetchTile(r: Request) {
  requests.add(r.key)
  try {
    if (!pattern)
      pattern = fetch('https://tiles.openfreemap.org/planet', {
        signal: AbortSignal.timeout(12000),
      }).then(async (res) => {
        if (!res.ok) throw Error()
        const url: string = (await res.json()).tiles[0]
        if (!url.startsWith('https://tiles.openfreemap.org/')) throw Error()
        return url
      })
    const path = (await pattern)
      .replace('{z}', String(r.z))
      .replace('{x}', String(r.x))
      .replace('{y}', String(r.y))
    const response = await fetch(path, { signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw Error()
    cache.set(r.key, parseTile(await response.arrayBuffer()))
    if (cache.size > 72) cache.delete(cache.keys().next().value!)
  } catch {
    failed.add(r.key)
    if (failed.size > 128) failed.delete(failed.keys().next().value!)
  } finally {
    requests.delete(r.key)
    if (atlas().modern && modern().mode === 'street') atlas().map?.render()
  }
}
export function retryStreet() {
  failed.clear()
  pattern = undefined
  atlas().map?.render()
}
function drawTile(v: View, t: Tile, x: number, y: number, size: number) {
  const { ctx, z } = v
  const night = atlas().night,
    ratio = size / 4096
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(ratio, ratio)
  ctx.beginPath()
  ctx.rect(-0.5 / ratio, -0.5 / ratio, 4096 + 1 / ratio, 4096 + 1 / ratio)
  ctx.clip()
  ctx.fillStyle = night ? '#1a262d' : '#f7f3e8'
  ctx.fillRect(-1 / ratio, -1 / ratio, 4096 + 2 / ratio, 4096 + 2 / ratio)
  const paint = (key: string, day: string, dark: string, width = 0, dash = false) => {
    const p = t.layers.get(key)
    if (!p) return
    if (!width) {
      ctx.fillStyle = night ? dark : day
      ctx.fill(p, 'evenodd')
      return
    }
    ctx.lineWidth = width / ratio
    ctx.strokeStyle = night ? dark : day
    ctx.setLineDash(dash ? [6 / ratio, 4 / ratio] : [])
    ctx.stroke(p)
  }
  paint('commercial', '#f3e5d9', '#342e32')
  paint('school', '#ede5d2', '#353139')
  paint('green', '#cde2be', '#223f38')
  paint('water', '#9fcad9', '#173e55')
  paint('waterway', '#8ebfce', '#205677', clamp(z - 11, 1, 5))
  if (z >= 13.6) {
    paint('building', '#ded6c8', '#37444e')
    paint('building', '#c5bbaa', '#44535d', 0.6)
  }
  const w = clamp(2 ** ((z - 13) * 0.53), 0.38, 6)
  if (z > 13.1) paint('path', '#cabad0', '#525059', 0.9 * w)
  paint('minor', '#ded7c7', '#20303c', 2.3 * w + 1.25)
  paint('minor', '#fffdfa', '#50626c', 2.3 * w)
  paint('artery', '#c9ad83', '#695842', 4.5 * w + 1.5)
  paint('artery', '#fff4d6', '#af9063', 4.5 * w)
  paint('highway', '#cf9169', '#734832', 5.3 * w + 1.6)
  paint('highway', '#fcc484', '#d78d59', 5.3 * w)
  paint('rail', '#948d87', '#9ea8ac', 1.9)
  paint('rail', '#fff5df', '#303b43', 0.95, true)
  ctx.restore()
}
let lastList = ''
export function drawStreets(v: View, overlay: (v: View) => void) {
  const z = Math.min(14, Math.floor(v.z)),
    n = 2 ** z,
    size = 512 * 2 ** (v.z - z)
  const [u, w] = merc(v.m.unproject(0, 0)).map((x) => x * n)
  const need: Request[] = []
  let loaded = 0,
    bad = 0
  const labels: (Label & { spot: Spot })[] = []
  for (let x = Math.floor(u); x < u + innerWidth / size; x++)
    for (let y = Math.floor(w); y < w + innerHeight / size; y++) {
      if (x < 0 || x >= n || y < 0 || y >= n) continue
      const key = z + '/' + x + '/' + y
      const tile = cache.get(key)
      if (!tile) {
        if (failed.has(key)) bad++
        else need.push({ x, y, z, key })
        continue
      }
      loaded++
      cache.delete(key)
      cache.set(key, tile)
      drawTile(v, tile, (x - u) * size, (y - w) * size, size)
      for (const label of tile.labels) {
        const a = x + label.x / 4096,
          b = y + label.y / 4096
        const X = (a - u) * size,
          Y = (b - w) * size
        if (X < 0 || Y < 0 || X > innerWidth || Y > innerHeight) continue
        labels.push({
          ...label,
          x: X,
          y: Y,
          spot: { name: label.name, kind: label.kind, coord: lonLat([a / n, b / n]) },
        })
      }
    }
  clearTimeout(timer)
  if (need.length)
    timer = window.setTimeout(() => {
      if (!atlas().modern || modern().mode !== 'street' || v.m.zoom() < 8) return
      for (const r of need)
        if (!requests.has(r.key) && !cache.has(r.key) && !failed.has(r.key)) void fetchTile(r)
    }, 175)
  const status = need.length ? 'loading' : bad ? (loaded ? 'partial' : 'unavailable') : 'ready'
  if (loaded) overlay(v)
  const seen = new Set<string>(),
    spots: Spot[] = []
  const { ctx, hits, text } = v
  const right =
    innerWidth -
    (innerWidth > 760 && atlas().drawer ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 32 : 4)
  labels.sort(
    (a, b) =>
      a.rank - b.rank ||
      Math.hypot(a.x - right / 2, a.y - innerHeight / 2) -
        Math.hypot(b.x - right / 2, b.y - innerHeight / 2),
  )
  for (const { x, y, name, rank, kind, angle, spot } of labels) {
    if (x > right || y < 68 || y > innerHeight - 78 || seen.has(name)) continue
    seen.add(name)
    spots.push(spot)
    if (!modern().labels) continue
    const size = rank === 1 ? 15 : rank === 2 ? 13 : 12
    const width = Math.min(16, name.length) * size + 10,
      height = size + 7
    const a = kind === '道路' ? angle : 0
    if (
      name.length > 16 ||
      !text(
        x,
        y,
        Math.abs(Math.cos(a)) * width + Math.abs(Math.sin(a)) * height,
        Math.abs(Math.sin(a)) * width + Math.abs(Math.cos(a)) * height,
      )
    )
      continue
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(a)
    const train = kind.includes('站')
    if (train || rank === 6)
      dot(ctx, [-width / 2 + 1, 0], train ? 4 : 3, train ? '#a43531' : '#416e73', '#fff7da', 1)
    ink(
      ctx,
      name,
      0,
      0,
      size,
      rank === 4
        ? '#a5c3ce'
        : rank === 1
          ? '#ffefd6'
          : train
            ? atlas().night
              ? '#ffc888'
              : '#9f302a'
            : rank === 6
              ? atlas().night
                ? '#ace2e1'
                : '#296369'
              : '#d8ceba',
      sans,
      rank === 1 ? 650 : 500,
    )
    ctx.restore()
    hits.push({
      x,
      y,
      w: Math.abs(Math.cos(a)) * width + 9,
      h: Math.abs(Math.sin(a)) * width + height,
      hint: name + ' · ' + kind,
      click: () => modern().locate(spot),
    })
  }
  const key = spots.map((p) => p.name + p.coord.join(',')).join('|')
  if (lastList !== key || modern().status !== status || (!modern().nearby.length && spots.length)) {
    lastList = key
    useModern.setState({ status, nearby: spots })
  }
  return loaded > 0
}
