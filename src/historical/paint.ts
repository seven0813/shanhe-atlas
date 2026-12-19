import type { Geometry } from 'geojson'
import { atlas } from '../store/useAtlasStore'
import { type View, ink, feature, serif } from '../utils/canvas'
import { clamp } from '../utils/geoMath'
import type { Coord } from '../types/map'
import type { Topic, routesAt } from './model'

type Routes = ReturnType<typeof routesAt>
const clipCache = new WeakMap<Geometry, Geometry | null>()
// The historical paths meet the base river at its Huayuankou vertex.
// Never mutate the shared overlay, which the modern map also renders.
export function upstream(geometry: Geometry) {
  if (geometry.type !== 'MultiLineString' && geometry.type !== 'LineString') return geometry
  if (clipCache.has(geometry)) return clipCache.get(geometry)
  const lines = geometry.type === 'MultiLineString' ? geometry.coordinates : [geometry.coordinates]
  const kept = lines.map((line) => line.filter(([x]) => x <= 113.6656)).filter((l) => l.length > 1)
  const result: Geometry | null = kept.length
    ? { type: 'MultiLineString', coordinates: kept }
    : null
  clipCache.set(geometry, result)
  return result
}

const colors: Record<Topic, [string, string]> = {
  yellow: ['#006e99', '#76dcff'],
  canal: ['#006e61', '#66e6bf'],
  wall: ['#98411a', '#ffb875'],
}
export function drawRoutes(v: View, lines: Routes) {
  const dark = atlas().night
  const weight = clamp(1.9 + (v.z - 3.5) * 0.38, 1.7, 3.5)
  for (const {
    properties: { topic },
    geometry,
  } of lines) {
    const wall = topic === 'wall'
    const color = colors[topic][dark ? 1 : 0]
    const casing = dark ? '#10222be6' : '#fff5dbe6'
    feature(v, geometry, '', casing, weight + 1.9, [], !wall)
    if (wall) {
      feature(v, geometry, '', color, weight * 0.68)
      v.ctx.save()
      v.ctx.lineCap = 'butt'
      feature(v, geometry, '', color, weight + 2.2, [3, 5])
      v.ctx.restore()
    } else {
      feature(v, geometry, '', color, weight, topic === 'canal' ? [6, 3] : [], true)
    }
  }
}

// Offer several anchors along the line. Existing capitals and event labels keep priority.
export function drawRouteNames(v: View, routes: Routes) {
  const { night, present, drawer } = atlas()
  const right =
    innerWidth -
    (!present && drawer && innerWidth > 760 ? clamp(innerWidth * 0.26, 325, 388) + 24 : 0)
  for (const { properties: p, geometry } of routes) {
    const color = colors[p.topic][night ? 1 : 0]
    const size = innerWidth <= 760 ? 11 : 13
    const width = (size + 1) * p.name.length + 6
    const anchors = geometry.coordinates
      .flatMap((line) => {
        const pts = line.map((c) => v.project(c as Coord))
        return pts.slice(1).map(([x, y], i) => {
          const [u, w] = pts[i]
          return { x: (x + u) / 2, y: (y + w) / 2, score: Math.hypot(x - u, y - w) }
        })
      })
      .sort((a, b) => b.score - a.score)
    let placed = false
    for (const { x, y } of anchors) {
      if (placed) break
      if (
        x < width / 2 ||
        x > right - width / 2 ||
        y < (present ? 25 : 98) ||
        y > innerHeight - (present ? 100 : 170)
      )
        continue
      for (const offset of [-12, 12]) {
        if (!v.text(x, y + offset, width, size + 3)) continue
        ink(v.ctx, p.name, x, y + offset, size, color, serif, 700, 0.5)
        placed = true
        break
      }
    }
  }
}
