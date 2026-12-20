import { updateBattleLocator } from './BattleLocator'
import { useHistoryLayers } from '../historical/model'
import { trackProvince } from '../modern/provinces'
import PlaceCard from './PlaceCard'
import { renderModern, hitArea } from '../modern/map'
import { useModern, modern, fitModern, clearSpot, mapCenter } from '../modern/model'
import { useEffect, useRef } from 'react'
import { atlas, useAtlasStore } from '../store/useAtlasStore'
import { createHost } from '../utils/mapHost'
import {
  renderAtlas,
  pickTerritory,
  hitTerritory,
  historicalRegion,
  type Overlays,
} from './TerritoryLayer'
import { YearTransition } from './YearChanges'
import { renderBattle } from './CampaignEngine'
import { overlay } from '../utils/dataLoader'
import { viewport, dot, trace, type Hit } from '../utils/canvas'
import type { AtlasMap, Coord } from '../types/map'
import { dist } from '../utils/geoMath'

export default function MapStage() {
  const host = useRef<HTMLDivElement>(null),
    base = useRef<HTMLCanvasElement>(null),
    reference = useRef<HTMLCanvasElement>(null),
    anim = useRef<HTMLCanvasElement>(null)
  const tooltip = useRef<HTMLDivElement>(null),
    pinEl = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = host.current!,
      tip = tooltip.current!,
      pin = pinEl.current!,
      o: Overlays = {}
    let active = true,
      m: AtlasMap | undefined,
      raf = 0,
      full = true,
      hoverRoute: string | undefined,
      down: Coord = [0, 0]
    const transition = new YearTransition()
    const reserved: number[][] = []
    const hits: Hit[] = [],
      rightHits: Hit[] = [],
      dynamic: Hit[] = []
    const requested = new Set<string>()
    function need(key: string) {
      if (requested.has(key)) return
      requested.add(key)
      overlay(key)
        .then((data) => {
          o[key] = data
          draw()
        })
        .catch((e) => atlas().set({ error: String(e) }))
    }
    const draw = (reset = true) => {
      full = full || reset
      if (raf || !active) return
      raf = requestAnimationFrame(() => {
        raf = 0
        if (!m || !active) return
        const s = atlas()
        if (full) {
          hits.length = 0
          rightHits.length = 0
          reserved.length = 0
          const v = viewport(base.current!, m, hits, reserved)
          if (s.campaign) {
            updateBattleLocator(m)
            // Keep moving labels clear of the map controls as well as static text.
            const controls = document.querySelectorAll(
              '.map-key, .scale-wrap, .north, .map-actions, .timeline, .mini-guide, .caption, .brief, .battle-locator',
            )
            for (const el of controls) {
              const { x, y, width, height } = el.getBoundingClientRect()
              if (width && height) v.text(x + width / 2, y + height / 2, width, height, true)
            }
          }
          // Only load geography required by the active map and layer switches.
          if (s.modern ? modern().rivers : s.layers.rivers) {
            need('rivers_major')
            need('lakes')
          }
          if (!s.modern) {
            if (!s.layers.relief) need('land')
            if (s.layers.rail) need('railways_1937_1948')
            if (s.layers.borders) {
              need('borders')
              need('china_modern_provinces')
            }
          }
          const split =
            s.second && !s.campaign && !s.modern && useHistoryLayers.getState().swipe
              ? document.querySelector('.swipe-line')?.getBoundingClientRect().left
              : undefined
          // Clip labels as well as geometry. Keep capital symbols in their geographical position.
          function avoidDivider(sheet: typeof v, right: boolean) {
            if (split === undefined) return
            const canPlace = sheet.text
            sheet.text = (x, y, w, h, force = false) =>
              (force || (right ? x - w / 2 > split! + 4 : x + w / 2 < split! - 4)) &&
              canPlace(x, y, w, h, force)
            for (const el of document.querySelectorAll('.swipe-handle span, .compare-toolbar')) {
              const { x, y, width, height } = el.getBoundingClientRect()
              canPlace(x + width / 2, y + height / 2, width, height, true)
            }
          }
          avoidDivider(v, false)
          if (s.modern) renderModern(v, o)
          else renderAtlas(v, o)
          const other = reference.current!
          if (s.second && !s.campaign && !s.modern && useHistoryLayers.getState().swipe) {
            const sheet = viewport(other, m, rightHits)
            avoidDivider(sheet, true)
            renderAtlas(sheet, o, true)
          } else if (other.width) other.width = 0
          const scale = document.getElementById('scale'),
            coord = document.getElementById('coord')
          const center = s.modern
            ? mapCenter()
            : m.unproject(
                (innerWidth -
                  (innerWidth > 760 && s.drawer
                    ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 16
                    : 0) +
                  (innerWidth > 760 ? 45 : 0)) /
                  2,
                innerHeight / 2 - 30,
              )
          if (coord)
            coord.textContent = center[0].toFixed(2) + '° E   ' + center[1].toFixed(2) + '° N'
          if (scale) {
            const unit = (40075 * Math.cos((center[1] * Math.PI) / 180)) / (512 * 2 ** v.z)
            const km =
              [
                0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 300, 500,
                1000, 2000, 5000,
              ]
                .filter((n) => n / unit < 112)
                .pop() || 0.005
            scale.style.width = km / unit + 'px'
            scale.innerText = km < 1 ? Math.round(km * 1000) + ' m' : km + ' km'
          }
          full = false
        }
        dynamic.length = 0
        const v = viewport(anim.current!, m, dynamic, s.campaign ? reserved.slice() : undefined)
        if (s.modern) transition.stop()
        else if (s.campaign) renderBattle(v, o, hoverRoute)
        else if (transition.paint(v)) draw(false)
        if (s.points.length) {
          trace(v.ctx, s.points.map(v.project))
          v.ctx.lineWidth = 2
          v.ctx.strokeStyle = '#ffc66c'
          v.ctx.stroke()
          s.points.forEach((pt) => dot(v.ctx, v.project(pt), 4, '#ffe0a0', '#21180a'))
        }
        const info = s.modern ? modern().spot : s.pin
        pin.hidden = !info
        if (info) {
          const [x, y] = v.project(info.coord)
          pin.style.left = x + 'px'
          pin.style.top = y + 'px'
        }
      })
    }
    createHost(el, () => {
      transition.stop()
      draw()
    }).then((map) => {
      if (!active) {
        map.destroy()
        return
      }
      m = map
      atlas().set({ map })
      const s = atlas(),
        view = s.campaign?.phases[s.phase].camera || s.data.dynasties[s.index]?.defaultCamera
      if (s.modern) fitModern(0)
      else if (s.pin) m.flyTo({ center: s.pin.coord, zoom: 6.2 }, 0)
      else if (view) m.flyTo(view, 0)
      draw()
    })
    const modernSub = useModern.subscribe((s, b) => {
      if (
        atlas().modern &&
        (s.ready !== b.ready ||
          s.mode !== b.mode ||
          s.active !== b.active ||
          s.labels !== b.labels ||
          s.rivers !== b.rivers ||
          s.borders !== b.borders ||
          s.provinceBorders !== b.provinceBorders ||
          s.roads !== b.roads ||
          s.rail !== b.rail ||
          s.spot !== b.spot)
      )
        draw()
    })
    const sub = useAtlasStore.subscribe((s, b) => {
      if (
        s.phase !== b.phase ||
        s.campaign !== b.campaign ||
        s.modern !== b.modern ||
        s.geo !== b.geo ||
        s.second !== b.second
      ) {
        hoverRoute = undefined
        trackProvince()
        tip.hidden = true
      }
      if (
        s.current !== b.current &&
        s.index === b.index &&
        s.current &&
        b.current &&
        !s.campaign &&
        !b.campaign &&
        !s.second &&
        base.current
      ) {
        transition.capture(base.current)
      } else if (
        s.index !== b.index ||
        s.campaign !== b.campaign ||
        s.second !== b.second ||
        s.evolution !== b.evolution ||
        s.layers !== b.layers
      )
        transition.stop()
      if (
        s.progress !== b.progress &&
        s.modern === b.modern &&
        s.pin === b.pin &&
        s.current === b.current &&
        s.phase === b.phase &&
        s.campaign === b.campaign &&
        s.index === b.index
      ) {
        if (s.campaign) draw(false)
      } else draw()
    })
    function referenceSide(x: number) {
      const s = atlas()
      return (
        !!s.second &&
        !s.modern &&
        !s.campaign &&
        useHistoryLayers.getState().swipe &&
        x >= (document.querySelector('.swipe-line')?.getBoundingClientRect().left ?? Infinity)
      )
    }
    function hit(x: number, y: number) {
      return [...dynamic, ...(referenceSide(x) ? rightHits : hits)].find(
        (p) =>
          Math.abs(p.x - x) < p.w / 2 &&
          Math.abs(p.y - y) < p.h / 2 &&
          (!p.contains || p.contains(x, y)),
      )
    }
    function hover(route?: string) {
      if (hoverRoute === route) return
      hoverRoute = route
      draw(false)
    }
    const ctrl = new AbortController(),
      options = { signal: ctrl.signal }
    el.addEventListener(
      'pointerdown',
      (e) => {
        down = [e.clientX, e.clientY]
        hover()
        trackProvince()
        tip.hidden = true
        atlas().set({ panel: null })
      },
      options,
    )
    el.addEventListener(
      'pointermove',
      (e) => {
        if (!m) return
        const x = e.clientX,
          y = e.clientY,
          pt = m.unproject(x, y),
          h = hit(x, y),
          coord = document.getElementById('coord')
        if (coord) coord.textContent = pt[0].toFixed(2) + '° E   ' + pt[1].toFixed(2) + '° N'
        if (e.buttons) return
        if (atlas().modern && e.pointerType !== 'touch') trackProvince([x, y])
        hover(h?.routeId)
        const right = referenceSide(x)
        const polity = h ? undefined : hitTerritory(pt, right)
        const region = polity && historicalRegion(pt, right, polity)
        el.style.cursor = atlas().dev ? 'crosshair' : h || polity ? 'pointer' : 'grab'
        const hint =
          h?.hint ?? (region && polity ? [polity.name, region, '政区示意'].join(' · ') : '')
        tip.hidden = !hint
        if (hint) {
          tip.textContent = hint
          const edge =
            document.querySelector('.timeline, .mode-bar, .caption')?.getBoundingClientRect().top ??
            innerHeight
          const top =
            y + 17 + tip.offsetHeight + 8 <= edge
              ? y + 17
              : Math.min(y - 12, edge - 8) - tip.offsetHeight
          tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x + 13)) + 'px'
          tip.style.top = Math.max(8, top) + 'px'
        }
      },
      options,
    )
    el.addEventListener(
      'pointerleave',
      () => {
        hover()
        trackProvince()
        tip.hidden = true
      },
      options,
    )
    el.addEventListener(
      'click',
      (e) => {
        const x = e.clientX,
          y = e.clientY,
          s = atlas()
        if (!m || dist(down, [x, y]) > 6) return
        tip.hidden = true
        if (s.dev) {
          s.set({ points: [...s.points, m.unproject(x, y).map((n) => +n.toFixed(5)) as Coord] })
          return
        }
        const target = hit(x, y)
        if (target) target.click()
        else if (s.modern) {
          const coord = m.unproject(x, y)
          const r = hitArea(coord)
          if (r && r.code !== modern().active && modern().mode !== 'street') modern().select(r.code)
          else if (modern().mode === 'street')
            modern().locate({ coord, name: '选中位置', kind: '坐标' })
          else if (modern().spot) clearSpot()
        } else if (!pickTerritory(m.unproject(x, y), referenceSide(x))) {
          s.set({
            pin: null,
            selected: '',
            second: s.second?.selected ? { ...s.second, selected: '' } : s.second,
          })
        }
      },
      options,
    )
    const mobile = matchMedia('(max-width: 760px)')
    mobile.addEventListener(
      'change',
      () => {
        atlas().set({ drawer: !mobile.matches })
        atlas().reset()
      },
      options,
    )
    window.addEventListener(
      'resize',
      () => {
        draw()
        atlas().reset()
      },
      options,
    )
    return () => {
      active = false
      ctrl.abort()
      cancelAnimationFrame(raf)
      modernSub()
      sub()
      m?.destroy()
    }
  }, [])
  return (
    <>
      <div className="maphost" ref={host} />
      <canvas className="geo primary-sheet" ref={base} />
      <canvas className="reference-sheet" ref={reference} width={0} />
      <canvas className="geo" ref={anim} />
      <div className="vignette" />
      <div ref={tooltip} hidden className="map-tip" />
      <div ref={pinEl} hidden className="map-pin">
        <PlaceCard />
      </div>
    </>
  )
}
