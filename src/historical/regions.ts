import type { MultiLineString } from 'geojson'
import type { Coord } from '../types/map'
import han from './regions/han.json' with { type: 'json' }
import wei from './regions/wei.json' with { type: 'json' }
import wu from './regions/wu.json' with { type: 'json' }
import jin from './regions/jin.json' with { type: 'json' }
import liu from './regions/liu.json' with { type: 'json' }
import tang from './regions/tang.json' with { type: 'json' }
import song from './regions/song.json' with { type: 'json' }
import liao from './regions/liao.json' with { type: 'json' }
import yuan from './regions/yuan.json' with { type: 'json' }
import late from './regions/late.json' with { type: 'json' }

// Edges are shared by the two adjacent regions. An empty neighbor closes
// the mesh far beyond the map. Only the matching polity supplies its outline.
type Mesh = { centers: Record<string, number[]>; edges: (string | number[][])[][] }
export type Region = { name: string; center: Coord; sides: Coord[][] }
export type RegionGroup = { lines: MultiLineString; regions: Region[] }
type Sheet = { title: string; groups: Record<string, RegionGroup> }
type Names = Record<string, string>

// Soften long straight segments at close zoom. Endpoints at junctions stay
// fixed and the outline used for point queries is the one we actually draw.
function soften(path: Coord[]) {
  const result = [path[0]]
  for (let i = 1; i < path.length - 1; i++) {
    const [x, y] = path[i]
    const toward = ([a, b]: Coord): Coord => {
      const t = Math.min(0.22, 0.14 / Math.hypot(a - x, b - y))
      return [(1 - t) * x + t * a, (1 - t) * y + t * b]
    }
    const a = toward(path[i - 1]),
      b = toward(path[i + 1])
    result.push(a, [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4], b)
  }
  result.push(path[path.length - 1])
  return result
}

const sides = new WeakMap<Coord[], Coord[]>()

function group(source: Mesh, names: Names = {}, centers: Record<string, Coord> = {}): RegionGroup {
  const { centers: anchors, edges } = source
  const units = new Map<string, Region>()
  const lines: MultiLineString = { type: 'MultiLineString', coordinates: [] }
  for (const [key, anchor] of Object.entries(anchors)) {
    const name = names[key] ?? key
    if (!name || units.has(name)) continue
    units.set(name, {
      name,
      center: (centers[name] ?? anchors[name] ?? anchor) as Coord,
      sides: [],
    })
  }
  for (const [a, b, raw] of edges as [string, string, Coord[]][]) {
    const left = names[a] ?? a,
      right = names[b] ?? b
    if (left === right) continue
    const path = sides.get(raw) ?? soften(raw)
    sides.set(raw, path)
    units.get(left)?.sides.push(path)
    units.get(right)?.sides.push(path)
    if (b) lines.coordinates.push(path)
  }
  return { lines, regions: [...units.values()] }
}

// A horizontal ray can cross the sides in any order. Shared edges disappear
// from both drawing and hit testing when two districts are merged.
export function containsRegion(r: Region, [x, y]: Coord) {
  if (!r.sides.length) return true
  let inside = false
  for (const path of r.sides) {
    for (let i = 1; i < path.length; i++) {
      const [a, b] = path[i - 1],
        [c, d] = path[i]
      if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) inside = !inside
    }
  }
  return inside
}

// Callers first resolve the visible polity on the correct side of the swipe.
export function regionAt(sheet: Sheet | undefined, polity: string, point: Coord) {
  return sheet?.groups[polity]?.regions.find((r) => containsRegion(r, point))?.name
}

