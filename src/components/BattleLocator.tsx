import { ChevronUp, Map as MapIcon, Scan } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import type { AtlasMap, Coord } from '../types/map'
import { loadJSON } from '../utils/dataLoader'
import { merc } from '../utils/geoMath'
import './battle-locator.css'

type Outline = {
  box: [number, number, number, number]
  land: string
  china: string
  provinces: string
  dashes: string
}

let refresh: ((map: AtlasMap) => void) | undefined

// Called by the map's camera render loop in both MapLibre and Canvas modes.
export function updateBattleLocator(map: AtlasMap) {
  refresh?.(map)
}

function LocatorMap({ outline }: { outline: Outline }) {
  const drawerOpen = useAtlas((s) => s.drawer)
  const frame = useRef<SVGRectElement>(null)
  const target = useRef<SVGCircleElement>(null)
  const [west, north, width, height] = outline.box
  useLayoutEffect(() => {
    const resize = new ResizeObserver(() => atlas().map?.render())
    for (const el of document.querySelectorAll('.timeline, .mini-guide, .battle-drawer, header'))
      resize.observe(el)
    return () => resize.disconnect()
  }, [drawerOpen])

  useLayoutEffect(() => {
    const locate = (coord: Coord): Coord => {
      const [x, y] = merc(coord)
      return [(x - west) * 360, (y - north) * 360]
    }
    refresh = (map) => {
      if (!frame.current || !target.current) return
      // Use visible map edges, excluding opaque controls and the side/bottom sheet.
      const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
      const drawer = document.querySelector('.battle-drawer')?.getBoundingClientRect()
      const right = drawer && innerWidth > 760 ? drawer.left : innerWidth
      const bottom = Math.min(
        document.querySelector('.timeline')?.getBoundingClientRect().top ?? innerHeight,
        document.querySelector('.mini-guide')?.getBoundingClientRect().top || innerHeight,
        drawer && innerWidth <= 760 ? drawer.top : innerHeight,
      )
      const [x, y] = locate(map.unproject(0, top))
      const [x2, y2] = locate(map.unproject(right, bottom))
      const w = Math.max(0, x2 - x),
        h = Math.max(0, y2 - y)
      frame.current.setAttribute('x', String(x))
      frame.current.setAttribute('y', String(y))
      frame.current.setAttribute('width', String(w))
      frame.current.setAttribute('height', String(h))
      target.current.setAttribute('cx', String(x + w / 2))
      target.current.setAttribute('cy', String(y + h / 2))
      target.current.setAttribute('r', Math.min(w, h) < 3 ? '1.35' : '0.85')
    }
    const map = atlas().map
    if (map) refresh(map)
    return () => {
      refresh = undefined
    }
  }, [west, north])
  return (
    <svg
      className="locator-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="中国与周边地区示意，方框标出当前主图视野"
    >
      <path className="locator-land" d={outline.land} />
      <path className="locator-country" d={outline.china} fillRule="evenodd" />
      <path className="locator-provinces" d={outline.provinces} />
      <path className="locator-dashes" d={outline.dashes} />
      <rect className="locator-frame" ref={frame} />
      <circle className="locator-center" ref={target} />
    </svg>
  )
}

export function BattleLocator() {
  const [toggled, setToggled] = useState<boolean>()
  const [compact, setCompact] = useState(() => innerWidth < 960 || innerHeight < 600)
  const [outline, setOutline] = useState<Outline>()
  const [failed, setFailed] = useState(false)
  const open = toggled ?? !compact
  useEffect(() => {
    const resize = () => setCompact(innerWidth < 960 || innerHeight < 600)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  useEffect(() => {
    if (!open || outline) return
    let cancelled = false
    setFailed(false)
    loadJSON<Outline>('/data/battle-terrain/locator.json')
      .then((data) => {
        if (!cancelled) setOutline(data)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [open, outline])
  useLayoutEffect(() => {
    atlas().map?.render()
  }, [open, outline, failed])
  const action = open ? '收起方位图' : '展开方位图'
  return (
    <aside className={'battle-locator panel' + (open ? ' expanded' : '')} aria-label="战场方位">
      <button
        aria-label={action}
        aria-expanded={open}
        title={action}
        onClick={() => setToggled(!open)}
      >
        {open ? <Scan size={13} /> : <MapIcon size={15} />}
        {open ? '当前视野' : '方位图'}
        {open && <ChevronUp size={14} />}
      </button>
      {open &&
        (outline ? (
          <LocatorMap outline={outline} />
        ) : (
          <span>{failed ? '方位图暂不可用' : '读取地图…'}</span>
        ))}
    </aside>
  )
}
