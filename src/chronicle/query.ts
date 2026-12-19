import type { CampaignMeta, Coord, District, PlaceEntry } from '../types/map'
import type { DynastyMeta } from '../types/dynasty'

export type Target = {
  name: string
  coord: Coord
  district?: District | null
  source?: string
  origin?: { index: number; year: number }
}
type Face = { name: string; color: string; arcs: number[] }
type Frame = { year: number; faces: Face[]; capitals: [string, number, number][] }
type Marker = { name: string; coord: Coord; phase: number }
export type Chronicle = {
  arcs: Coord[][]
  frames: Frame[][]
  battles: { id: string; markers: Marker[] }[]
  labels: Omit<PlaceEntry, 'rank' | 'modern'>[]
}
export type Name = { name: string; km: number; type: string }
export type Year = { year: number; index: number; epoch: number; title: string }
export type Period = { owner?: string; color?: string; names: Name[]; years: Year[] }
export type Milestone = {
  title: string
  id: string
  date: string
  location: string
  km: number
  phase: number
}

// Each edge is counted once. One ray per unique arc is enough for all periods.
// The parity rule handles holes, disjoint islands and nested enclaves.
export function controlAt(index: Chronicle, [x, y]: Coord) {
  const crossed = index.arcs.map((line) => {
    let odd = false
    for (let i = 1; i < line.length; i++) {
      const [u, v] = line[i - 1],
        [a, b] = line[i]
      if (b > y !== v > y && x < a + ((y - b) * (u - a)) / (v - b)) odd = !odd
    }
    return odd
  })
  return index.frames.map((era) =>
    era.map((frame) =>
      frame.faces.find((face) => {
        let odd = false
        for (const id of face.arcs) if (crossed[id]) odd = !odd
        return odd
      }),
    ),
  )
}

const radians = Math.PI / 180
function distance([x, y]: Coord, [u, v]: Coord) {
  const h =
    Math.sin(((y - v) * radians) / 2) ** 2 +
    Math.cos(y * radians) * Math.cos(v * radians) * Math.sin(((x - u) * radians) / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)))
}
export function offset(km: number) {
  return km === 0 ? '同一图点' : km < 0.1 ? '不足 100 米' : '约 ' + Number(km.toFixed(1)) + ' 公里'
}
export function nearbyBattles(index: Chronicle, coord: Coord, campaigns: CampaignMeta[]) {
  const matches: Milestone[] = []
  for (const b of index.battles) {
    const meta = campaigns.find((c) => c.id === b.id)
    if (!meta) continue
    const nearest = b.markers
      .map((p) => ({ ...p, km: distance(coord, p.coord) }))
      .sort((a, b) => a.km - b.km)[0]
    if (nearest && nearest.km <= 40)
      matches.push({
        title: meta.title,
        id: b.id,
        date: meta.dateRange,
        location: nearest.name,
        km: nearest.km,
        phase: nearest.phase,
      })
  }
  return matches.sort((a, b) => a.km - b.km)
}

const kind = { city: '城邑', site: '遗址', pass: '关隘', region: '地域' }
export function timeline(index: Chronicle, point: Coord, dynasties: DynastyMeta[]) {
  const control = controlAt(index, point)
  const nearby = index.labels
    .map((p) => ({ ...p, km: distance(point, p.coord) }))
    .filter((p) => p.km <= 20 && p.kind !== 'region')
  return dynasties.map((d, i) => {
    const periods: Period[] = []
    const entries = nearby.filter((p) => p.era === d.id)
    let previous = ''
    for (const [j, f] of index.frames[i].entries()) {
      const event = d.epochs?.[j]
      if (!event || event.year !== f.year) throw new Error('年代索引与疆域数据版本不同')
      const candidates: Name[] = f.capitals
        .map(([name, x, y]) => ({ name, km: distance(point, [x, y]), type: '都城与驻地' }))
        .filter((p) => p.km <= 20)
      for (const p of entries)
        if ((p.from ?? -Infinity) <= f.year && f.year <= (p.to ?? Infinity))
          candidates.push({ name: p.name, km: p.km, type: kind[p.kind] })
      const names = candidates
        .sort((a, b) => a.km - b.km)
        .filter((p, k, all) => k === all.findIndex((q) => q.name === p.name))
        .slice(0, 3)
      const face = control[i][j]
      const key = JSON.stringify([face?.name, names])
      if (key !== previous) {
        periods.push({ owner: face?.name, color: face?.color, names, years: [] })
        previous = key
      }
      periods[periods.length - 1].years.push({
        year: f.year,
        index: i,
        epoch: j,
        title: event.title,
      })
    }
    return { id: d.id, label: d.shortName ?? d.name, title: d.name, periods }
  })
}
