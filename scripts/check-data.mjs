import { readFileSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const load = (path) => JSON.parse(readFileSync('public' + path, 'utf8'))
const { dynasties, campaigns, places } = load('/data/manifest.json')
const ids = (rows) => new Set(rows.map((r) => r.id))
const dyn = ids(dynasties),
  cs = ids(campaigns)
assert.equal(dyn.size, dynasties.length)
assert.equal(cs.size, campaigns.length)
const coord = ([x, y]) =>
  assert(Number.isFinite(x) && Number.isFinite(y) && x >= -180 && x <= 180 && y >= -85 && y <= 85)
const camera = (v) => {
  coord(v.center)
  assert(v.zoom > 0)
  v.bounds?.forEach(coord)
}
for (const p of places) coord(p.coord)
let areas = 0,
  phases = 0,
  moves = 0,
  circles = 0
for (const d of dynasties) {
  assert(d.name && d.snapshotLabel && d.summary && d.keyFacts.length)
  camera(d.defaultCamera)
  for (const id of d.relatedCampaignIds) assert(cs.has(id), d.id + ' → ' + id)
  const { features } = load(d.geojsonPath)
  const polities = ids(d.polities)
  for (const p of d.polities) {
    coord(p.capital.coord)
    assert(features.some((f) => f.properties.polityId === p.id))
  }
  for (const f of features) {
    assert(polities.has(f.properties.polityId))
    if (f.properties.labelCoord) coord(f.properties.labelCoord)
    const g = f.geometry
    assert(['Polygon', 'MultiPolygon'].includes(g.type))
    for (const rings of g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
      for (const ring of rings) {
        assert.deepEqual(ring[0], ring.at(-1))
        ring.forEach(coord)
      }
    areas++
  }
}
for (const m of campaigns) {
  const c = load(m.path)
  for (const k of [
    'id',
    'title',
    'subtitle',
    'category',
    'dynastyId',
    'dateRange',
    'locationCoord',
  ])
    assert.deepEqual(c[k], m[k], m.id + ' 目录字段 ' + k)
  assert(['ancient', 'anti_japanese', 'long_march', 'civil_war'].includes(c.category))
  assert(
    dynasties.some((d) => d.relatedCampaignIds.includes(c.id)),
    c.id + ' 未关联历史时代',
  )
  for (const k of ['showRailways', 'showModernBorders'])
    assert.equal(typeof c.defaultOverlay?.[k], 'boolean', c.id)
  assert(Object.keys(c.factions).length > 0)
  for (const f of Object.values(c.factions)) {
    assert(f.name && f.shortName && f.initialStrength && Array.isArray(f.commanders), c.id)
    assert(/^#[0-9a-f]{6}$/i.test(f.color), c.id)
    if (f.strengthNumber != null)
      assert(Number.isFinite(f.strengthNumber) && f.strengthNumber > 0, c.id)
  }
  assert.equal(ids(c.keyLocations).size, c.keyLocations.length, c.id + ' 据点 ID 重复')
  assert.equal(ids(c.phases).size, c.phases.length, c.id + ' 阶段 ID 重复')
  assert(c.summary && c.outcome && c.phases.length && dyn.has(c.dynastyId))
  coord(c.locationCoord)
  camera(c.overviewCamera)
  const team = (id) => assert(c.factions[id], c.id + ' ' + id)
  if (c.persistTrail != null) assert.equal(typeof c.persistTrail, 'boolean')
  const loc = ids(c.keyLocations)
  for (const l of c.keyLocations) {
    coord(l.coord)
    if (l.initialController !== 'neutral') team(l.initialController)
  }
  for (const [i, p] of c.phases.entries()) {
    phases++
    assert.equal(p.index, i + 1)
    assert(p.narrative && p.highlights.length && p.durationMs > 0)
    camera(p.camera)
    assert(Array.isArray(p.movements) && ids(p.movements).size === p.movements.length, c.id + p.id)
    const snapshots = p.situation ?? []
    assert(Array.isArray(snapshots))
    for (const [j, row] of snapshots.entries()) {
      const label = c.id + ' ' + p.id + ' 第 ' + (j + 1) + ' 条阶段态势'
      assert(
        Number.isFinite(row.at) && row.at < 1 && (j ? row.at > snapshots[j - 1].at : row.at === 0),
        label,
      )
      assert(row.date?.trim() && row.caption?.trim(), label)
      if (row.strength !== undefined) {
        assert(row.scope?.trim(), label + ' 需要注明统计范围')
        assert.deepEqual(Object.keys(row.strength).sort(), Object.keys(c.factions).sort(), label)
        for (const n of Object.values(row.strength)) assert(Number.isSafeInteger(n) && n > 0, label)
      }
    }
    const zones = p.zones ?? []
    assert.equal(ids(zones).size, zones.length, p.id)
    for (const z of zones) {
      assert(
        z.id && z.label && z.geometry.type === 'Polygon' && z.geometry.coordinates.length,
        p.id,
      )
      team(z.factionId)
      coord(z.anchor)
      const a = z.fromRatio ?? 0,
        b = z.toRatio ?? 1
      assert(0 <= a && a < b && b <= 1, z.id)
      for (const ring of z.geometry.coordinates) {
        assert(ring.length >= 4, z.id)
        assert.deepEqual(ring[0], ring.at(-1), z.id)
        ring.forEach(coord)
      }
    }
    for (const r of p.movements) {
      moves++
      team(r.factionId)
      assert(r.path.length >= 2)
      r.path.forEach(coord)
      const a = r.startRatio ?? 0,
        b = r.endRatio ?? 1
      assert(0 <= a && a < b && b <= 1)
    }
    for (const e of p.encirclements ?? []) {
      circles++
      team(e.attackerFactionId)
      team(e.trappedFactionId)
      coord(e.center)
      e.polygon.forEach(coord)
      assert.deepEqual(e.polygon[0], e.polygon.at(-1))
    }
    for (const w of p.frontlines ?? []) {
      team(w.factionId)
      w.line.forEach(coord)
    }
    for (const a of p.annotations ?? []) coord(a.coord)
    let lastChange = 0
    for (const e of p.controlChanges ?? []) {
      assert(e.triggerAtRatio >= lastChange, c.id + p.id + ' 请按时间排列据点事件')
      lastChange = e.triggerAtRatio
      assert(loc.has(e.locationId))
      team(e.newController)
      assert(e.triggerAtRatio >= 0 && e.triggerAtRatio <= 1)
    }
  }
}
for (const name of [
  'rivers_major',
  'land',
  'borders',
  'lakes',
  'railways_1937_1948',
  'china_modern_provinces',
]) {
  const obj = load('/data/overlays/' + name + '.geojson')
  assert(obj.features.length > 0)
}
for (const root of ['day', 'terrain']) assert(existsSync('public/data/' + root + '/overview.webp'))
console.log(
  '通过校验，共 ' +
    dyn.size +
    ' 个时代、' +
    areas +
    ' 个区域、' +
    cs.size +
    ' 场战役、' +
    phases +
    ' 个阶段、' +
    moves +
    ' 条行动路线、' +
    circles +
    ' 个合围圈。',
)
let epochCount = 0
let changes = 0
for (const dynasty of dynasties) {
  const epochs = dynasty.epochs
  if (!epochs) continue
  assert(
    epochs.some((e) => e.year === dynasty.snapshotYear),
    dynasty.id,
  )
  const years = new Set()
  for (const [i, e] of epochs.entries()) {
    const key = dynasty.id + ' ' + e.year
    assert(Number.isInteger(e.year) && e.year !== 0 && (!i || e.year > epochs[i - 1].year), key)
    years.add(e.year)
    assert(e.title && e.description && e.polities.length > 0 && e.focusIds.length > 0, key)
    const names = ids(e.polities)
    assert(
      e.focusIds.every((id) => names.has(id)),
      key,
    )
    const geo = load(e.geojsonPath)
    assert.deepEqual(new Set(geo.features.map((f) => f.properties.polityId)), names, key)
    for (const p of e.polities) coord(p.capital.coord)
    for (const f of geo.features) {
      if (f.properties.labelCoord) coord(f.properties.labelCoord)
      const g = f.geometry
      assert(['Polygon', 'MultiPolygon'].includes(g.type))
      for (const rings of g.type === 'Polygon' ? [g.coordinates] : g.coordinates)
        for (const ring of rings) {
          assert.deepEqual(ring[0], ring.at(-1))
          ring.forEach(coord)
        }
    }
    if (e.changePath) {
      assert(i > 0, key)
      const diffs = load(e.changePath).features
      assert(
        diffs.length && diffs.every((f) => ['gain', 'loss', 'admin'].includes(f.properties.kind)),
        key,
      )
      for (const f of diffs) if (f.properties.point) coord(f.properties.point)
      changes++
    }
    epochCount++
  }
  assert.equal(years.size, epochs.length)
}
console.log('共 ' + epochCount + ' 个朝内节点，' + changes + ' 组变化标绘。')

const names = load('/data/gazetteer.json')
for (const p of names) {
  assert(dyn.has(p.era) && p.name && p.modern && [1, 2, 3].includes(p.rank), p.name)
  assert(['city', 'site', 'region', 'pass'].includes(p.kind), p.name)
  coord(p.coord)
  for (const year of [p.from, p.to])
    if (year !== undefined) assert(Number.isInteger(year) && year !== 0)
  assert((p.from ?? -Infinity) <= (p.to ?? Infinity), p.name)
}
for (const d of dynasties) {
  const group = names.filter((p) => p.era === d.id)
  for (const { year } of d.epochs ?? [{ year: d.snapshotYear }]) {
    const found = group.filter((p) => (p.from ?? -Infinity) <= year && year <= (p.to ?? Infinity))
    const id = d.name + year
    assert(found.length > 0, id + ' 缺少地名')
    assert.equal(
      new Set(found.map((p) => [p.name, ...p.coord].join(' '))).size,
      found.length,
      id + ' 重复地名',
    )
  }
}
let cueCount = 0
for (const meta of campaigns) {
  const c = load(meta.path)
  if (c.persistTrail != null) assert.equal(typeof c.persistTrail, 'boolean')
  const loc = ids(c.keyLocations)
  for (const p of c.phases) {
    assert(p.commentary?.length >= 1 && p.commentary[0].at === 0, c.id + p.title)
    for (const [i, line] of p.commentary.entries()) {
      assert(line.text.trim() && line.at < 1 && (i === 0 || line.at > p.commentary[i - 1].at))
      for (const id of line.locations) assert(loc.has(id), line.text)
      cueCount++
    }
  }
}
console.log('已校验 ' + names.length + ' 条分期地名和 ' + cueCount + ' 段战局讲解。')

// 当代中国的离线索引、分层边界和专题图层
{
  const { readdirSync } = await import('node:fs')
  const root = '100000'
  const read = (file) => load('/data/modern/' + file)
  const text = (v) => typeof v === 'string' && v.trim().length > 0
  const rank = (n) => [1, 2, 3].includes(n)
  const point = (p) => {
    assert(Array.isArray(p) && p.length === 2)
    coord(p)
  }
  const features = (file) => {
    const geo = read(file)
    assert.equal(geo.type, 'FeatureCollection', file)
    assert(Array.isArray(geo.features) && geo.features.length, file)
    for (const f of geo.features) assert(f.type === 'Feature' && f.geometry && f.properties, file)
    return geo.features
  }

  const rows = read('index.json')
  assert(Array.isArray(rows) && rows.length)
  const index = new Map()
  const children = new Map()
  for (const area of rows) {
    const { code, name, parent, center, bbox } = area
    assert(typeof code === 'string' && /^\d{6}$/.test(code) && code !== root && text(name), code)
    assert(!index.has(code), '重复区划编码 ' + code)
    point(center)
    assert(Array.isArray(bbox) && bbox.length === 4 && bbox[0] < bbox[2] && bbox[1] < bbox[3], code)
    index.set(code, area)
    if (!children.has(parent)) children.set(parent, new Set())
    children.get(parent).add(code)
  }
  // 层级严格递增可排除循环。直辖市、港澳及省直辖县级单位可跳过地级。
  for (const { code, parent, level } of rows) {
    const up = index.get(parent)?.level
    const valid =
      (level === 'province' && parent === root && children.has(code)) ||
      (level === 'city' && up === 'province') ||
      (level === 'county' && (up === 'city' || up === 'province'))
    assert(valid, '无效上下级关系 ' + parent + ' → ' + code)
  }
  const files = readdirSync('public/data/modern/shapes').filter((f) => f.endsWith('.json'))
  assert.deepEqual(new Set(files), new Set([...children.keys()].map((c) => c + '.json')))

  for (const [parent, expected] of [...children, ['provinces', children.get(root)]]) {
    const found = new Set()
    let dashes = false
    for (const { properties, geometry } of features(
      parent === 'provinces' ? 'provinces.json' : 'shapes/' + parent + '.json',
    )) {
      const { code, name } = properties
      const area = index.get(code)
      const key = parent + ' / ' + (code ?? name)
      if (code === undefined) {
        assert(parent === root && name === '海上诸段线' && !dashes, key)
        dashes = true
      } else {
        assert(expected.has(code) && !found.has(code) && area.name === name, key)
        found.add(code)
      }
      const { type, coordinates } = geometry
      assert(['Polygon', 'MultiPolygon'].includes(type) && coordinates.length, key)
      const [cx, cy] = area?.center ?? [0, 0]
      let west = Infinity,
        south = Infinity,
        east = -Infinity,
        north = -Infinity
      let contains = false
      for (const polygon of type === 'Polygon' ? [coordinates] : coordinates) {
        assert(polygon.length, key)
        let inside = false
        for (const ring of polygon) {
          assert(ring.length >= 4, key)
          assert.deepEqual(ring[0], ring.at(-1), key)
          let [px, py] = ring[0]
          let twiceArea = 0
          for (const vertex of ring) {
            point(vertex)
            const [x, y] = vertex
            west = Math.min(west, x)
            south = Math.min(south, y)
            east = Math.max(east, x)
            north = Math.max(north, y)
            twiceArea += (px - x) * (py + y)
            // 射线穿越次数按奇偶计算，内环扣除飞地或孔洞。
            if (y > cy !== py > cy && cx < x + ((cy - y) * (px - x)) / (py - y)) inside = !inside
            px = x
            py = y
          }
          assert(twiceArea !== 0, '零面积边界 ' + key)
        }
        if (inside) contains = true
      }
      if (area) {
        if (parent !== 'provinces')
          assert.deepEqual([west, south, east, north], area.bbox, '外包框不符 ' + key)
        assert(contains, '中心点在区划外 ' + key)
      }
    }
    assert.deepEqual(found, expected, '下级区划与边界不符 ' + parent)
    if (parent === root) assert(dashes, '全国图缺少海上诸段线')
  }

  const towns = read('towns.json')
  let townCount = 0
  for (const [code, list] of Object.entries(towns)) {
    assert(index.has(code) && !children.has(code), '乡镇上级无效 ' + code)
    assert(Array.isArray(list) && list.length && list.every(text), code)
    assert.equal(new Set(list.map((v) => v.trim())).size, list.length, '重复乡镇 ' + code)
    townCount += list.length
  }
  assert(townCount > 0)
  let townMarkers = 0
  const pointsAvailable = existsSync('public/data/modern/town-points.json')
  for (const [code, group] of Object.entries(pointsAvailable ? read('town-points.json') : {})) {
    const [x, y, X, Y] = index.get(code).bbox
    for (const [name, p] of Object.entries(group)) {
      assert(towns[code].includes(name), code + name)
      point(p)
      assert(p[0] >= x && p[0] <= X && p[1] >= y && p[1] <= Y, code + name)
      townMarkers++
    }
  }
  if (pointsAvailable) assert(townMarkers > 0 && townMarkers <= townCount)
  let routes = 0
  for (const file of ['roads.geojson', 'rail.geojson']) {
    for (const { properties, geometry } of features(file)) {
      const { type, coordinates } = geometry
      const { rank: n, source, name } = properties
      assert(rank(n) && text(source) && (name === undefined || text(name)), file)
      assert(['LineString', 'MultiLineString'].includes(type) && coordinates.length, file)
      for (const line of type === 'LineString' ? [coordinates] : coordinates) {
        assert(line.length >= 2, file)
        line.forEach(point)
        assert(
          line.some(([x, y]) => x !== line[0][0] || y !== line[0][1]),
          '零长度交通线 ' + file,
        )
      }
      routes++
    }
  }
  const labels = read('physical.json')
  const kinds = new Set([
    'river',
    'mountain',
    'peak',
    'lake',
    'sea',
    'plateau',
    'basin',
    'desert',
    'plain',
  ])
  const seen = new Set()
  assert(Array.isArray(labels) && labels.length)
  for (const label of labels) {
    const { name, kind, angle } = label
    assert(text(name) && kinds.has(kind) && rank(label.rank), name)
    point(label.coord)
    if (angle !== undefined) assert(Number.isFinite(angle) && Math.abs(angle) <= 180, name)
    const key = [name, ...label.coord].join(' ')
    assert(!seen.has(key), '重复自然地理标注 ' + key)
    seen.add(key)
  }
  console.log(
    `当代地图已校验 ${rows.length} 个区划、${children.size} 份边界、${townCount} 条乡镇街道、${townMarkers} 处参考位置、` +
      `${routes} 组交通线和 ${labels.length} 个自然地理标注。`,
  )
}

{
  const { buildLookup } = await import('./link-places.mjs')
  const districts = load('/data/modern/ancient.json')
  assert.deepEqual(districts, buildLookup(), '古今对照与地图数据不一致，请运行 npm run link-places')
  const matched = names.filter((p) => districts[p.coord.join(',')])
  console.log(
    '古今对照已校验 ' +
      names.length +
      ' 条分期地名，其中 ' +
      matched.length +
      ' 条匹配到当代区划。',
  )

  // The two entry points should agree when the same city appears in an era's index and capital list.
  for (const era of dynasties) {
    const list = names.filter((p) => p.era === era.id)
    for (const slice of [era, ...(era.epochs ?? [])]) {
      const y = slice.year ?? era.snapshotYear
      for (const { capital: p } of slice.polities) {
        const e = list.filter(
          (r) => r.name === p.ancientName && (r.from ?? -Infinity) <= y && (r.to ?? Infinity) >= y,
        )
        if (e.length === 1)
          assert.equal(
            districts[e[0].coord.join(',')]?.code,
            districts[p.coord.join(',')]?.code,
            era.id + ' ' + y + ' ' + p.ancientName + ' 的都城与地名索引落在不同区划',
          )
      }
    }
  }
}

{
  const { splitCatalog } = await import('./catalog.mjs')
  for (const [path, expected] of Object.entries(splitCatalog())) {
    const actual = load('/data/catalog/' + path)
    assert(
      JSON.stringify(actual) === JSON.stringify(expected),
      path + ' 与原始资料不一致，请运行 npm run link-places',
    )
  }
  const sites = load('/data/catalog/battle-sites.json')
  const markers = campaigns.flatMap((c) => load(c.path).keyLocations)
  console.log(
    '战役据点对照已校验 ' +
      markers.filter((k) => sites[k.coord.join(',')]).length +
      ' / ' +
      markers.length +
      ' 处。',
  )
}

await import('./check-historical.mjs')
await import('./check-regions.mjs')
