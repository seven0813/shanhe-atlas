import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { containsRegion, regionAt, regionsFor } from '../src/historical/regions.ts'
import { territoryAt } from '../src/historical/territory.ts'

const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const { dynasties } = read('public/data/manifest.json')
const coordinates = ([x, y]) =>
  Number.isFinite(x) && Number.isFinite(y) && x >= 65 && x <= 150 && y >= 0 && y <= 65

for (const file of readdirSync('src/historical/regions').filter((f) => f.endsWith('.json'))) {
  const { centers, edges } = read('src/historical/regions/' + file)
  for (const [a, b, points] of edges) {
    assert(centers[a] && (b === '' || centers[b]) && a !== b, file + ' 分区名 ' + a + '/' + b)
    assert(points.length >= 2 && points.every(coordinates), file + ' 界线坐标')
    for (let i = 1; i < points.length; i++)
      assert.notDeepEqual(points[i - 1], points[i], file + ' 重复折点')
  }
}

let covered = 0,
  eras = 0
for (const d of dynasties) {
  if (regionsFor(d.id, d.snapshotYear)) eras++
  for (const { year, polities } of d.epochs) {
    const s = regionsFor(d.id, year)
    if (!s) continue
    covered++
    const label = d.name + ' ' + year
    assert(s.title && Object.keys(s.groups).length, label)
    for (const [id, g] of Object.entries(s.groups)) {
      assert(
        polities.some((p) => p.id === id),
        label + ' 未匹配政权 ' + id,
      )
      for (const r of g.regions) {
        const at = label + ' ' + id + ' ' + r.name
        assert(coordinates(r.center) && r.name, at)
        assert.deepEqual(
          g.regions.filter((q) => containsRegion(q, r.center)).map((x) => x.name),
          [r.name],
          at,
        )
        if (!r.sides.length) assert.equal(g.regions.length, 1, at)
        const degree = new Map()
        for (const path of r.sides)
          for (const point of [path[0], path.at(-1)]) {
            const key = point.join(',')
            degree.set(key, 1 + (degree.get(key) ?? 0))
          }
        for (const n of degree.values()) assert.equal(n, 2, at + ' 边界没有闭合')
      }
    }
  }
}

function units(id, year, polity = id) {
  return regionsFor(id, year).groups[polity].regions.map((r) => r.name)
}
assert.equal(units('tang-high', 628).length, 10)
assert.equal(units('tang-high', 741).length, 15)
assert.equal(units('three-kingdoms', 229, 'wei').length, 12)
assert.deepEqual(units('three-kingdoms', 229, 'shu'), ['益州'])
assert.equal(units('three-kingdoms', 229, 'wu').length, 3)
assert.equal(units('three-kingdoms', 265, 'wu').length, 4)
assert.equal(units('western-jin', 281).length, 19)
assert.equal(units('northern-song', 1080).length, 24) // 23 路及开封府界
assert.equal(units('southern-song', 1142).length, 16)
assert.equal(units('ming', 1424).includes('交趾'), true)
assert.equal(units('ming', 1428).includes('交趾'), false)
assert.equal(units('qing-peak', 1820).length, 18)
assert.equal(units('qing-peak', 1908).length, 22)
for (const [id, y] of [
  ['western-han', -108],
  ['tang-high', 618],
  ['northern-song', 960],
  ['prc-modern', 1949],
])
  assert.equal(regionsFor(id, y), undefined)

// Resolve both membership tests exactly as the atlas does: polity first,
// then the internal mesh. The same point changes province over time.
const check = (id, y, point, name, polity = id) => {
  const frame = dynasties.find((d) => d.id === id).epochs.find((e) => e.year === y)
  const geo = read('public' + frame.geojsonPath)
  const owner = territoryAt(geo, point)?.properties.polityId
  assert.equal(owner, polity, id + ' ' + y + ' ' + point)
  assert.equal(regionAt(regionsFor(id, y), owner, point), name, id + ' ' + y + ' ' + point)
}
check('western-han', -59, [108.857, 34.304], '司隶')
check('eastern-han', 100, [119.43, 32.4], '徐州')
check('three-kingdoms', 229, [112.14, 32.04], '荆州', 'wei')
check('three-kingdoms', 229, [112.2, 30.35], '荆州', 'wu')
check('three-kingdoms', 229, [104.06, 30.66], '益州', 'shu')
check('three-kingdoms', 229, [113.26, 23.13], '交州', 'wu')
check('three-kingdoms', 265, [113.26, 23.13], '广州', 'wu')
check('tang-high', 628, [108.94, 34.26], '关内道')
check('tang-high', 741, [108.94, 34.26], '京畿道')
check('tang-high', 741, [112.45, 34.62], '都畿道')
check('tang-high', 741, [104.06, 30.66], '剑南道')
check('tang-high', 741, [91.13, 29.65], undefined, 'tubo')
check('northern-song', 1080, [114.35, 34.8], '开封府界')
check('northern-song', 1080, [104.06, 30.66], '成都府路')
check('northern-song', 1080, [110.31, 19.95], '广南西路')
check('northern-song', 1080, [118.79, 32.06], '江南东路')
check('southern-song', 1142, [118.79, 32.06], '江南东路')
check('southern-song', 1142, [120.17, 30.25], '两浙西路')
check('southern-song', 1142, [120.58, 30.002], '两浙东路')
check('yuan', 1310, [113.26, 23.13], '江西')
check('ming', 1424, [118.79, 32.06], '南直隶')
check('ming', 1424, [115.2, 36.32], '北直隶')
check('qing-peak', 1662, [118.79, 32.06], '江南')
check('qing-peak', 1820, [118.79, 32.06], '江苏')
check('qing-peak', 1820, [104.06, 30.66], '四川')
check('qing-peak', 1820, [110.31, 19.95], '广东')
check('qing-peak', 1820, [87.62, 43.82], undefined)
check('qing-peak', 1908, [87.62, 43.82], '新疆')
console.log('历史一级政区已校验 ' + eras + ' 个代表年、' + covered + ' 个分期节点。')
