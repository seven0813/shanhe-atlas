import { fitModern, leaveModern } from '../modern/model'
import { create } from 'zustand'
import { limitForSpeech, finishSeries } from './battlePlayback'
import { fetchCampaign, fetchDynasty, fetchEra, fetchSites, loadJSON } from '../utils/dataLoader'
import type { CampaignCategory, CampaignScript } from '../types/campaign'
import type { Territory, Changes, Epoch } from '../types/dynasty'
import type { AtlasMap, Catalog, Coord, Layers, PlaceEntry, CameraView } from '../types/map'

export type Panel = 'campaigns' | 'layers' | 'search' | 'compare' | 'about' | 'eras' | null
const defaults: Layers = {
  relief: true,
  borders: false,
  rivers: true,
  names: true,
  capitals: true,
  labels: true,
  battles: true,
  rail: false,
  units: true,
  trail: true,
  zones: true,
  grid: true,
  changes: true,
  legend: true,
}
export type Pin = {
  name: string
  coord: Coord
  detail?: string
  kind?: PlaceEntry['kind'] | 'capital'
  modernName?: string
  filter?: string
  battleSite?: boolean
}
type Reference = {
  geo: Territory
  current: Epoch | null
  gazetteer: PlaceEntry[]
  selected: string
}
type HistoryView = {
  campaign: CampaignScript | null
  phase: number
  layers: Layers
  pin: Pin
  drawer: boolean
  selected: string
  progress: number
  compare: number
  second: Reference | null
  camera: CameraView
  width: number
  height: number
}
interface Atlas {
  modern: boolean
  openModern: (linked?: boolean) => void
  historyView: HistoryView | null
  backToHistory: () => void
  density: 0 | 1 | 2
  data: Catalog
  index: number
  geo: Territory | null
  evolution: boolean
  epoch: number
  change: Changes | null
  current: Epoch | null
  seekYear: (epoch: number, run?: boolean) => Promise<void>
  switchMode: (evolution: boolean) => void
  compare: number
  second: Reference | null
  map: AtlasMap | null
  campaign: CampaignScript | null
  phase: number
  playing: boolean
  progress: number
  speed: number
  auto: boolean
  night: boolean
  drawer: boolean
  panel: Panel
  category: CampaignCategory
  present: boolean
  layers: Layers
  dynastyLayers: Layers
  pin: Pin | null
  selected: string
  error: string
  busy: boolean
  points: Coord[]
  dev: boolean
  set: (s: Partial<Atlas>) => void
  choose: (index: number, run?: boolean, epoch?: number, evolution?: boolean) => Promise<void>
  contrast: (index: number, epoch?: number) => Promise<void>
  enter: (id: string) => Promise<void>
  go: (phase: number, progress?: number) => void
  step: (by: number) => void
  play: () => void
  reset: () => void
  focus: (pin: Pin, z?: number) => void
}
const query = new URLSearchParams(location.search)
let seq = 0,
  compareSeq = 0
