import type { CampaignPhase, CampaignScript } from '../types/campaign'

export function lineAt(phase: CampaignPhase, progress: number) {
  let i = 0
  while (i + 1 < phase.commentary.length && progress >= phase.commentary[i + 1].at) i++
  return i
}

export function activeLine(s: {
  campaign: CampaignScript | null
  phase: number
  progress: number
}) {
  return s.campaign ? lineAt(s.campaign.phases[s.phase], s.progress) : 0
}

// The still frame should already show the action described in the line.
export function stillFrame(p: CampaignPhase, i: number) {
  const next = p.commentary[i + 1]
  return next ? next.at - (next.at - p.commentary[i].at) * 0.19 : 1
}
