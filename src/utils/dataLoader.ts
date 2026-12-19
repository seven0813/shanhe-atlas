import type { CampaignScript } from '../types/campaign'
import type { Catalog } from '../types/map'
import type { Territory, Epoch } from '../types/dynasty'
import type { FeatureCollection } from 'geojson'
const cache = new Map<string, Promise<unknown>>()
export function loadJSON<T>(path: string): Promise<T> {
  if (!cache.has(path))
    cache.set(
      path,
      fetch(path)
        .then((res) => {
          if (!res.ok) throw new Error('数据文件不可用 ' + path)
          return res.json()
        })
        .catch((e) => {
          cache.delete(path)
          throw e
        }),
    )
  return cache.get(path) as Promise<T>
}
export async function fetchCatalog(): Promise<Catalog> {
  const catalog = await loadJSON<Omit<Catalog, 'gazetteer' | 'districts'>>(
    '/data/catalog/index.json',
  )
  return { ...catalog, gazetteer: [], districts: {} }
}
export const fetchEra = (id: string) =>
  loadJSON<Pick<Catalog, 'gazetteer' | 'districts'> & { epochs: Epoch[] }>(
    '/data/catalog/' + id + '.json',
  )
export const fetchSites = () => loadJSON<Catalog['districts']>('/data/catalog/battle-sites.json')
export async function fetchSearch() {
  const [gazetteer, districts] = await Promise.all([
    loadJSON<Catalog['gazetteer']>('/data/gazetteer.json'),
    loadJSON<Catalog['districts']>('/data/modern/ancient.json'),
  ])
  return { gazetteer, districts }
}
export const fetchCampaign = (path: string) => loadJSON<CampaignScript>(path)
export const fetchDynasty = (path: string) => loadJSON<Territory>(path)
export const overlay = (name: string) =>
  loadJSON<FeatureCollection>('/data/overlays/' + name + '.geojson')
