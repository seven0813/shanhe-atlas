import type { Catalog, PlaceEntry } from '../types/map'
import { atlas } from '../store/useAtlasStore'

export const placeKinds = { city: '城邑', pass: '关隘', site: '遗址', region: '地域' }
export const applies = (p: PlaceEntry, year: number) =>
  (p.from === undefined || year >= p.from) && (p.to === undefined || year <= p.to)

const cache = new WeakMap<Catalog, Map<string, PlaceEntry[]>>()
export function entries(data: Catalog, era: string, year: number) {
  let byDate = cache.get(data)
  if (!byDate) {
    byDate = new Map()
    cache.set(data, byDate)
  }
  const key = era + '@' + year
  let found = byDate.get(key)
  if (!found) {
    const event = data.dynasties.find((d) => d.id === era)?.epochs?.find((e) => e.year === year)
    const story = event ? event.title + event.description : ''
    const priority = (p: PlaceEntry) => (p.name.length > 1 && story.includes(p.name) ? 0 : p.rank)
    found = data.gazetteer
      .filter((p) => p.era === era && applies(p, year))
      .sort((a, b) => priority(a) - priority(b))
    byDate.set(key, found)
  }
  return found
}
export function currentEntries() {
  const { data, index, current } = atlas()
  const d = data.dynasties[index]
  return entries(data, d.id, current?.year ?? d.snapshotYear)
}

export function placeDetail(p: PlaceEntry) {
  return [placeKinds[p.kind], p.name === p.modern ? '' : '今' + p.modern]
    .filter(Boolean)
    .join(' · ')
}
export function focusPlace(p: PlaceEntry, filter?: string) {
  const s = atlas()
  s.focus(
    {
      name: p.name,
      coord: p.coord,
      kind: p.kind,
      modernName: p.modern,
      filter,
    },
    Math.max(s.map?.zoom() ?? 0, p.kind === 'region' ? 5.2 : 6.2),
  )
}
export async function locateEntry(p: PlaceEntry, index: number, year: number) {
  const s = atlas()
  if (
    s.campaign ||
    s.index !== index ||
    year !== (s.current?.year ?? s.data.dynasties[index].snapshotYear)
  ) {
    const epoch = s.data.dynasties[index].epochs?.findIndex((e) => e.year === year)
    if (epoch == null || epoch < 0) return
    await s.choose(index, false, epoch, true)
  }
  const next = atlas()
  if (
    !next.campaign &&
    next.index === index &&
    year === (next.current?.year ?? next.data.dynasties[index].snapshotYear)
  )
    focusPlace(p)
}

// A link can open a name from the active year, including a capital hidden by other labels.
export function focusNamedPlace(name: string) {
  const s = atlas()
  const d = s.data.dynasties[s.index]
  const polity = (s.current?.polities ?? d.polities).find((p) => p.capital.ancientName === name)
  if (polity) {
    const { capital } = polity
    s.focus({
      name,
      coord: capital.coord,
      kind: 'capital',
      modernName: capital.modernName,
      detail: polity.name,
    })
    return
  }
  const p = currentEntries().find((p) => p.name === name)
  if (p) focusPlace(p)
}
