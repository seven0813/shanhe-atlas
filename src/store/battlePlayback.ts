import { create } from 'zustand'
import type { CampaignScript } from '../types/campaign'
import type { CampaignMeta } from '../types/map'

interface Playback {
  series: boolean
  speech: 'off' | 'waiting' | 'on'
  notice: string
}

// These switches belong to a viewing session. A page load never starts speech.
export const usePlayback = create<Playback>(() => ({ series: false, speech: 'off', notice: '' }))

export function playlist(c: CampaignScript, catalog: CampaignMeta[]) {
  if (c.category !== 'anti_japanese' && c.category !== 'civil_war') return null
  // The manifest puts each overview first, then its campaigns in narrative order.
  const entries = catalog.filter((item) => item.category === c.category)
  const index = entries.findIndex((item) => item.id === c.id)
  if (index < 0) return null
  return { index, count: entries.length, first: entries[0], next: entries[index + 1] }
}

// Only the clock reaches this function. Seeking or clicking a sentence must not advance.
export function finishSeries(s: {
  campaign: CampaignScript | null
  data: { campaigns: CampaignMeta[] }
  enter: (id: string) => Promise<void>
  set: (state: { playing: false; progress: number }) => void
}) {
  if (!s.campaign || !usePlayback.getState().series) return false
  const list = playlist(s.campaign, s.data.campaigns)
  if (!list) return false
  if (list.next) void s.enter(list.next.id)
  else s.set({ playing: false, progress: 1 })
  return true
}

// A voice may take longer than its cue, especially at 2×. Hold just before the
// next cue until it finishes. The speech controller releases this on every exit.
let speechLimit = 1
export function holdForSpeech(limit = 1) {
  speechLimit = limit
}
export function limitForSpeech() {
  return speechLimit
}
