import { useBattlePlayback } from './hooks/useBattlePlayback'
import ModernPanel from './modern/ModernPanel'
import { showModern } from './modern/model'
import { focusNamedPlace } from './utils/places'
import { activeLine } from './utils/commentary'
import { yearLabel } from './types/dynasty'
import { createRoot } from 'react-dom/client'
import { useEffect } from 'react'
import { Minimize2 } from 'lucide-react'
import 'maplibre-gl/dist/maplibre-gl.css'
import './style.css'
import { atlas, startClock, useAtlasStore as useAtlas } from './store/useAtlasStore'
import { fetchCatalog } from './utils/dataLoader'
import MapStage from './components/MapStage'
import BriefingDrawer from './components/BriefingDrawer'
import { TopHud, Panels, present } from './components/TopHud'
import TimelineBar from './components/TimelineBar'
import { BattleLocator } from './components/BattleLocator'
import { Comparison } from './historical/Comparison'
import MapTools from './components/MapTools'

function App() {
  useBattlePlayback()
  const night = useAtlas((s) => s.night)
  useEffect(() => {
    document.documentElement.dataset.theme = night ? 'night' : 'day'
    localStorage.setItem('atlas-theme', night ? 'night' : 'day')
  }, [night])
  const modern = useAtlas((s) => s.modern)
  const pin = useAtlas((s) => s.pin)
  const data = useAtlas((s) => s.data),
    error = useAtlas((s) => s.error),
    plain = useAtlas((s) => s.present),
    index = useAtlas((s) => s.index),
    c = useAtlas((s) => s.campaign),
    current = useAtlas((s) => s.current),
    phase = useAtlas((s) => s.phase),
    line = useAtlas((s) => (s.present ? activeLine(s) : 0))
  useEffect(() => {
    const d = data.dynasties[index]
    if (!d || modern) return
    const q = new URLSearchParams(location.search)
    if (c) {
      q.delete('place')
      q.set('battle', c.id)
      history.replaceState(null, '', '?' + q)
      return
    }
    if (!atlas().geo || (!pin?.kind && !q.has('place') && !q.has('battle'))) return
    q.delete('battle')
    if (pin?.kind) q.set('place', pin.name)
    else q.delete('place')
    q.set('era', d.id)
    if (current) {
      q.set('year', String(current.year))
      q.delete('mode')
    } else {
      q.delete('year')
      q.set('mode', 'overview')
    }
    history.replaceState(null, '', '?' + q)
  }, [pin, modern, index, data, current, c])
  useEffect(() => {
    fetchCatalog()
      .then(async (data) => {
        const q = new URLSearchParams(location.search)
        const overview =
          q.get('mode') === 'overview' ||
          (!q.has('era') && !q.has('year') && !q.has('place') && !q.has('play'))
        const battle = data.campaigns.find((c) => c.id === q.get('battle'))
        const start =
          q.get('era') || battle?.dynastyId || (overview ? data.dynasties[0].id : 'northern-song')
        const i = data.dynasties.findIndex((d) => d.id === start)
        const index = Math.max(0, i)
        atlas().set({ data, index })
        const d = data.dynasties[index]
        const pos = d.epochs?.findIndex((t) => t.year === Number(q.get('year'))) ?? -1
        const run =
          q.get('mode') !== 'modern' &&
          !q.has('battle') &&
          !q.has('place') &&
          !q.has('dev') &&
          !overview &&
          (q.get('play') === '1' ||
            (!q.has('play') && pos < 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches))
        if (q.get('mode') === 'modern' || battle) {
          atlas().set({ evolution: !overview, epoch: Math.max(0, pos) })
          if (q.get('mode') === 'modern')
            await showModern(q.get('area') ?? undefined, q.get('view') ?? undefined)
          else if (battle) await atlas().enter(battle.id)
        } else {
          await atlas().choose(index, run, Math.max(0, pos), !overview)
          if (q.has('place')) focusNamedPlace(q.get('place')!)
        }
      })
      .catch((e) => atlas().set({ error: String(e) }))
    return startClock()
  }, [])
  return (
    <main className={modern ? 'modern' : !c ? 'evolving' : 'battling'}>
      <MapStage />
      {!modern && !c && <Comparison />}
      {data.dynasties.length > 0 && !plain && (
        <>
          <TopHud />
          <MapTools />
          {c && <BattleLocator />}
          {modern ? (
            <ModernPanel />
          ) : (
            <>
              <BriefingDrawer />
              <TimelineBar />
            </>
          )}
        </>
      )}
      <Panels />
      {plain && (
        <>
          <div className="caption" aria-live="polite">
            {c
              ? c.title + ' · ' + c.phases[phase].title
              : current
                ? data.dynasties[index].shortName +
                  ' · ' +
                  yearLabel(current.year) +
                  ' · ' +
                  current.title
                : data.dynasties[index].name}
            <small>
              {c
                ? c.phases[phase].commentary[line].text
                : (current?.description ?? data.dynasties[index].snapshotLabel)}
            </small>
          </div>
          <button title="退出演播" className="exit" onClick={present}>
            <Minimize2 />
          </button>
        </>
      )}
      {error && (
        <button className="error panel" onClick={() => location.reload()}>
          加载失败，点击重试 · {error}
        </button>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