function three(year: number): Sheet {
  const groups: Sheet['groups'] = {
    wei:
      year < 264
        ? group(wei, year < 263 ? { 益州: '雍州' } : {})
        : group(
            jin,
            {
              秦州: '雍州',
              平州: '幽州',
              宁州: '益州',
              巴州: '益州',
              襄州: '荆州',
              湘州: '荆州',
              江州: '扬州',
            },
            { 扬州: [117.3, 32.12], 荆州: [112.75, 32.79] },
          ),
    wu: group(wu, year < 264 ? { 广州: '交州' } : {}, year < 264 ? { 交州: [110.4, 23.3] } : {}),
  }
  if (year < 263)
    groups.shu = {
      lines: { type: 'MultiLineString', coordinates: [] },
      regions: [{ name: '益州', center: [104.73, 28.5], sides: [] }],
    }
  return { title: '三国州界 · 同名州按政权分开', groups }
}

function songCircuits(south: boolean, year: number): Sheet {
  const names: Names = {}
  const centers: Record<string, Coord> = {}
  if (!south) {
    Object.assign(names, { 两浙东路: '两浙路', 两浙西路: '两浙路' })
    centers.两浙路 = [120.1, 29.6]
    if (year < 1072) {
      Object.assign(names, {
        京东东路: '京东路',
        京东西路: '京东路',
        京西南路: '京西路',
        京西北路: '京西路',
        河北东路: '河北路',
        河北西路: '河北路',
        淮南东路: '淮南路',
        淮南西路: '淮南路',
        永兴军路: '陕西路',
        秦凤路: '陕西路',
      })
      Object.assign(centers, {
        京东路: [117.45, 35.94],
        京西路: [112.62, 33.49],
        河北路: [115.71, 37.77],
        淮南路: [117.75, 32.3],
        陕西路: [108, 35.02],
      })
    }
    if (year < 1020) {
      Object.assign(names, { 江南东路: '江南路', 江南西路: '江南路' })
      centers.江南路 = [115.67, 28.13]
    }
    if (year < 1059) names.成都府路 = '益州路'
    if (year >= 1105) names.开封府界 = '京畿路'
  } else {
    // The southern court's circuit map ends at the frontier; do not revive
    // the northern administration during short-lived territorial advances.
    for (const key of [
      '京东东路',
      '京东西路',
      '京西北路',
      '开封府界',
      '河北东路',
      '河北西路',
      '河东路',
      '永兴军路',
      '秦凤路',
    ])
      names[key] = ''
    centers.京西南路 = [112.18, 32.06]
  }
  if (year >= 1118) names.梓州路 = '潼川府路'
  const groups: Sheet['groups'] = {
    [south ? 'southern-song' : 'northern-song']: group(song, names, centers),
  }
  if (!south && year >= 1044 && year <= 1115) groups.liao = group(liao)
  return {
    title: south ? '南宋诸路' : groups.liao ? '北宋诸路 · 辽按五京分区' : '北宋诸路',
    groups,
  }
}

function provinces(era: string, year: number): Sheet {
  const ming = era === 'ming',
    republic = era === 'republic-prewar'
  const names: Names = {
    交趾: ming && year === 1424 ? '交趾' : '',
    西藏: '',
    青海: '',
    西宁: ming ? '' : '甘肃',
    西康: '四川',
    河套西: '甘肃',
    宁夏: '',
    绥远: '',
    察哈尔: '',
    热河: '',
    奉天: '',
    吉林: '',
    黑龙江: '',
    新疆: '',
  }
  const centers: Record<string, Coord> = {}
  if (ming || year < 1667) {
    const lower = ming ? (year < 1403 ? '直隶' : '南直隶') : '江南'
    Object.assign(names, {
      直隶: ming ? (year < 1403 ? '北平' : '北直隶') : '直隶',
      安徽: lower,
      江苏: lower,
      湖北: '湖广',
      湖南: '湖广',
      甘肃: '陕西',
      西宁: ming ? '' : '陕西',
      河套西: '陕西',
    })
    centers[lower] = [117.93, 32.09]
    centers.湖广 = [112.37, 29.28]
    centers.陕西 = [107.13, 35.32]
    if (ming && year < 1413) names.贵州 = ''
  }
  if (year >= 1884) names.新疆 = '新疆'
  if (year >= 1907) Object.assign(names, { 奉天: '奉天', 吉林: '吉林', 黑龙江: '黑龙江' })
  if (republic && year >= 1929)
    Object.assign(names, {
      直隶: '河北',
      奉天: '辽宁',
      热河: '热河',
      察哈尔: '察哈尔',
      绥远: '绥远',
      宁夏: '宁夏',
      河套西: '宁夏',
      西宁: '青海',
      青海: '青海',
      西康: year >= 1939 ? '西康' : '',
    })
  const title = ming
    ? year === 1424
      ? '两京与布政使司 · 含交趾'
      : year < 1403
        ? '京师直隶与布政使司'
        : '两京与布政使司'
    : republic
      ? '民国主要省界 · 按图示政权范围裁切'
      : year < 1667
        ? '清初各省 · 江南、湖广尚未分省'
        : year < 1884
          ? '清代内地十八省'
          : '清末各省 · 含新疆及东北三省'
  return { title, groups: { [era]: group(late, names, centers) } }
}

