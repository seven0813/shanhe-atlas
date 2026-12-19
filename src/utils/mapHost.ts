import type { AtlasMap, CameraView, Coord } from '../types/map'
import type { StyleSpecification } from 'maplibre-gl'
import { modern, useModern } from '../modern/model'
import { atlas, useAtlasStore } from '../store/useAtlasStore'
import { clamp, merc, mix, lonLat, lerp } from './geoMath'

const maxZoom = () => (atlas().modern ? (modern().mode === 'street' ? 18 : 13) : 11)
function watchTheme(cb: () => void) {
  return useAtlasStore.subscribe((s, b) => {
    if (s.night !== b.night) cb()
  })
}
const blocks: [number, number, [number, number, number, number]][] = [
  [2, 4, [0.00001, -40.97988, 179.99999, 79.17132]],
  [5, 6, [45.00001, 0.00001, 157.49999, 66.51325]],
  [7, 7, [101.25001, 21.94306, 123.74999, 40.97988]],
  [8, 8, [106.87501, 29.53524, 120.93749, 36.59787]],
  [9, 9, [112.50001, 31.95218, 119.53124, 35.46065]],
]
function baseStyle() {
  const night = atlas().night
  const style: StyleSpecification = {
    version: 8,
    sources: {},
    layers: [
      {
        id: 'ocean',
        type: 'background',
        paint: { 'background-color': night ? '#0d171f' : '#a3c6cd' },
      },
    ],
  }
  for (const theme of ['day', 'terrain'])
    for (const [minzoom, maxzoom, bounds] of blocks) {
      const id = theme + minzoom
      style.sources[id] = {
        type: 'raster',
        tiles: [location.origin + '/data/' + theme + '/{z}/{x}/{y}.webp'],
        tileSize: 512,
        minzoom,
        maxzoom,
        bounds,
      }
      style.layers.push({
        id,
        source: id,
        type: 'raster',
        minzoom: minzoom - 0.45,
        layout: { visibility: (theme === 'terrain') === night ? 'visible' : 'none' },
        paint: { 'raster-fade-duration': 150 },
      })
    }
  style.sources.dem = {
    type: 'raster-dem',
    tiles: [location.origin + '/data/terrain/dem/{z}/{x}/{y}.png'],
    encoding: 'terrarium',
    tileSize: 256,
    minzoom: 2,
    maxzoom: 5,
    bounds: blocks[1][2],
  }
  style.layers.push({
    id: 'hillshade',
    type: 'hillshade',
    source: 'dem',
    paint: {
      'hillshade-illumination-anchor': 'map',
      'hillshade-illumination-direction': 320,
      'hillshade-exaggeration': 0.14,
      'hillshade-highlight-color': night ? '#f6dcaa' : '#fff7df',
      'hillshade-shadow-color': night ? '#110e0e' : '#705332',
    },
  })
  return style
}
export function target(view: CameraView) {
  if (view.exact) return { center: view.center, zoom: view.zoom }
  const s = atlas(),
    mobile = innerWidth <= 760,
    plain = s.present
  const right =
    !plain && s.drawer && !mobile ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 16 : 0
  const bottom = s.modern
    ? mobile
      ? s.drawer
        ? innerHeight * 0.4 + 84
        : 83
      : 85
    : (plain
        ? s.campaign
          ? 125
          : 0
        : mobile
          ? s.drawer
            ? innerHeight * 0.38 + 88
            : s.campaign
              ? 218
              : 108
          : innerHeight <= 835
            ? 114
            : 134) + (!plain && !s.campaign ? (mobile ? 35 : 32) : 0)
  const top = plain ? 0 : mobile ? 58 : 74
  const left = plain || mobile ? 0 : 45
  const w = Math.max(230, innerWidth - right - left),
    h = Math.max(165, innerHeight - top - bottom)
  let zoom = view.zoom + (s.modern ? 0 : Math.log2(Math.min(w / 900, h / 620))),
    c = merc(view.center)
  if (view.bounds) {
    const a = merc(view.bounds[0]),
      b = merc(view.bounds[1])
    zoom = Math.log2(Math.min(w / Math.abs(a[0] - b[0]), h / Math.abs(a[1] - b[1])) / 512)
    c = mix(a, b, 0.5)
  }
  zoom = clamp(zoom, mobile && s.modern ? 1.6 : 2, maxZoom())
  const world = 512 * 2 ** zoom
  return {
    center: lonLat([c[0] + (right - left) / world / 2, c[1] + (bottom - top) / world / 2]),
    zoom,
  }
}
export async function createHost(host: HTMLDivElement, render: () => void): Promise<AtlasMap> {
  try {
    if (
      new URLSearchParams(location.search).has('canvas') ||
      !document.createElement('canvas').getContext('webgl2')
    )
      return fallback(host, render)
    const { Map } = await import('maplibre-gl')
    const m = new Map({
      container: host,
      style: baseStyle(),
      center: [115, 34],
      zoom: 3.6,
      minZoom: 1.6,
      maxZoom: 18,
      maxPitch: 0,
      attributionControl: false,
      renderWorldCopies: true,
      trackResize: false,
      dragRotate: false,
      keyboard: false,
      fadeDuration: 0,
      touchPitch: false,
    })
    m.touchZoomRotate.disableRotation()
    // Keep the previous raster visible until the incoming tiles are ready.
    // Reusing the canvas, DEM and sources avoids a blank frame on theme changes.
    let applied = atlas().night
    function finishTheme() {
      const hide = applied ? 'day' : 'terrain'
      for (const [z] of blocks) m.setLayoutProperty(hide + z, 'visibility', 'none')
    }
    function applyTheme() {
      const { night } = atlas()
      if (night === applied || !m.getLayer('hillshade')) return
      applied = night
      m.off('idle', finishTheme)
      for (const [z] of blocks)
        m.setLayoutProperty((night ? 'terrain' : 'day') + z, 'visibility', 'visible')
      m.setPaintProperty('ocean', 'background-color', night ? '#0d171f' : '#a3c6cd')
      m.setPaintProperty('hillshade', 'hillshade-highlight-color', night ? '#f6dcaa' : '#fff7df')
      m.setPaintProperty('hillshade', 'hillshade-shadow-color', night ? '#110e0e' : '#705332')
      m.once('idle', finishTheme)
    }
    m.on('style.load', applyTheme)
    const unsubscribe = useAtlasStore.subscribe((s, b) => {
      if (s.night !== b.night) applyTheme()
      if (s.modern !== b.modern) {
        m.setMinZoom(s.modern ? 1.6 : 2)
        m.setMaxZoom(maxZoom())
      }
    })
    const watchMode = useModern.subscribe((s, b) => {
      if (atlas().modern && s.mode !== b.mode) m.setMaxZoom(maxZoom())
    })
    if (!atlas().modern) m.setMinZoom(2)
    m.setMaxZoom(maxZoom())
    m.on('move', render)
    m.on('resize', render)
    m.on('load', render)
    return {
      zoom: () => m.getZoom(),
      changeZoom: (by) =>
        m.zoomTo(clamp(m.getZoom() + by, atlas().modern ? 1.6 : 2, maxZoom()), { duration: 320 }),
      project: (c) => {
        const p = m.project(c)
        return [p.x, p.y]
      },
      unproject: (x, y) => m.unproject([x, y]).toArray(),
      flyTo: (view, ms = 720) => {
        const to = target(view)
        m.stop()
        // Update the transform before refitting when crossing the mobile breakpoint.
        const canvas = m.getCanvas()
        if (canvas.clientWidth !== host.clientWidth || canvas.clientHeight !== host.clientHeight)
          m.resize()
        if (ms === 0) m.jumpTo(to)
        else m.flyTo({ ...to, duration: ms, curve: 1.08, essential: true })
      },
      render,
      destroy: () => {
        unsubscribe()
        watchMode()
        m.remove()
      },
    }
  } catch {
    host.replaceChildren()
    return fallback(host, render)
  }
}
// A shared Mercator projection keeps the vector overlay usable on computers without WebGL.
function fallback(host: HTMLDivElement, render: () => void): AtlasMap {
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d')!
  host.appendChild(canvas)
  host.style.touchAction = 'none'
  let z = 3.6,
    c = merc([115, 34]),
    anim = 0
  const stops = new AbortController(),
    opt = { signal: stops.signal }
  const project = (p: Coord): Coord => {
    const [x, y] = merc(p)
    return [(x - c[0]) * 512 * 2 ** z + innerWidth / 2, (y - c[1]) * 512 * 2 ** z + innerHeight / 2]
  }
  const unproject = (x: number, y: number) =>
    lonLat([
      c[0] + (x - innerWidth / 2) / (512 * 2 ** z),
      c[1] + (y - innerHeight / 2) / (512 * 2 ** z),
    ])
  let im = new Image()
  function paint() {
    canvas.width = innerWidth
    canvas.height = innerHeight
    const a = project([45, 66.513260443]),
      b = project([157.5, 0])
    if (im.naturalWidth) ctx.drawImage(im, ...a, b[0] - a[0], b[1] - a[1])
    render()
  }
  const loadImage = () => {
    const next = new Image(),
      night = atlas().night
    next.onload = () => {
      if (night === atlas().night && !stops.signal.aborted) {
        im = next
        paint()
      }
    }
    next.src = night ? '/data/terrain/overview.webp' : '/data/day/overview.webp'
  }
  loadImage()
  const unsubscribe = watchTheme(loadImage)
  const pointers = new Map<number, Coord>()
  const zoomBy = (v: number, x = innerWidth / 2, y = innerHeight / 2) => {
    cancelAnimationFrame(anim)
    const old = merc(unproject(x, y))
    z = clamp(z + v, atlas().modern ? 1.6 : 2, maxZoom())
    const now = merc(unproject(x, y))
    c = [c[0] + old[0] - now[0], c[1] + old[1] - now[1]]
    paint()
  }
  host.addEventListener(
    'pointerdown',
    (e) => {
      host.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, [e.clientX, e.clientY])
      cancelAnimationFrame(anim)
    },
    opt,
  )
  host.addEventListener(
    'pointermove',
    (e) => {
      const p = pointers.get(e.pointerId)
      if (!p) return
      const other = [...pointers.values()].find((a) => a !== p)
      if (!other)
        c = [c[0] + (p[0] - e.clientX) / 512 / 2 ** z, c[1] + (p[1] - e.clientY) / 512 / 2 ** z]
      else
        zoomBy(
          Math.log2(
            (Math.hypot(e.clientX - other[0], e.clientY - other[1]) + 1) /
              (Math.hypot(p[0] - other[0], p[1] - other[1]) + 1),
          ),
        )
      pointers.set(e.pointerId, [e.clientX, e.clientY])
      paint()
    },
    opt,
  )
  for (const k of ['pointerup', 'pointercancel'] as const)
    host.addEventListener(k, (e) => pointers.delete(e.pointerId), opt)
  host.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoomBy(-e.deltaY * 0.003, e.clientX, e.clientY)
    },
    { ...opt, passive: false },
  )
  host.addEventListener('dblclick', (e) => zoomBy(1, e.clientX, e.clientY), opt)
  window.addEventListener('resize', paint, opt)
  return {
    project,
    unproject,
    zoom: () => z,
    changeZoom: zoomBy,
    render,
    flyTo(view, ms = 720) {
      cancelAnimationFrame(anim)
      const t = target(view),
        start = performance.now(),
        from = c,
        old = z
      function tween() {
        const r = ms ? clamp((performance.now() - start) / ms) : 1,
          v = r * r * (3 - 2 * r)
        z = lerp(old, t.zoom, v)
        c = mix(from, merc(t.center), v)
        paint()
        if (r < 1) anim = requestAnimationFrame(tween)
      }
      tween()
    },
    destroy() {
      unsubscribe()
      stops.abort()
      cancelAnimationFrame(anim)
      canvas.remove()
    },
  }
}
