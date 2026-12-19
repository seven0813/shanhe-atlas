import type { DynastyMeta } from './dynasty'
import type { CampaignScript } from './campaign'
export type Coord = [number, number]
export type CameraView = {
  center: Coord
  zoom: number
  // Raw map camera, with viewport offsets already applied.
  exact?: boolean
  pitch?: number
  bearing?: number
  bounds?: [Coord, Coord]
}
export type CampaignMeta = Pick<
  CampaignScript,
  'id' | 'title' | 'subtitle' | 'category' | 'dynastyId' | 'dateRange' | 'locationCoord'
> & { path: string }
export type Place = {
  name: string
  aliases: string[]
  coord: Coord
  byEra?: Record<string, string>
  from?: number
  to?: number
}
export type PlaceEntry = {
  era: string
  name: string
  modern: string
  coord: Coord
  kind: 'city' | 'pass' | 'site' | 'region'
  rank: 1 | 2 | 3
  from?: number
  to?: number
}
export type District = { code: string; names: string[]; note?: string; partial?: boolean }
export interface Catalog {
  districts: Record<string, District | null>
  gazetteer: PlaceEntry[]
  dynasties: DynastyMeta[]
  campaigns: CampaignMeta[]
  places: Place[]
}
export type Layers = {
  relief: boolean
  borders: boolean
  rivers: boolean
  names: boolean
  capitals: boolean
  labels: boolean
  battles: boolean
  rail: boolean
  units: boolean
  zones: boolean
  trail: boolean
  changes: boolean
  grid: boolean
  legend: boolean
}
export interface AtlasMap {
  project: (c: Coord) => Coord
  unproject: (x: number, y: number) => Coord
  zoom: () => number
  changeZoom: (by: number) => void
  flyTo: (camera: CameraView, ms?: number) => void
  render: () => void
  destroy: () => void
}
