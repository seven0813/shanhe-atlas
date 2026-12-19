import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronsLeftRight, Columns2, Layers, X } from 'lucide-react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { yearLabel } from '../types/dynasty'
import { useHistoryLayers } from './model'
import './comparison.css'

// The two sheets share one camera. Dragging updates their clips without redrawing geometry.
export function Comparison() {
  const other = useAtlas((s) => s.second)
  return other ? <CompareBar /> : null
}

function CompareBar() {
  const frame = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState(50)
  const { swipe, toggle } = useHistoryLayers()
  const left = useAtlas((s) => s.data.dynasties[s.index])
  const right = useAtlas((s) => s.data.dynasties[s.compare])
  const first = useAtlas((s) => s.current)
  const other = useAtlas((s) => s.second)!
  const drawer = useAtlas((s) => s.drawer)
  const plain = useAtlas((s) => s.present)
  const current = other.current
  const selected = (current?.polities ?? right.polities).find((p) => p.id === other.selected)
  const opening = () => atlas().set({ panel: 'compare', playing: false })
  const move = (value: number) => setPosition(Math.min(97, Math.max(3, value)))
  const label = (s: string) => s.replace(/（.*?）/g, '')
  const nameA = label(left.shortName || left.name)
  const nameB = label(right.shortName || right.name)
  const yearA = yearLabel(first?.year ?? left.snapshotYear)
  const yearB = yearLabel(current?.year ?? right.snapshotYear)
  useLayoutEffect(() => {
    if (!swipe) return
    const el = frame.current!
    const root = el.closest('main')!
    const update = () => {
      root.style.setProperty('--split-x', Math.round((el.clientWidth * position) / 100) + 'px')
    }
    root.classList.add('comparing')
    update()
    // Reflow labels after the drag settles, never on every pointer event.
    const settle = window.setTimeout(() => atlas().map?.render(), 140)
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      window.clearTimeout(settle)
      observer.disconnect()
      root.style.removeProperty('--split-x')
      root.classList.remove('comparing')
    }
  }, [swipe, position])
  return (
    <div
      ref={frame}
      className={
        'comparison' + (drawer && !plain ? ' has-drawer' : '') + (plain ? ' presenting' : '')
      }
    >
      {swipe && (
        <div className="swipe-line">
          <div
            role="slider"
            tabIndex={0}
            aria-label="左右疆域分界线"
            aria-valuenow={Math.round(position)}
            aria-valuemin={3}
            aria-valuemax={97}
            aria-valuetext={nameA + '占左侧 ' + Math.round(position) + '%'}
            className="swipe-handle"
            title="拖动对比两期疆域，双击居中"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              atlas().set({ playing: false })
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                move((e.clientX / frame.current!.clientWidth) * 100)
            }}
            onDoubleClick={() => move(50)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10 : 2
              const values: Record<string, number> = {
                ArrowLeft: position - step,
                ArrowRight: position + step,
                Home: 3,
                End: 97,
                Enter: 50,
              }
              if (!(e.key in values)) return
              e.stopPropagation()
              e.preventDefault()
              move(values[e.key])
            }}
          >
            <span>
              <ChevronsLeftRight size={21} />
            </span>
          </div>
        </div>
      )}
      <div className="compare-toolbar panel">
        <button className="side-name" onClick={opening} title={'左图 · ' + left.name + ' ' + yearA}>
          <b>{nameA}</b>
          <span>{yearA}</span>
        </button>
        <button
          className="change-mode"
          aria-label={swipe ? '切换为虚线叠加' : '切换为左右卷帘'}
          title={swipe ? '切换为虚线叠加' : '切换为左右卷帘'}
          onClick={() => toggle('swipe')}
        >
          {swipe ? <Columns2 size={16} /> : <Layers size={16} />}
          <span>{swipe ? '卷帘' : '虚线'}</span>
        </button>
        <label className="side-name ref-year" title={'切换对比年份 · ' + right.name}>
          <b>{nameB}</b>
          <span>{yearB} ▾</span>
          <select
            aria-label="选择对比年份"
            value={current ? right.epochs?.findIndex((e) => e.year === current.year) : -1}
            onChange={(e) => atlas().contrast(atlas().compare, Number(e.target.value))}
          >
            <option value={-1}>
              {nameB} · {yearLabel(right.snapshotYear)} 代表年
            </option>
            {right.epochs?.map((e, i) => (
              <option key={e.year} value={i}>
                {yearLabel(e.year)} · {e.title}
              </option>
            ))}
          </select>
        </label>
        <button
          className="compare-end"
          title="结束对比"
          aria-label="结束对比"
          onClick={() => atlas().contrast(-1)}
        >
          <X size={17} />
        </button>
      </div>
      {swipe && selected && (
        <button
          className="reference-info panel"
          onClick={() => atlas().set({ second: { ...other, selected: '' } })}
        >
          {nameB} · {selected.name} · {selected.capital.ancientName} <X size={13} />
        </button>
      )}
    </div>
  )
}
