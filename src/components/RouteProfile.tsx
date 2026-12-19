import { ChevronDown, ChevronUp, Mountain } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import type { CampaignPhase, CampaignScript } from '../types/campaign'
import type { Coord } from '../types/map'
import { loadJSON } from '../utils/dataLoader'
import { clamp, dist, lerp, merc, smooth } from '../utils/geoMath'
import './route-profile.css'

type Movement = CampaignPhase['movements'][number]
type Profile = { path: Coord[]; smooth: boolean; x: number[]; h: number[] }
type Dataset = { zoom: number; routes: Record<string, Profile> }
type Props = { c: CampaignScript; p: CampaignPhase }
let expandedPreference: boolean | undefined

// Keep concurrent routes separate. Only change formations automatically when
// one scripted leg actually continues into another (e.g. the four Chishui crossings).
function mainRoute(c: CampaignScript, p: CampaignPhase, progress: number) {
  const moves = p.movements
  if (c.id === 'long_march_1934' && (p.index === 4 || p.index === 6)) {
    const legs = p.index === 4 ? moves : moves.slice(0, 2)
    return legs.filter((m) => progress >= (m.startRatio ?? 0)).at(-1) ?? legs[0]
  }
  if (c.id === 'expedition_1943') {
    if (p.index === 2) return moves.find((m) => m.id === 'm-2-3') ?? moves[0]
    if (p.index === 4) return moves.find((m) => m.id === 'm-4-2') ?? moves[0]
  }
  return moves[0]
}

function sample(row: Profile, ratio: number) {
  const f = clamp(ratio) * (row.h.length - 1)
  const i = Math.min(row.h.length - 2, Math.floor(f))
  return {
    meters: lerp(row.x[i], row.x[i + 1], f - i),
    elevation: lerp(row.h[i], row.h[i + 1], f - i),
  }
}

// The chart uses ground distance. The animation advances by projected path length.
function fractionAtDistance(row: Profile, meters: number) {
  const i = row.x.findIndex((x) => x >= meters)
  if (i <= 0) return i === 0 ? 0 : 1
  return (i - 1 + (meters - row.x[i - 1]) / (row.x[i] - row.x[i - 1])) / (row.x.length - 1)
}

const left = 33,
  width = 262,
  top = 7,
  bottom = 56
function buildChart(row: Profile, c: CampaignScript) {
  const lo = Math.floor(Math.min(...row.h) / 100) * 100
  const hi = Math.ceil(Math.max(...row.h) / 100) * 100
  const length = row.x.at(-1)!
  const x = (meters: number) => left + (meters / length) * width
  const y = (elevation: number) => bottom - ((elevation - lo) / (hi - lo || 1)) * (bottom - top)
  const d = row.h
    .map((v, i) => (i ? 'L' : 'M') + x(row.x[i]).toFixed(2) + ' ' + y(v).toFixed(2))
    .join('')
  const start = row.path.map(merc)
  const curve = row.smooth ? smooth(start) : start
  const arc = [0]
  curve.slice(1).forEach((v, i) => arc.push(arc[i] + dist(curve[i], v)))
  // Label only places the script actually passes. Select one interior label to keep it legible.
  const marks = row.path.map(([lon, lat], i) => {
    const name = c.keyLocations.find((k) => k.coord[0] === lon && k.coord[1] === lat)?.name
    const step = (curve.length - 1) / (start.length - 1)
    const ratio = arc[i * step] / arc.at(-1)!
    return { name, fraction: sample(row, ratio).meters / length }
  })
  const mid = marks
    .filter((m) => m.name && m.fraction > 0.23 && m.fraction < 0.77)
    .sort((a, b) => Math.abs(a.fraction - 0.5) - Math.abs(b.fraction - 0.5))[0]
  return {
    lo,
    hi,
    x,
    y,
    d,
    length,
    mid,
    from: marks[0].name ?? '起点',
    to: marks.at(-1)?.name ?? '终点',
  }
}

