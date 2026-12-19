// Checks run offline and need only the project's regular development dependencies.
// --write additionally requires Python with Pillow and Shapely, and a Terrarium cache.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import ts from 'typescript'
const root = fileURLToPath(new URL('../', import.meta.url))
const dir = root + 'public/data/battle-terrain/'
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const save = (file, data) => writeFileSync(dir + file, JSON.stringify(data) + '\n')
// Use exactly the same spline and projected distance as CampaignRoutes, including
// on Node versions without support for running .ts files directly.
const math = ts.transpileModule(readFileSync(root + 'src/utils/geoMath.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const { merc, smooth, dist, trim, lonLat } = await import(
  'data:text/javascript;charset=utf-8,' + encodeURIComponent(math)
)
const zoom = 7
const size = 256 * 2 ** zoom
const write = process.argv.includes('--write')
const rows = []
const jobs = {}
let count = 0
for (const path of ['long_march/long_march_1934', 'anti_japanese/expedition_1943']) {
  const c = read(root + 'public/data/campaigns/' + path + '.json')
  const routes = (jobs[c.id] = {})
  for (const phase of c.phases)
    for (const movement of phase.movements) {
      const key = phase.id + '/' + movement.id
      assert(!routes[key], '重复的路线 ' + key)
      const src = movement.path.map(merc)
      const path = movement.smooth === false ? src : smooth(src)
      const length = path.slice(1).reduce((a, p, i) => a + dist(path[i], p), 0)
      // Three samples per raster cell for interpolation. This does not improve the DEM resolution.
      const n = Math.max(8, Math.ceil(length * size * 3))
      let previous,
        meters = 0
      const x = []
      const samples = []
      for (let i = 0; i <= n; ++i) {
        const point = trim(path, i / n).at(-1)
        if (previous) {
          const latitude = (lonLat([0, (point[1] + previous[1]) / 2])[1] * Math.PI) / 180
          meters += dist(point, previous) * 2 * Math.PI * 6371008.8 * Math.cos(latitude)
        }
        previous = point
        x.push(Math.round(meters))
        if (write) samples.push(point.map((v) => v * size - 0.5))
      }
      rows.push(samples)
      routes[key] = { path: movement.path, smooth: movement.smooth !== false, x }
      count += x.length
    }
}
const campaigns = Object.keys(jobs)
if (write) {
  const result = spawnSync(
    'python3',
    [root + 'scripts/sample-terrain.py', ...process.argv.slice(2).filter((s) => s !== '--write')],
    {
      input: JSON.stringify(rows),
      encoding: 'utf8',
      maxBuffer: 8 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'inherit'],
    },
  )
  if (result.error) throw result.error
  assert.equal(result.status, 0, '地形生成失败')
  const { locator, heights } = JSON.parse(result.stdout)
  mkdirSync(dir, { recursive: true })
  save('locator.json', locator)
  let index = 0
  for (const id of campaigns) {
    for (const row of Object.values(jobs[id])) row.h = heights[index++]
    save(id + '.json', { zoom, routes: jobs[id] })
  }
}
const endpoints = new Map()
for (const id of campaigns) {
  const data = read(dir + id + '.json')
  assert.equal(data.zoom, zoom)
  assert.deepEqual(Object.keys(data.routes), Object.keys(jobs[id]), '路线清单变化，请更新 ' + id)
  for (const [key, expected] of Object.entries(jobs[id])) {
    const { h, x, path, smooth } = data.routes[key]
    const info = id + '/' + key + ' 的海拔剖面需要更新'
    assert.deepEqual(path, expected.path, info)
    assert.equal(smooth, expected.smooth, info)
    assert.deepEqual(x, expected.x, info)
    assert(h.length === x.length && h.every((v) => Number.isInteger(v) && v > 0 && v < 9000), info)
    assert(x[0] === 0 && x.every((v, i) => !i || v > x[i - 1]), info)
    // Coincident route ends must have the same height even across phases.
    for (const index of [0, -1]) {
      const location = path.at(index).join(',')
      if (endpoints.has(location)) assert.equal(endpoints.get(location), h.at(index), info)
      endpoints.set(location, h.at(index))
    }
  }
}
const locator = read(dir + 'locator.json')
assert(locator.box.length === 4 && locator.box.every(Number.isFinite))
for (const key of ['land', 'china', 'provinces', 'dashes'])
  assert(/^M[-0-9. MLZ]+$/.test(locator[key]), key)
console.log('战场方位图和 ' + rows.length + ' 条海拔剖面校验通过，共 ' + count + ' 个插值点。')
