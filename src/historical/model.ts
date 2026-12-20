import { create } from 'zustand'
import { atlas } from '../store/useAtlasStore'
import type { FeatureCollection, MultiLineString } from 'geojson'
import raw from './routes.geojson?raw'

export type Topic = 'yellow' | 'canal' | 'wall'
type Flag = Topic | 'mainOnly' | 'swipe' | 'regions'
type Settings = Record<Flag, boolean> & { toggle: (flag: Flag) => void }
export const useHistoryLayers = create<Settings>((set, get) => ({
  regions: true,
  yellow: false,
  canal: false,
  wall: false,
  mainOnly: false,
  swipe: true,
  toggle(flag) {
    set({ [flag]: !get()[flag] })
    const a = atlas()
    if ((flag === 'mainOnly' || flag === 'swipe') && a.second)
      a.set({ selected: '', pin: null, second: { ...a.second, selected: '' } })
    a.map?.render()
  },
}))

type Slice = {
  topic: Topic
  name: string
  start: number
  end: number
  caption: string
}
const routes: FeatureCollection<MultiLineString, Slice> = JSON.parse(raw)
export function routesAt(year: number) {
  return routes.features.filter(({ properties: p }) => p.start <= year && p.end >= year)
}