function Chart({
  row,
  c,
  m,
  select,
}: {
  row: Profile
  c: CampaignScript
  m: Movement
  select: (id: string) => void
}) {
  const chart = useMemo(() => buildChart(row, c), [row, c])
  const { lo, hi, d, x, y, length, from, to, mid } = chart
  const uid = 'elevation' + useId().replace(/[^a-z0-9]/gi, '')
  const dot = useRef<SVGCircleElement>(null)
  const tick = useRef<SVGLineElement>(null)
  const clip = useRef<SVGRectElement>(null)
  const altitude = useRef<HTMLSpanElement>(null)
  const scrub = useRef<HTMLInputElement>(null)
  const traveled = useRef<HTMLSpanElement>(null)
  const { startRatio = 0, endRatio = 1 } = m

  useLayoutEffect(() => {
    function update() {
      const t = clamp((atlas().progress - startRatio) / (endRatio - startRatio))
      const { meters, elevation } = sample(row, t)
      const cx = String(x(meters))
      const height = '约 ' + Math.round(elevation / 10) * 10 + ' 米'
      dot.current?.setAttribute('cx', cx)
      dot.current?.setAttribute('cy', String(y(elevation)))
      tick.current?.setAttribute('x1', cx)
      tick.current?.setAttribute('x2', cx)
      clip.current?.setAttribute('width', String(x(meters) - left))
      if (altitude.current && altitude.current.textContent !== height)
        altitude.current.textContent = height
      const km = Math.round(meters / 1000) + ' / ' + Math.round(length / 1000) + ' 公里'
      if (traveled.current && traveled.current.textContent !== km) traveled.current.textContent = km
      if (scrub.current) {
        scrub.current.value = String(Math.round(meters))
        scrub.current.setAttribute('aria-valuetext', km + '，海拔' + height)
      }
    }
    update()
    return useAtlas.subscribe((s, prev) => {
      if (s.progress !== prev.progress) update()
    })
  }, [row, startRatio, endRatio, x, y, length])
  return (
    <>
      <div className="profile-values">
        <span ref={traveled} />
        <span ref={altitude} />
      </div>
      <div className="profile-graph">
        <svg
          viewBox="0 0 300 75"
          role="img"
          aria-label={`${m.unitLabel}行军路线，${from}至${to}的现代地面高程剖面，单位米`}
        >
          <defs>
            <linearGradient id={uid + 'fill'} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".45" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".06" />
            </linearGradient>
            <clipPath id={uid}>
              <rect ref={clip} x={left} height={bottom} />
            </clipPath>
          </defs>
          <path
            className="profile-grid"
            d={`M${left} ${top}h${width} M${left} ${(top + bottom) / 2}h${width} M${left} ${bottom}h${width}`}
          />
          <path d={d + `L${left + width} ${bottom} H${left}Z`} fill={`url(#${uid}fill)`} />
          <path className="profile-line" d={d} />
          <path className="profile-line traveled" clipPath={`url(#${uid})`} d={d} />
          <text x={left - 6} y={top + 4} textAnchor="end">
            {hi}
          </text>
          <text x={left - 6} y={bottom} textAnchor="end">
            {lo}
          </text>
          <text x={left} y="72">
            {from}
          </text>
          {mid && (
            <>
              <path
                className="profile-landmark"
                d={`M${left + mid.fraction * width} ${top}V${bottom + 3}`}
              />
              <text x={left + mid.fraction * width} y="72" textAnchor="middle">
                {mid.name}
              </text>
            </>
          )}
          <text x={left + width} y="72" textAnchor="end">
            {to}
          </text>
          <line className="profile-tick" ref={tick} y1={top} y2={bottom} />
          <circle className="profile-dot" ref={dot} r="4.3" />
        </svg>
        <input
          type="range"
          min="0"
          max={length}
          ref={scrub}
          defaultValue="0"
          step="1"
          aria-label="沿海拔剖面定位行军进度"
          title="拖动剖面，暂停查看对应位置"
          onPointerDown={() => atlas().set({ playing: false })}
          onChange={(e) => {
            select(m.id)
            const s = atlas(),
              t = fractionAtDistance(row, Number(e.currentTarget.value))
            s.set({ playing: false, progress: lerp(startRatio, endRatio, t), pin: null })
            if (s.pin) s.reset()
          }}
        />
      </div>
    </>
  )
}

function RoutePanel({ c, p }: Props) {
  const [expanded, setExpanded] = useState(() => expandedPreference ?? innerWidth > 760)
  const [dataset, setDataset] = useState<Dataset>()
  const [failed, setFailed] = useState(false)
  const [choice, select] = useState('')
  const follow = useAtlas((s) => mainRoute(c, p, s.progress))
  const movement = p.movements.find((m) => m.id === choice) ?? follow
  useEffect(() => {
    let active = true
    loadJSON<Dataset>('/data/battle-terrain/' + c.id + '.json')
      .then((data) => {
        if (active) setDataset(data)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [c.id])
  if (!movement) return null
  const row = dataset?.routes[p.id + '/' + movement.id]
  const valid =
    row &&
    row.smooth === (movement.smooth !== false) &&
    JSON.stringify(row.path) === JSON.stringify(movement.path)
  return (
    <section className={'route-profile' + (expanded ? '' : ' folded')} aria-label="行军海拔剖面">
      <div className="profile-heading">
        <button
          className="profile-toggle"
          onClick={(event) => {
            if (!expanded) {
              const card = event.currentTarget.closest('.route-profile')
              requestAnimationFrame(() => card?.scrollIntoView({ block: 'nearest' }))
            }
            expandedPreference = !expanded
            setExpanded(!expanded)
          }}
          aria-expanded={expanded}
          title={expanded ? '收起海拔剖面' : '展开海拔剖面'}
        >
          <Mountain size={16} />
          <b>海拔剖面</b>
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
        <label>
          <select
            value={choice}
            onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => select(e.target.value)}
            aria-label="选择剖面路线"
          >
            <option value="">跟随 · {follow.unitLabel}</option>
            {p.movements.map((m) => (
              <option value={m.id} key={m.id}>
                {m.unitLabel}
              </option>
            ))}
          </select>
          <ChevronDown size={13} />
        </label>
      </div>
      {valid ? (
        <>
          <Chart c={c} row={row} m={movement} select={select} />
          <div className="profile-note">现代地形约 1 公里网格 · 沿示意路线估算</div>
        </>
      ) : (
        <div className="profile-note">
          {failed || dataset ? '本段高程数据暂不可用' : '正在读取地形…'}
        </div>
      )}
    </section>
  )
}

export function RouteProfile({ c, p }: Props) {
  if (c.id !== 'long_march_1934' && c.id !== 'expedition_1943') return null
  return <RoutePanel key={c.id + '/' + p.id} c={c} p={p} />
}
