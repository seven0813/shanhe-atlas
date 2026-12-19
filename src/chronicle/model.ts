import { create } from 'zustand'
import { atlas, type Pin } from '../store/useAtlasStore'
import type { Target, Period, Year, Milestone } from './query'
import { offset } from './query'

type Session = { target: Target | null }
export const useChronicle = create<Session>(() => ({ target: null }))
export function openChronicle(target: Target) {
  const s = atlas()
  s.set({ playing: false })
  useChronicle.setState({ target })
}
export function dismissChronicle() {
  useChronicle.setState({ target: null })
}

export type ChroniclePin = Pin & { reference: Target; estimated: string; nearby: string }
export function referencePin(p: Pin | undefined | null): ChroniclePin | null {
  return p && 'reference' in p ? (p as ChroniclePin) : null
}
export async function visitYear(target: Target, date: Year, period: Period) {
  const s = atlas()
  const d = s.data.dynasties[date.index]
  if (s.compare >= 0) await s.contrast(-1)
  await s.choose(date.index, false, date.epoch, true)
  const now = atlas()
  if (
    now.modern ||
    now.campaign ||
    now.busy ||
    now.index !== date.index ||
    now.current?.year !== date.year
  )
    return
  // Keep this coordinate even when the nearest historical city is many kilometres away.
  const pin: ChroniclePin = {
    name: target.name,
    coord: target.coord,
    reference: { ...target, origin: { index: date.index, year: date.year } },
    estimated: period.owner ?? '本期未覆盖',
    nearby: period.names.map((p) => p.name + '（' + offset(p.km) + '）').join('、'),
  }
  now.focus(pin, 6.4)
  const q = new URLSearchParams(location.search)
  for (const key of ['mode', 'place', 'battle', 'play']) q.delete(key)
  q.set('era', d.id)
  q.set('year', String(date.year))
  q.set('play', '0')
  history.replaceState(null, '', '?' + q)
}
export async function visitBattle(item: Milestone) {
  await atlas().enter(item.id)
  const s = atlas()
  if (s.campaign?.id !== item.id || s.modern || s.busy) return
  if (item.phase > 0) s.go(item.phase)
}
