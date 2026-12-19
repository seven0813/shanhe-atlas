// Run with Node 22.18 or newer (native TypeScript type stripping).
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { territoryAt } from '../src/historical/territory.ts'
import { controlAt, nearbyBattles, timeline } from '../src/chronicle/query.ts'

const load = (path) =>
  JSON.parse(readFileSync(new URL('../public/data/' + path, import.meta.url), 'utf8'))
const { dynasties, places, campaigns } = load('manifest.json')
const source = load('catalog/chronicle.json')
const admin = load('modern/index.json')
const polys = dynasties.map((d) => d.epochs.map((e) => load(e.geojsonPath.slice('/data/'.length))))
const samples = [
  ...places.map((p) => p.coord),
  ...admin.filter((_, i) => !(i % 71)).map((p) => p.center),
  [0, 0],
  [112.613, 34.713],
  [108.857, 34.304],
]
let checks = 0
for (const coord of samples) {
  const computed = controlAt(source, coord)
  for (const [i, d] of dynasties.entries()) {
    for (const [j, e] of d.epochs.entries()) {
      const direct = territoryAt(polys[i][j], coord)
      const name = e.polities.find((p) => p.id === direct?.properties.polityId)?.name
      assert.equal(computed[i][j]?.name, name, d.id + ' ' + e.year + ' ' + coord.join(','))
      checks++
    }
  }
}
const xa = timeline(source, [108.857, 34.304], dynasties)
assert.equal(xa.length, dynasties.length)
for (const [i, g] of xa.entries()) {
  assert.deepEqual(
    g.periods.flatMap((p) => p.years.map((y) => y.year)),
    dynasties[i].epochs.map((e) => e.year),
  )
  for (const p of g.periods) for (const name of p.names) assert(name.km <= 20 && name.km >= 0)
}
assert(
  xa
    .find((g) => g.id === 'western-han')
    .periods.some((p) => p.names.some((n) => n.name === '长安' && n.km === 0)),
)
assert(
  xa
    .find((g) => g.id === 'tang-high')
    .periods.some((p) => p.names.some((n) => n.name === '长安' && n.km > 0)),
)
assert(
  !xa
    .find((g) => g.id === 'shang-zhou')
    .periods.some((p) => p.names.some((n) => n.name === '长安')),
)
assert(
  timeline(source, [0, 0], dynasties).every((g) =>
    g.periods.every((p) => !p.owner && !p.names.length),
  ),
)
assert.deepEqual(nearbyBattles(source, [0, 0], campaigns), [])
for (const meta of campaigns) {
  const c = load(meta.path.slice('/data/'.length))
  const marker = c.keyLocations[0]
  const link = nearbyBattles(source, marker.coord, campaigns).find((k) => k.id === meta.id)
  assert(link && link.km === 0 && link.phase < c.phases.length)
}
console.log(
  '变迁索引与原图对照 ' +
    checks +
    ' 次，已核对分期地名、空白位置、' +
    campaigns.length +
    ' 场战役的跳转索引。',
)
