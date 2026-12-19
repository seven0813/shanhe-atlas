import { readFileSync } from 'node:fs'

const read = (path) =>
  JSON.parse(readFileSync(new URL('../public' + path, import.meta.url), 'utf8'))

// Index each graph vertex once, split rings at junctions and share the resulting
// paths across eras. Coordinates are kept at source precision. Ray crossings
// are independent of ring direction, so reversed paths need no separate copy.
export function chronicle(manifest) {
  const points = [],
    vertices = new Map(),
    junctions = new Set()
  function vertex(point) {
    const key = point.join(',')
    if (!vertices.has(key)) {
      vertices.set(key, { id: points.length, neighbors: new Set() })
      points.push(point)
    }
    return vertices.get(key)
  }
  function ringIds(ring) {
    const nodes = ring.map(vertex)
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1],
        b = nodes[i]
      a.neighbors.add(b.id)
      b.neighbors.add(a.id)
    }
    junctions.add(nodes[0].id)
    return nodes.map((n) => n.id)
  }
  const frames = manifest.dynasties.map((d) =>
    d.epochs.map((e) => {
      const faces = read(e.geojsonPath)
        .features.map(({ properties, geometry }) => {
          const parts = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
          const polity = e.polities.find((p) => p.id === properties.polityId)
          return { name: polity.name, color: polity.color, rings: parts.flat().map(ringIds) }
        })
        .reverse()
      const capitals = e.polities.map(({ capital }) => [capital.ancientName, ...capital.coord])
      return { year: e.year, faces, capitals }
    }),
  )
  for (const { id, neighbors } of vertices.values()) if (neighbors.size !== 2) junctions.add(id)
  const arcs = [],
    shared = new Map()
  for (const era of frames)
    for (const frame of era)
      for (const face of frame.faces) {
        face.arcs = []
        for (const ring of face.rings) {
          let start = 0
          for (let i = 1; i < ring.length; i++) {
            if (!junctions.has(ring[i])) continue
            const segment = ring.slice(start, i + 1)
            start = i
            const f = segment.join(','),
              r = segment.slice().reverse().join(',')
            const key = f < r ? f : r
            if (!shared.has(key)) {
              shared.set(key, arcs.length)
              arcs.push(segment.map((id) => points[id]))
            }
            face.arcs.push(shared.get(key))
          }
        }
        delete face.rings
      }
  const battles = manifest.campaigns.map(({ path, id }) => {
    const { keyLocations, phases } = read(path)
    const markers = keyLocations.map(({ name, coord, id: locationId }) => {
      const phase = phases.findIndex(
        (p) =>
          p.commentary?.some((line) => line.locations.includes(locationId)) ||
          p.controlChanges?.some((change) => change.locationId === locationId),
      )
      return { name, coord, phase }
    })
    return { id, markers }
  })
  // Keep chronological, dated names only. Undated search synonyms are deliberately excluded.
  const labels = read('/data/gazetteer.json')
    .filter((p) => p.kind !== 'region')
    .map(({ era, name, coord, from, to, kind }) => ({ era, name, coord, from, to, kind }))
  return { arcs, frames, battles, labels }
}
