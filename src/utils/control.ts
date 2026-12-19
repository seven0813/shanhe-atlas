import type { CampaignScript } from '../types/campaign'

// Rebuild from the opening position so rewinding and seeking work without a history log.
export function controlAt(c: CampaignScript, phase: number, progress: number) {
  const owners = new Map(c.keyLocations.map((k) => [k.id, k.initialController]))
  for (let i = 0; i <= phase; i++)
    for (const e of c.phases[i].controlChanges ?? [])
      if (i < phase || progress >= e.triggerAtRatio) owners.set(e.locationId, e.newController)
  return owners
}
