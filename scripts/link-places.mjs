// Build a compact offline lookup from each distinct historical map point to today's boundaries.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const dir = new URL('../public/data/', import.meta.url)
const read = (path) => JSON.parse(readFileSync(new URL(path, dir), 'utf8'))
// Document what a historical point represents when it is tied to a specific site.
const siteNotes = {
  '108.857,34.304': '以汉长安城未央宫遗址为代表点',
  '111.149,34.792': '以陕州故城宝轮寺塔附近为代表点',
  '124.853,41.672': '以费阿拉城遗址附近为代表点',
  '115.2626,27.9932': '以吴城遗址为代表点',
  '113.429,27.156': '以攸县古治附近为代表点，确址待考',
  '117.906,34.131': '以睢宁县古邳镇附近为代表点',
}
function inside([x, y], ring) {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[j],
      [u, v] = ring[i]
    if (b > y !== v > y && x < a + ((u - a) * (y - b)) / (v - b)) odd = !odd
  }
  return odd
}
function covers(pt, g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  return polys.some(([rim, ...holes]) => inside(pt, rim) && !holes.some((h) => inside(pt, h)))
}
export function buildLookup() {
  const { dynasties, places, campaigns } = read('manifest.json')
  const names = read('gazetteer.json')
  const capitals = dynasties.flatMap((d) =>
    [d, ...(d.epochs ?? [])].flatMap((e) => e.polities.map((p) => p.capital)),
  )
  const sites = campaigns.flatMap((c) => read(c.path.slice('/data/'.length)).keyLocations)
  const points = new Map(
    [...names, ...capitals, ...places, ...sites].map(({ coord }) => [coord.join(','), coord]),
  )
  const areas = new Map(read('modern/index.json').map((a) => [a.code, a]))
  const parents = new Set([...areas.values()].map((a) => a.parent))
  const hits = new Map([...points.keys()].map((k) => [k, []]))
  // Each scale is simplified independently. Check child polygons even near a simplified parent edge.
  for (const code of parents) {
    const { features } = read('modern/shapes/' + code + '.json')
    for (const f of features) {
      const a = areas.get(f.properties.code)
      if (!a) continue
      const [w, s, e, n] = a.bbox
      for (const [k, pt] of points) {
        if (pt[0] < w || pt[0] > e || pt[1] < s || pt[1] > n) continue
        if (covers(pt, f.geometry)) hits.get(k).push(a)
      }
    }
  }
  const result = {}
  for (const [k, found] of hits) {
    const chains = found.map((a) => {
      const list = [a]
      while (areas.has(a.parent)) {
        a = areas.get(a.parent)
        list.unshift(a)
      }
      return list
    })
    // Prefer the finest available geometry. In an overlap, stop at the common parent.
    const leaves = chains.filter((c) => !parents.has(c.at(-1).code))
    const candidates = leaves.length
      ? leaves
      : chains.filter((c) => c.length === Math.max(...chains.map((r) => r.length)))
    const path = (candidates[0] ?? []).filter((a, i) => candidates.every((c) => c[i] === a))
    const last = path.at(-1)
    result[k] = last
      ? {
          code: last.code,
          ...(siteNotes[k] ? { note: siteNotes[k] } : {}),
          names: path.map((a) => a.name),
          ...(parents.has(last.code) ? { partial: true } : {}),
        }
      : null
  }
  return result
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const result = buildLookup()
  writeFileSync(new URL('modern/ancient.json', dir), JSON.stringify(result) + '\n')
  console.log('古今对照已更新，共 ' + Object.keys(result).length + ' 处不同坐标。')
}
