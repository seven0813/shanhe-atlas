import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const read = (file) => JSON.parse(readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
const { dynasties } = read('public/data/manifest.json')
const routes = read('src/historical/routes.geojson')
const at = (topic, year) =>
  routes.features.filter(
    ({ properties: p }) => p.topic === topic && p.start <= year && year <= p.end,
  )
assert.equal(routes.type, 'FeatureCollection')
const topics = ['yellow', 'wall', 'canal']
const junction = [113.6656, 34.9075]
const river = read('public/data/overlays/rivers_major.geojson')
assert(
  river.features.some(
    (f) =>
      f.properties.name === 'Huang' &&
      f.geometry.coordinates.some((line) =>
        line.some(([x, y]) => x === junction[0] && y === junction[1]),
      ),
  ),
)
for (const { type, properties: p, geometry: g } of routes.features) {
  assert.equal(type, 'Feature')
  assert(topics.includes(p.topic) && p.name.trim() && p.caption.trim())
  assert(Number.isInteger(p.start) && Number.isInteger(p.end) && p.start <= p.end, p.name)
  assert.equal(at(p.topic, p.start).length, 1, '专题年份重叠 ' + p.name)
  assert.equal(g.type, 'MultiLineString')
  assert(g.coordinates.length > 0)
  if (p.topic === 'yellow') assert.deepEqual(g.coordinates[0][0], junction, p.name)
  for (const line of g.coordinates) {
    assert(line.length >= 2, p.name)
    for (const [i, point] of line.entries()) {
      const [x, y] = point
      assert(
        point.length === 2 && point.every(Number.isFinite) && x > 73 && x < 136 && y > 15 && y < 55,
        p.name,
      )
      if (i) {
        const [u, w] = line[i - 1]
        const gap = Math.hypot(x - u, y - w)
        assert(gap > 0 && gap < 2, p.name + ' 节点异常 ' + point)
      }
    }
  }
}
for (const d of dynasties) {
  const rep = d.epochs?.find((e) => e.year === d.snapshotYear)
  if (rep)
    assert(
      rep.focusIds.every((id) => d.polities.some((p) => p.id === id)),
      d.name,
    )
  for (const e of d.epochs ?? [{ year: d.snapshotYear }]) {
    assert.equal(at('yellow', e.year).length, 1, '缺少黄河切片 ' + e.year)
  }
}
for (const [topic, year, name] of [
  ['yellow', 960, '东流'],
  ['yellow', 1080, '北流'],
  ['yellow', 1142, '南徙'],
  ['yellow', 1820, '入淮'],
  ['yellow', 1860, '北徙'],
  ['yellow', 1938, '花园口'],
  ['yellow', 1949, '复归'],
  ['canal', 609, '永济渠'],
  ['canal', 741, '隋唐'],
  ['canal', 1310, '京杭'],
  ['canal', 1626, '泇河'],
  ['canal', 1820, '中运河'],
  ['wall', -210, '秦'],
  ['wall', -59, '汉'],
  ['wall', 1600, '明'],
]) {
  assert(at(topic, year)[0]?.properties.name.includes(name), topic + year)
}
console.log(
  '历史专题已校验 ' + routes.features.length + ' 组分期线路，涵盖黄河下游、大运河和长城。',
)
