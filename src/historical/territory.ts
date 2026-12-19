import type { DynastyMeta, Epoch, Territory } from '../types/dynasty'
import type { Coord } from '../types/map'

// Use the same focus set as the change overlay, including explicitly linked territories.
export function mainIds(d: DynastyMeta, current?: Epoch | null) {
  const frame = current ?? d.epochs?.find((e) => e.year === d.snapshotYear)
  return new Set(frame?.focusIds ?? d.polities.filter((p) => p.role === 'primary').map((p) => p.id))
}

type Face = Territory['features'][number]
type Part = { rings: number[][][]; bounds: number[]; face: Face }
const parts = new WeakMap<Territory, Part[]>()
function indexFaces(geo: Territory) {
  const saved = parts.get(geo)
  if (saved) return saved
  const list: Part[] = []
  for (const face of geo.features) {
    const g = face.geometry
    for (const rings of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
      let west = Infinity,
        south = Infinity,
        east = -Infinity,
        north = -Infinity
      for (const [x, y] of rings[0]) {
        west = Math.min(west, x)
        east = Math.max(east, x)
        south = Math.min(south, y)
        north = Math.max(north, y)
      }
      list.push({ rings, bounds: [west, south, east, north], face })
    }
  }
  // Later features are painted on top of earlier features.
  parts.set(geo, list.reverse())
  return list
}

function inside([x, y]: Coord, ring: number[][]) {
  let inRing = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [u, v] = ring[j]
    if (b > y !== v > y && x < a + ((y - b) * (u - a)) / (v - b)) inRing = !inRing
  }
  return inRing
}

export function territoryAt(geo: Territory, coord: Coord, visible?: Set<string>): Face | undefined {
  const [x, y] = coord
  for (const {
    bounds: [w, s, e, n],
    face,
    rings,
  } of indexFaces(geo)) {
    if (x < w || x > e || y < s || y > n) continue
    if (visible && !visible.has(face.properties.polityId)) continue
    if (inside(coord, rings[0]) && !rings.some((hole, i) => i > 0 && inside(coord, hole)))
      return face
  }
}
