import { useAtlasStore as useAtlas } from '../store/useAtlasStore'
import type { CampaignScript } from '../types/campaign'
import { controlAt } from '../utils/control'
import './situation.css'

function latest<T>(rows: T[] | undefined, match: (row: T) => boolean) {
  for (let i = (rows?.length ?? 0) - 1; rows && i >= 0; i--) if (match(rows[i])) return rows[i]
}

function people(n: number) {
  return (n % 1000 === 0 && n >= 10000 ? n / 10000 + ' 万' : n.toLocaleString('zh-CN')) + '人'
}

export default function Situation({ c, phase }: { c: CampaignScript; phase: number }) {
  const p = c.phases[phase]
  // Subscribe to the applicable records, not the animation clock.
  const snapshot = useAtlas((s) => latest(p.situation, (a) => a.at <= s.progress))
  const event = useAtlas((s) => latest(p.controlChanges, (a) => a.triggerAtRatio <= s.progress))
  if (!snapshot) return null
  const { strength, scope, date, caption } = snapshot
  const counts: Record<string, number> = {}
  if (!strength) {
    for (const id of controlAt(c, phase, event?.triggerAtRatio ?? 0).values())
      counts[id] = (counts[id] || 0) + 1
  }
  const teams = Object.entries(c.factions).map(([key, f]) => ({
    key,
    color: f.color,
    name: f.shortName,
    value: (strength ?? counts)[key] ?? 0,
  }))
  if (counts.neutral)
    teams.push({ key: 'neutral', color: '#8a8981', name: '中立', value: counts.neutral })
  const total = teams.reduce((n, f) => n + f.value, 0)
  const heading = strength ? scope : '图中据点归属'
  return (
    <section className="situation" aria-label="阶段态势">
      <div className="situation-head">
        <b>{heading}</b>
        <time>{date}</time>
      </div>
      <div className="situation-counts">
        {teams.map((f) => (
          <span key={f.key}>
            <i style={{ background: f.color }} />
            {f.name} <strong>{strength ? people(f.value) : f.value + '处'}</strong>
          </span>
        ))}
      </div>
      {total > 0 && (
        <div className="balance" aria-hidden>
          {teams.map((f) => (
            <i key={f.key} style={{ background: f.color, width: (100 * f.value) / total + '%' }} />
          ))}
        </div>
      )}
      <div className="situation-note">{caption}</div>
    </section>
  )
}
