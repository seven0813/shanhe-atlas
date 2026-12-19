import { ChevronUp, RotateCcw, MapPin, Volume2 } from 'lucide-react'
import { Fragment } from 'react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import type { CampaignScript, CampaignPhase } from '../types/campaign'
import { usePlayback } from '../store/battlePlayback'
import { RouteProfile } from './RouteProfile'
import { activeLine, stillFrame } from '../utils/commentary'

function Sentence({ c, line }: { c: CampaignScript; line: CampaignPhase['commentary'][number] }) {
  let start = 0
  const parts = line.locations.map((id) => {
    const label = c.keyLocations.find((loc) => loc.id === id)?.name
    if (!label) return null
    const i = line.text.indexOf(label, start)
    if (i < 0) return null
    const before = line.text.slice(start, i)
    start = i + label.length
    return (
      <Fragment key={id}>
        {before}
        <strong>{label}</strong>
      </Fragment>
    )
  })
  return (
    <>
      {parts}
      {line.text.slice(start)}
    </>
  )
}

function CurrentEvents({ p }: { p: CampaignPhase }) {
  const shown = useAtlas(
    (s) => p.controlChanges?.filter((e) => e.triggerAtRatio <= s.progress).length ?? 0,
  )
  const notes = (p.controlChanges ?? [])
    .slice()
    .sort((a, b) => a.triggerAtRatio - b.triggerAtRatio)
    .slice(0, shown)
  return (
    <>
      {notes.map(
        (e) =>
          e.eventNote && (
            <small key={e.locationId + e.triggerAtRatio}>
              <MapPin size={14} />
              {e.eventNote}
            </small>
          ),
      )}
    </>
  )
}

export function BattleGuide({ c, p }: { c: CampaignScript; p: CampaignPhase }) {
  const i = useAtlas(activeLine)
  const voice = usePlayback((s) => s.speech === 'on')
  const playing = useAtlas((s) => s.playing)
  return (
    <section className="guide" aria-label="战局讲解">
      <div className="guide-actions">
        <span>点击任一句，暂停看图</span>
        <button
          onClick={() => {
            const s = atlas()
            s.go(s.phase, 0)
            s.set({ playing: true })
          }}
        >
          <RotateCcw size={13} />
          重播本段
        </button>
      </div>
      <RouteProfile c={c} p={p} />
      <div className="lines">
        {p.commentary.map((line, j) => (
          <button
            key={j}
            className={'story-line ' + (i === j ? 'now' : i > j ? 'read' : '')}
            aria-current={i === j ? 'step' : undefined}
            onClick={() => {
              const s = atlas()
              const reset = !!s.pin
              s.set({ playing: false, progress: stillFrame(p, j), pin: null })
              if (reset) s.reset()
            }}
          >
            <span aria-hidden>{voice && playing && i === j ? <Volume2 size={14} /> : j + 1}</span>
            <span>
              <Sentence c={c} line={line} />
            </span>
          </button>
        ))}
      </div>
      <span className="sr-only" aria-live="polite">
        {p.commentary[i].text}
      </span>
      <CurrentEvents p={p} />
    </section>
  )
}

export function MiniGuide({ c, open }: { c: CampaignScript; open: () => void }) {
  const phase = useAtlas((s) => s.phase)
  const i = useAtlas(activeLine)
  const p = c.phases[phase]
  return (
    <button className="panel mini-guide" onClick={open} title="展开战局讲解">
      <b>
        {c.title} · {p.title}
        <ChevronUp size={15} />
      </b>
      <span aria-live="polite">
        <Sentence c={c} line={p.commentary[i]} />
      </span>
    </button>
  )
}