// Only the atlas's actual frames are used. Never borrow the nearest sheet for
// a year that predates the system or has no sufficiently stable division.
function makeSheet(era: string, year: number): Sheet | undefined {
  const one = (title: string, g: RegionGroup): Sheet => ({ title, groups: { [era]: g } })
  switch (era) {
    case 'western-han':
      if (year >= -106)
        return one('西汉刺史部与司隶 · 监察分区', group(han, { 交州: '交趾部', 朔方: '朔方部' }))
      break
    case 'eastern-han': {
      const g = group(han, { 朔方: '并州', 交州: year < 203 ? '交趾部' : '交州' })
      const groups: Sheet['groups'] = { [era]: g }
      if (year === 208)
        for (const id of ['liubei', 'liuzhang', 'zhanglu', 'wu', 'shixie']) groups[id] = g
      return { title: '东汉州部 · 早期为监察分区', groups }
    }
    case 'three-kingdoms':
      return three(year)
    case 'western-jin': {
      const names: Names = { 襄州: '荆州', 巴州: '益州' }
      if (year < 291) names.江州 = '扬州'
      if (year < 307) names.湘州 = '荆州'
      if (year < 271) Object.assign(names, { 宁州: '益州', 平州: '幽州', 秦州: '雍州' })
      const groups: Sheet['groups'] = { [year === 316 ? 'jin-south' : era]: group(jin, names) }
      if (year === 266) groups.wu = group(wu)
      return { title: '西晋州界', groups }
    }
    case 'northern-southern':
      if (year <= 440)
        return {
          title: '刘宋主要州界 · 侨州从略',
          groups: {
            'liu-song': group(
              liu,
              year === 420 ? { 司州: '豫州', 南兖州: '徐州' } : { 司州: '豫州' },
            ),
          },
        }
      break
    case 'tang-high':
      if (year >= 627 && year < 733)
        return one(
          '贞观十道',
          group(
            tang,
            {
              京畿道: '关内道',
              都畿道: '河南道',
              山南东道: '山南道',
              山南西道: '山南道',
              黔中道: '江南道',
              江南西道: '江南道',
              江南东道: '江南道',
            },
            { 山南道: [109.48, 32.11], 江南道: [115.32, 28.17] },
          ),
        )
      if (year >= 733 && year <= 756) return one('开元十五道 · 监察分区', group(tang))
      break
    case 'northern-song':
      if (year >= 997) return songCircuits(false, year)
      break
    case 'southern-song':
      if (year >= 1133 && year < 1278) return songCircuits(true, year)
      break
    case 'yuan':
      if (year >= 1310 && year < 1368)
        return one(
          '中书省与行省 · 含宣政院辖地',
          group(yuan, { 和林: year >= 1312 ? '岭北' : '和林' }),
        )
      break
    case 'ming':
      if (year >= 1388) return provinces(era, year)
      break
    case 'qing-peak':
    case 'republic-prewar':
      return provinces(era, year)
  }
}
const cache = new Map<string, Sheet | undefined>()
export function regionsFor(era: string, year: number) {
  const key = era + '/' + year
  if (!cache.has(key)) cache.set(key, makeSheet(era, year))
  return cache.get(key)
}
