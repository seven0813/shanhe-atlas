import type { CameraView, Coord } from './map'
export const categories = {
  anti_japanese: '抗日战争',
  civil_war: '解放战争',
  long_march: '土地革命与长征',
  ancient: '古代名战',
}
export type CampaignCategory = keyof typeof categories
export interface CampaignScript {
  id: string
  title: string
  subtitle: string
  category: CampaignCategory
  dynastyId: string
  dateRange: string
  locationCoord: Coord
  defaultOverlay: { showRailways: boolean; showModernBorders: boolean }
  overviewCamera: CameraView
  summary: string
  outcome: string
  /** Defaults to true. Can be disabled for scripts with unrelated scenes. */
  persistTrail?: boolean
  factions: Record<
    string,
    {
      name: string
      shortName: string
      color: string
      commanders: string[]
      initialStrength: string
      strengthNumber?: number
    }
  >
  keyLocations: {
    id: string
    name: string
    modernNote?: string
    coord: Coord
    importance: 'major' | 'minor'
    initialController: string
  }[]
  phases: CampaignPhase[]
}
export interface CampaignZone {
  id: string
  factionId: string
  label: string
  anchor: Coord
  geometry: { type: 'Polygon'; coordinates: Coord[][] }
  hatch?: boolean
  /** Start inclusive, end exclusive. Omit the end to keep the zone on the final frame. */
  fromRatio?: number
  toRatio?: number
}
export interface CampaignPhase {
  id: string
  index: number
  title: string
  dateLabel: string
  durationMs: number
  camera: CameraView
  commentary: { at: number; text: string; locations: string[] }[]
  /** Dated totals in people, or notes accompanying the live count of mapped sites. */
  situation?: {
    at: number
    date: string
    caption: string
    scope?: string
    strength?: Record<string, number>
  }[]
  narrative: string
  highlights: string[]
  zones?: CampaignZone[]
  movements: {
    id: string
    factionId: string
    unitLabel: string
    /** Only when the commander of this specific formation is documented. */
    commander?: string
    type: 'advance' | 'flank' | 'retreat' | 'block'
    path: Coord[]
    smooth?: boolean
    startRatio?: number
    endRatio?: number
    width?: number
  }[]
  frontlines?: {
    id: string
    factionId: string
    label?: string
    line: Coord[]
    style: 'defense' | 'blockade'
  }[]
  encirclements?: {
    id: string
    attackerFactionId: string
    trappedFactionId: string
    label: string
    center: Coord
    polygon: Coord[]
    appearAtRatio?: number
  }[]
  controlChanges?: {
    locationId: string
    newController: string
    triggerAtRatio: number
    eventNote?: string
  }[]
  annotations?: { coord: Coord; text: string; type: 'battle' | 'note' | 'victory' }[]
}