export const useAtlasStore = create<Atlas>((set, get) => ({
  modern: false,
  historyView: null,
  backToHistory: () => {
    const s = get(),
      prev = s.historyView
    if (!s.modern || !prev) return
    seq++
    compareSeq++
    leaveModern()
    const { camera, width, height, ...saved } = prev
    const resized = width !== innerWidth || height !== innerHeight
    set({
      ...saved,
      drawer: resized ? innerWidth > 760 : saved.drawer,
      modern: false,
      historyView: null,
      playing: false,
      busy: false,
      panel: null,
      error: '',
    })
    s.map?.flyTo(resized ? { center: saved.pin.coord, zoom: 6.2 } : camera, 500)
  },
  openModern: (linked = false) => {
    seq++
    compareSeq++
    const s = get()
    const { pin, map, drawer, selected, compare, second, progress } = s
    const historyView: HistoryView | null =
      linked && pin && map && (!s.campaign || pin.battleSite)
        ? {
            pin,
            campaign: s.campaign,
            phase: s.phase,
            layers: s.layers,
            drawer,
            selected,
            compare,
            second,
            progress,
            width: innerWidth,
            height: innerHeight,
            camera: {
              center: map.unproject(innerWidth / 2, innerHeight / 2),
              zoom: map.zoom(),
              exact: true,
            },
          }
        : null
    set({
      historyView,
      modern: true,
      campaign: null,
      busy: false,
      error: '',
      playing: false,
      progress: 0,
      selected: '',
      compare: -1,
      second: null,
      panel: null,
      pin: null,
      drawer: innerWidth > 760,
      layers: s.campaign ? s.dynastyLayers : s.layers,
    })
  },
  density: 1,
  data: { districts: {}, gazetteer: [], dynasties: [], campaigns: [], places: [] },
  index: 0,
  geo: null,
  evolution: true,
  epoch: 0,
  current: null,
  change: null,
  compare: -1,
  second: null,
  map: null,
  campaign: null,
  phase: 0,
  playing: false,
  progress: 0,
  speed: 1,
  auto: true,
  night: localStorage.getItem('atlas-theme') === 'night',
  drawer: innerWidth > 760,
  category: 'anti_japanese',
  panel: null,
  present: false,
  layers: defaults,
  dynastyLayers: defaults,
  pin: null,
  selected: '',
  error: '',
  busy: false,
  points: [],
  dev: query.get('dev') === '1',
  set,
  seekYear: async (epoch, run = false) => {
    const s = get()
    await s.choose(s.index, run, epoch, true)
  },
  switchMode: (evolution) => {
    const s = get()
    if (s.evolution === evolution) return
    s.choose(s.index, evolution, 0, evolution)
  },
  choose: async (index, run = false, position, evolution = get().evolution) => {
    const { data, campaign, layers, dynastyLayers, compare } = get()
    const d = data.dynasties[index]
    if (!d) return
    const request = ++seq
    const sameEra =
      !get().modern && get().index === index && !campaign && get().evolution === evolution
    const returning =
      (!!campaign || get().modern) && get().index === index && position === undefined
    const epoch = position ?? (returning ? get().epoch : 0)
    const slice = evolution ? d.epochs?.[epoch] : null
    const keepView = sameEra && !!get().geo && position !== undefined && !get().pin
    set({ busy: true, panel: null, error: '', playing: run })
    try {
      const [geo, change, era] = await Promise.all([
        fetchDynasty(slice?.geojsonPath ?? d.geojsonPath),
        slice?.changePath ? loadJSON<Changes>(slice.changePath) : null,
        fetchEra(d.id),
      ])
      if (request !== seq) return
      const current = evolution ? (era.epochs[epoch] ?? null) : null
      const dl = campaign ? dynastyLayers : layers
      if (get().modern) leaveModern()
      if (compare === index) set({ compare: -1, second: null })
      set({
        geo,
        data:
          data.gazetteer === era.gazetteer
            ? data
            : {
                ...data,
                gazetteer: era.gazetteer,
                districts: era.districts,
                dynasties: data.dynasties.map((item, i) =>
                  i === index ? { ...item, epochs: era.epochs } : item,
                ),
              },
        modern: false,
        historyView: null,
        index,
        change,
        current,
        epoch,
        evolution,
        phase: 0,
        campaign: null,
        progress: 0,
        playing: get().playing,
        busy: false,
        selected: '',
        pin: null,
        layers: {
          ...dl,
          borders:
            sameEra && get().geo
              ? dl.borders
              : d.id === 'prc-modern' ||
                (data.dynasties[get().index]?.id !== 'prc-modern' && dl.borders),
        },
      })
      if (!keepView) get().reset()
      const next = current && d.epochs?.[epoch + 1]
      if (next) fetchDynasty(next.geojsonPath).catch(() => {})
    } catch (e) {
      if (request === seq) set({ error: String(e), busy: false })
    }
  },
  contrast: async (index, epoch) => {
    const request = ++compareSeq
    if (index < 0) {
      set({ compare: -1, second: null, panel: null })
      get().reset()
      return
    }
    try {
      const d = get().data.dynasties[index]
      if (!d || index === get().index) return
      const slice = epoch !== undefined && epoch >= 0 ? d.epochs?.[epoch] : null
      const [geo, era] = await Promise.all([
        fetchDynasty(slice?.geojsonPath ?? d.geojsonPath),
        fetchEra(d.id),
      ])
      if (request === compareSeq && index !== get().index && !get().modern && !get().campaign) {
        const current = slice ? era.epochs[epoch!] : null
        const second = { geo, current, gazetteer: era.gazetteer, selected: '' }
        const changed = get().compare !== index
        set({ compare: index, second, panel: null, playing: false, pin: null })
        if (changed) get().reset()
      }
    } catch (e) {
      if (request === compareSeq) set({ error: String(e) })
    }
  },
  enter: async (id) => {
    const { data } = get(),
      meta = data.campaigns.find((c) => c.id === id)
    if (!meta) return
    const request = ++seq
    set({ busy: true, panel: null, error: '', playing: false })
    try {
      const [c, sites] = await Promise.all([fetchCampaign(meta.path), fetchSites()])
      if (request !== seq) return
      const { layers, campaign, dynastyLayers } = get()
      if (get().modern) leaveModern()
      set({
        modern: false,
        historyView: null,
        campaign: c,
        data: { ...data, districts: { ...data.districts, ...sites } },
        category: c.category,
        phase: 0,
        progress: 0,
        playing: true,
        busy: false,
        pin: null,
        selected: '',
        drawer: innerWidth > 760,
        dynastyLayers: campaign ? dynastyLayers : layers,
        layers: {
          ...layers,
          rail: c.defaultOverlay.showRailways,
          borders: c.defaultOverlay.showModernBorders,
        },
      })
      get().reset()
    } catch (e) {
      if (request === seq) set({ error: String(e), busy: false })
    }
  },
  go: (phase, progress = 0) => {
    const { campaign, auto, map } = get()
    if (!campaign?.phases[phase]) return
    set({ phase, progress, pin: null, panel: null })
    if (auto) map?.flyTo(campaign.phases[phase].camera, 950)
  },
  step: (by) => {
    const { data, index, campaign, phase, go, choose } = get()
    const { current, epoch, seekYear } = get()
    if (!campaign && current) {
      const count = data.dynasties[index].epochs!.length
      seekYear((epoch + by + count) % count)
      return
    }
    const n = campaign?.phases.length ?? data.dynasties.length
    const to = ((campaign ? phase : index) + by + n) % n
    if (campaign) go(to)
    else choose(to)
  },
  play: () => {
    const { campaign, phase, playing, progress, go, choose, index, data } = get()
    if (!playing && progress >= 0.999) {
      if (!campaign && get().current) {
        get().seekYear(0, true)
        return
      }
      if (campaign) go((phase + 1) % campaign.phases.length)
      else {
        choose((index + 1) % data.dynasties.length, true)
        return
      }
    }
    set({ playing: !playing, panel: null })
  },
  reset: () => {
    if (get().modern) {
      fitModern()
      return
    }
    const { map, campaign, phase, index, data, auto } = get()
    const view = campaign
      ? auto
        ? campaign.phases[phase].camera
        : campaign.overviewCamera
      : data.dynasties[index]?.defaultCamera
    set({ pin: null, selected: '' })
    if (!campaign && view && get().compare >= 0) {
      const other = data.dynasties[get().compare].defaultCamera
      if (view.bounds && other.bounds) {
        const [a, b] = view.bounds,
          [c, d] = other.bounds
        map?.flyTo({
          ...view,
          bounds: [
            [Math.min(a[0], c[0]), Math.min(a[1], c[1])],
            [Math.max(b[0], d[0]), Math.max(b[1], d[1])],
          ],
        })
        return
      }
    }
    if (view) map?.flyTo(view)
  },
  focus: (pin, z = 6) => {
    const { map } = get()
    set({
      pin,
      panel: null,
      playing: false,
      ...((!get().campaign || pin.battleSite) && innerWidth <= 760 ? { drawer: false } : {}),
    })
    map?.flyTo({ center: pin.coord, zoom: z })
  },
}))
export const atlas = useAtlasStore.getState
export function startClock() {
  let last = performance.now(),
    frame = 0
  function tick(now: number) {
    const s = atlas(),
      dt = Math.min(100, now - last)
    last = now
    if (s.playing && !s.busy && !document.hidden) {
      const progress = Math.min(
        s.campaign ? limitForSpeech() : 1,
        s.progress +
          (dt * s.speed) / (s.campaign?.phases[s.phase].durationMs ?? (s.current ? 4200 : 4600)),
      )
      if (progress < 1) s.set({ progress })
      else if (s.campaign && s.phase + 1 < s.campaign.phases.length) s.go(s.phase + 1)
      else if (!s.campaign && s.current) {
        const epochs = s.data.dynasties[s.index].epochs!
        if (s.epoch + 1 < epochs.length) s.seekYear(s.epoch + 1, true)
        else if (s.present) s.seekYear(0, true)
        else s.set({ playing: false, progress: 1 })
      } else if (!s.campaign && s.index + 1 < s.data.dynasties.length) s.choose(s.index + 1, true)
      else if (s.campaign && finishSeries(s)) {
        /* Handled by the series controller. */
      } else if (s.present) s.campaign ? s.go(0) : s.choose(0, true)
      else s.set({ playing: false, progress: 1 })
    }
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
  return () => cancelAnimationFrame(frame)
}
