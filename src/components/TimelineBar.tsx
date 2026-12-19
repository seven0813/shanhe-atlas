import { useEffect, useRef } from 'react'
import { Pause, Play, SkipBack, SkipForward, RotateCcw } from 'lucide-react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { BroadcastControls } from './BroadcastControls'
import { clamp } from '../utils/geoMath'
import { yearLabel } from '../types/dynasty'

export default function TimelineBar() {
  const c = useAtlas((s) => s.campaign),
    index = useAtlas((s) => s.index),
    phase = useAtlas((s) => s.phase),
    epoch = useAtlas((s) => s.epoch)
  const speed = useAtlas((s) => s.speed),
    playing = useAtlas((s) => s.playing),
    ended = useAtlas((s) => s.progress === 1 && !s.playing)
  const data = useAtlas((s) => s.data),
    current = useAtlas((s) => s.current),
    evolution = useAtlas((s) => s.evolution)
  const track = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLDivElement>(null),
    progress = useRef<HTMLDivElement>(null)
  const d = data.dynasties[index],
    inEra = !!current && !c
  const list = c
    ? c.phases.map((p) => ({ label: p.title, hint: p.dateLabel }))
    : inEra
      ? d.epochs!.map((e) => ({ label: e.title, hint: yearLabel(e.year) }))
      : data.dynasties.map((d) => ({ label: d.shortName || d.name, hint: d.snapshotLabel }))
  const active = c ? phase : inEra ? epoch : index,
    n = list.length,
    replay = ended && (inEra || (!!c && phase === n - 1))
  useEffect(() => {
    function setLine() {
      const s = atlas(),
        i = c ? s.phase : inEra ? s.epoch : s.index
      if (progress.current)
        progress.current.style.width =
          (c
            ? (100 * (i + s.progress)) / n
            : 100 * Math.min(1, (i + s.progress) / Math.max(1, n - 1))) + '%'
    }
    setLine()
    track.current
      ?.querySelector('.current')
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
    return useAtlas.subscribe(setLine)
  }, [active, n, c, inEra, index])
  useEffect(() => {
    const reveal = () => {
      strip.current
        ?.querySelector('.active')
        ?.scrollIntoView({ block: 'nearest', inline: 'center' })
      track.current
        ?.querySelector('.current')
        ?.scrollIntoView({ block: 'nearest', inline: 'center' })
    }
    reveal()
    window.addEventListener('resize', reveal)
    return () => window.removeEventListener('resize', reveal)
  }, [index, inEra, c])
  const seek = (x: number) => {
    if (!track.current) return
    const r = track.current.getBoundingClientRect(),
      t = clamp((x - r.x) / r.width)
    const s = atlas(),
      i = Math.min(n - 1, Math.floor(t * n))
    if (c) {
      const fraction = t * n - i
      if (s.phase === i) s.set({ progress: fraction, playing: false })
      else {
        s.set({ playing: false })
        s.go(i, fraction)
      }
    } else if (inEra) {
      if (i !== s.epoch || s.busy) s.seekYear(i)
      else s.set({ playing: false, progress: 0 })
    } else if (i !== s.index || s.busy) s.choose(i)
  }
  return (
    <footer className={'timeline panel ' + (!c ? 'dynasty-timeline' : '')}>
      {!c && (
        <div className="era-options">
          <div className="mode-select">
            <button className={evolution ? 'active' : ''} onClick={() => atlas().switchMode(true)}>
              本朝演变
            </button>
            <button
              className={!evolution ? 'active' : ''}
              onClick={() => atlas().switchMode(false)}
            >
              历代总览
            </button>
          </div>
          {evolution ? (
            <div className="era-strip" ref={strip}>
              {data.dynasties.map((d, i) => (
                <button
                  key={d.id}
                  className={i === index ? 'active' : ''}
                  title={d.name + ' · ' + d.periodLabel}
                  onClick={() => atlas().choose(i, true, 0)}
                >
                  {d.shortName || d.name}
                </button>
              ))}
            </div>
          ) : (
            <div className="overview-desc">
              {d.name}　·　{d.snapshotLabel}
            </div>
          )}
        </div>
      )}
      <div className="controls">
        <button title="上一个（←）" onClick={() => atlas().step(-1)}>
          <SkipBack />
        </button>
        <button
          className="play"
          title={playing ? '暂停（空格）' : replay ? '从头播放' : '播放（空格）'}
          onClick={() => atlas().play()}
        >
          {playing ? <Pause /> : replay ? <RotateCcw className="replay" /> : <Play />}
        </button>
        <button title="下一个（→）" onClick={() => atlas().step(1)}>
          <SkipForward />
        </button>
        <button
          title="切换播放倍速"
          className="rate"
          onClick={() => atlas().set({ speed: speed === 2 ? 0.5 : speed === 0.5 ? 1 : 2 })}
        >
          {speed}×
        </button>
      </div>
      <div className="scroller">
        <div
          className={'track ' + (c ? 'phases' : inEra ? 'years' : '')}
          ref={track}
          style={{ minWidth: n * (c ? 128 : inEra ? (n > 11 ? 76 : 105) : 48) }}
          onPointerDown={(e) => {
            if (e.pointerType === 'touch') return
            e.currentTarget.setPointerCapture(e.pointerId)
            seek(e.clientX)
          }}
          onPointerMove={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId) && e.pointerType !== 'touch')
              seek(e.clientX)
          }}
        >
          <div className="line" style={{ left: c ? 0 : 50 / n + '%', right: c ? 0 : 50 / n + '%' }}>
            <div ref={progress} />
          </div>
          {list.map((p, i) => (
            <button
              key={i}
              className={i === active ? 'current' : i < active ? 'past' : ''}
              title={p.hint + ' · ' + p.label}
              aria-current={i === active ? 'step' : undefined}
              onClick={() => {
                if (c) atlas().go(i, 0)
                else if (inEra) atlas().seekYear(i)
                else atlas().choose(i)
              }}
              onPointerDown={(e) => {
                if (c && (e.target as HTMLElement).tagName === 'SPAN') e.stopPropagation()
              }}
            >
              {inEra ? (
                <em>{p.hint}</em>
              ) : (
                i === active && !c && <em>{yearLabel(d.snapshotYear)}</em>
              )}
              <i />
              <span>
                {c ? String(i + 1).padStart(2, '0') + '  ' : ''}
                {c && n > 5
                  ? p.label.split('，')[0]
                  : inEra
                    ? (d.epochs![i].shortTitle ?? p.label)
                    : p.label}
              </span>
            </button>
          ))}
        </div>
      </div>
      {c && <BroadcastControls c={c} finished={replay} />}
    </footer>
  )
}
