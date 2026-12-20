import { useState } from 'react'
import { Crosshair, Minus, Plus, Undo2, Copy, Trash, Star, Swords } from 'lucide-react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { useHistoryLayers } from '../historical/model'
import { regionsFor } from '../historical/regions'

function RegionKey() {
  const enabled = useHistoryLayers((s) => s.regions)
  const swipe = useHistoryLayers((s) => s.swipe)
  const active = useAtlas((s) => {
    const d = s.data.dynasties[s.index],
      other = s.second && s.data.dynasties[s.compare]
    return !!(
      (d && regionsFor(d.id, s.current?.year ?? d.snapshotYear)) ||
      (swipe && other && regionsFor(other.id, s.second?.current?.year ?? other.snapshotYear))
    )
  })
  return enabled && active ? (
    <span className="region-key">
      <i />
      政区示意
    </span>
  ) : null
}
function Compass() {
  return (
    <svg viewBox="-44 -51 88 95" className="compass" fill="none" stroke="currentColor">
      <text
        x="0"
        y="-36"
        fill="currentColor"
        stroke="none"
        fontSize="13"
        textAnchor="middle"
        fontFamily="Georgia"
      >
        N
      </text>
      <circle r="29" strokeWidth=".8" />
      <circle r="24" strokeWidth=".5" />
      {Array.from({ length: 36 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + i * 10 + ')'}
          d={'M0 -29V' + (i % 3 === 0 ? -24 : -27)}
          strokeWidth=".7"
        />
      ))}
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <g key={a} transform={'rotate(' + a + ') scale(' + (a % 90 === 0 ? 1 : 0.54) + ')'}>
          <path d="M0 0L-5 -5 0 -34 5 -5Z" fill="#1a2425" strokeWidth=".9" />
          <path d="M0 0L-5 -5 0 -34Z" fill="currentColor" stroke="none" />
        </g>
      ))}
      <circle r="3" fill="#202527" />
    </svg>
  )
}
function Picker() {
  const points = useAtlas((s) => s.points),
    [message, setMessage] = useState('复制路径')
  const str = JSON.stringify({ path: points })
  async function copy() {
    try {
      await navigator.clipboard.writeText(str)
      setMessage('已复制')
    } catch {
      setMessage('请手动复制')
    }
    setTimeout(() => setMessage('复制路径'), 1600)
  }
  return (
    <div className="picker panel">
      <b>路径拾取 · {points.length} 点</b>
      <textarea readOnly value={str} onFocus={(e) => e.target.select()} />
      <div>
        <button onClick={() => atlas().set({ points: points.slice(0, -1) })}>
          <Undo2 />
          撤销
        </button>
        <button onClick={() => atlas().set({ points: [] })}>
          <Trash />
          清空
        </button>
        <button onClick={copy}>
          <Copy />
          {message}
        </button>
      </div>
    </div>
  )
}
export default function MapTools() {
  const today = useAtlas((s) => s.modern)
  const phase = useAtlas((s) => s.phase)
  const c = useAtlas((s) => s.campaign),
    dev = useAtlas((s) => s.dev),
    l = useAtlas((s) => s.layers)
  return (
    <>
      <div className="north">
        <Compass />
      </div>
      <div className="map-actions panel">
        <button title="放大" onClick={() => atlas().map?.changeZoom(1)}>
          <Plus />
        </button>
        <button title="缩小" onClick={() => atlas().map?.changeZoom(-1)}>
          <Minus />
        </button>
        <button title="复位视角" onClick={() => atlas().reset()}>
          <Crosshair />
        </button>
      </div>
      {!today && l.legend && (
        <div className="map-key">
          {c ? (
            Object.values(c.factions).map((f) => (
              <span key={f.shortName}>
                <i style={{ background: f.color }} />
                {f.shortName}
              </span>
            ))
          ) : (
            <>
              <RegionKey />
              {l.capitals && (
                <span>
                  <Star size={12} fill="currentColor" />
                  都城 / 重镇
                </span>
              )}
              {l.names && (
                <span>
                  <i />
                  城邑
                </span>
              )}
              {l.names && (
                <span className="pass-key">
                  <i />
                  关隘
                </span>
              )}
              {l.battles && (
                <span>
                  <Swords size={14} />
                  战役
                </span>
              )}
            </>
          )}
          {c && phase > 0 && l.trail && c.persistTrail !== false && (
            <span className="trail-key">
              <i />
              前期战迹
            </span>
          )}
          {c && l.zones && !!c.phases[phase].zones?.length && (
            <>
              <span className="zone-key">
                <i />
                战区示意
              </span>
              {c.phases[phase].zones?.some((z) => z.hatch) && (
                <span className="hatch-key">
                  <i />
                  根据地
                </span>
              )}
            </>
          )}
          {l.rail && (
            <span>
              <b />
              铁路
            </span>
          )}
        </div>
      )}
      <div className="scale-wrap">
        <div id="scale" />
        <div id="coord"></div>
      </div>
      {dev && !today && <Picker />}
    </>
  )
}
