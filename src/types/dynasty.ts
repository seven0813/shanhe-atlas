import type { CameraView, Coord } from './map'
import type { FeatureCollection, Polygon, MultiPolygon } from 'geojson'
export interface PolityInfo {
  id: string
  name: string
  color: string
  borderColor: string
  capital: { ancientName: string; modernName: string; coord: Coord }
  approxAreaKm2?: string
  role: 'primary' | 'rival' | 'vassal' | 'neighbor'
}
export interface DynastyMeta {
  id: string
  order: number
  name: string
  shortName?: string
  epochs?: (Pick<
    Epoch,
    'year' | 'title' | 'shortTitle' | 'focusIds' | 'geojsonPath' | 'changePath'
  > & { description?: string })[]
  periodLabel: string
  snapshotYear: number
  snapshotLabel: string
  summary: string
  keyFacts: string[]
  polities: PolityInfo[]
  relatedCampaignIds: string[]
  geojsonPath: string
  defaultCamera: CameraView
}
export type Territory = FeatureCollection<
  Polygon | MultiPolygon,
  { polityId: string; name: string; role: string; labelCoord?: Coord }
>

export interface Epoch {
  year: number
  title: string
  shortTitle?: string
  description: string
  polities: PolityInfo[]
  geojsonPath: string
  focusIds: string[]
  changePath?: string
}
export type Changes = FeatureCollection<
  Polygon | MultiPolygon,
  {
    kind: 'gain' | 'loss' | 'admin'
    point?: Coord
    label?: string
  }
>
export function yearLabel(year: number) {
  return (year < 0 ? '前' : '') + Math.abs(year) + '年'
}
