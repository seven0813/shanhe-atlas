import { controlAt } from '../utils/control'
import { lineAt } from '../utils/commentary'
import { atlas } from '../store/useAtlasStore'
import type { Coord } from '../types/map'
import { activeRoutes, arrow, trails, wall } from './CampaignRoutes'
import { clamp, mix, trim } from '../utils/geoMath'
import { dot, feature, ink, sans, serif, trace, type View, type Ctx } from '../utils/canvas'
import type { Overlays } from './TerritoryLayer'

function badge(v: View, [x, y]: Coord, str: string, color: string, kind = 'unit') {
  const { ctx, text } = v
  const size = innerWidth < 760 ? 11 : 12
  ctx.save()
  ctx.font = '500 ' + size + 'px ' + sans
  const w = ctx.measureText(str).width + 20,
    h = size + 11
  for (const by of [-22, 22, -46, 46, 0]) {
    if (
      x < w / 2 + 4 ||
      x > innerWidth - w / 2 - 4 ||
      y + by < h / 2 ||
      y + by > innerHeight - h / 2
    )
      continue
    if (!text(x, y + by, w, h)) continue
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y + by - h / 2, w, h, 4)
    ctx.fillStyle = kind === 'event' ? '#382a19f5' : '#0e161cf5'
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = color
    ctx.stroke()
    ctx.fillStyle = kind === 'event' ? '#f7d698' : '#f3eee4'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(str, x, y + by + 1)
    ctx.restore()
    return { x, y: y + by, w, h }
  }
  ctx.restore()
}
const patterns = new Map<string, CanvasPattern>()
function hatch(ctx: Ctx, color: string) {
  if (patterns.has(color)) return patterns.get(color)!
  const tile = document.createElement('canvas')
  tile.width = tile.height = 8
  const stripes = tile.getContext('2d')!
  stripes.lineWidth = 1.5
  stripes.strokeStyle = color + 'aa'
  trace(stripes, [
    [0, 8],
    [8, 0],
  ])
  stripes.stroke()
  const pattern = ctx.createPattern(tile, 'repeat')
  if (pattern) patterns.set(color, pattern)
  return pattern || color + '33'
}

export function renderBattle(v: View, o: Overlays, hoverRoute?: string) {
  const { campaign: c, phase, progress: r, layers: l } = atlas()
  if (!c) return
  const { ctx, project, text, hits } = v,
    p = c.phases[phase],
    color = (key: string) => c.factions[key]?.color || '#c6c8bb'
  const zones = l.zones
    ? (p.zones ?? []).filter(
        (zone) => r >= (zone.fromRatio ?? 0) && (zone.toRatio === undefined || r < zone.toRatio),
      )
    : []
  for (const zone of zones) {
    const tint = color(zone.factionId)
    feature(v, zone.geometry, tint + (zone.hatch ? '30' : '29'), tint + 'a8', 1.35, [5, 3])
    if (zone.hatch) feature(v, zone.geometry, hatch(ctx, tint))
  }
  if (phase && l.trail && c.persistTrail !== false) trails(v, c, phase, color)
  const owners = controlAt(c, phase, r)
  const events = new Map<string, { note: string; time: number }>()
  for (const a of p.controlChanges ?? []) {
    if (r >= a.triggerAtRatio)
      events.set(a.locationId, {
        note: a.eventNote || '',
        time: (r - a.triggerAtRatio) * p.durationMs,
      })
  }
  for (const f of p.frontlines || [])
    wall(ctx, f.line.map(project), color(f.factionId), f.style === 'blockade')
  const routes = activeRoutes(v, c, p, r, hoverRoute)
  for (const e of p.encirclements || []) {
    const t = clamp((r - (e.appearAtRatio ?? 0.65)) / (1 - (e.appearAtRatio ?? 0.65) || 1))
    if (t <= 0) continue
    const center = project(e.center),
      clr = color(e.attackerFactionId)
    const points = e.polygon.map((pt) =>
      mix(center, project(pt), 1.35 - 0.35 * t + 0.025 * Math.sin(22 * t)),
    )
    ctx.save()
    ctx.setLineDash([8, 5])
    ctx.lineDashOffset = -t * 65
    ctx.lineWidth = 3
    ctx.strokeStyle = clr
    ctx.fillStyle = clr + '21'
    trace(ctx, trim(points, Math.min(1, t * 3)))
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  for (const route of routes) arrow(ctx, route, color(route.movement.factionId), r)
  const mentioned = p.commentary[lineAt(p, r)].locations
  // Prioritise the locations currently mentioned, even in crowded city views.
  const order = [...c.keyLocations].sort(
    (a, b) => Number(mentioned.includes(b.id)) - Number(mentioned.includes(a.id)),
  )
  // Reserve all site symbols first, so earlier labels cannot occlude later site marks.
  for (const k of order) {
    const [x, y] = project(k.coord)
    const d = mentioned.includes(k.id) ? 24 : k.importance === 'major' ? 14 : 10
    text(x, y, d, d, true)
  }
  for (const k of order) {
    const [x, y] = project(k.coord),
      event = events.get(k.id),
      team = owners.get(k.id)!,
      clr = color(team)
    if (x < -15 || y < 0 || x > innerWidth + 15 || y > innerHeight) continue
    if (event && event.time < 1150) {
      ctx.save()
      ctx.globalAlpha = 1 - event.time / 1150
      dot(ctx, [x, y], 8 + event.time * 0.038, '', clr, 3)
      ctx.restore()
    }
    const major = k.importance === 'major',
      size = innerWidth < 760 ? (major ? 14 : 12) : major ? 17 : 14,
      w = (size + 1) * k.name.length
    const speaking = mentioned.includes(k.id)
    if (speaking) {
      dot(ctx, [x, y], 12, '#ffdc6db0', '#663707', 1.4)
      dot(ctx, [x, y], 10, '', '#fff5b3', 2.4)
    }
    dot(ctx, [x, y], major ? 6 : 4, clr, '#f3e6cd', 1.6)
    let labelBox: { x: number; y: number; w: number; h: number } | undefined
    const rise = speaking ? 27 : 20
    const side = w / 2 + (speaking ? 21 : 13)
    for (const [u, b] of [
      [x, y - rise],
      [x, y + rise],
      [x + side, y],
      [x - side, y],
      [x + side, y - rise],
      [x - side, y + rise],
      [x - side, y - rise],
      [x + side, y + rise],
    ]) {
      if (
        u < w / 2 + 6 ||
        u > innerWidth - w / 2 - 6 ||
        b < (atlas().present ? 15 : innerWidth <= 760 ? 70 : 85)
      )
        continue
      if (text(u, b, w + (speaking ? 12 : 2), size + (speaking ? 6 : 0))) {
        if (speaking) {
          ctx.save()
          ctx.fillStyle = atlas().night ? '#4d3518' : '#fff1bd'
          ctx.strokeStyle = '#ad792c'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.roundRect(u - w / 2 - 6, b - size / 2 - 3, w + 12, size + 6, 4)
          ctx.fill()
          ctx.stroke()
          ctx.restore()
        }
        labelBox = { x: u, y: b, w, h: size + 4 }
        ink(ctx, k.name, u, b, size, '#ffefd6', serif, 700, 1)
        break
      }
    }
    const site = {
      x,
      y,
      w: 27,
      h: 28,
      hint: [k.name, k.modernNote, c.factions[team]?.shortName, event?.note]
        .filter(Boolean)
        .join(' · '),
      click: () =>
        atlas().focus(
          {
            name: k.name,
            battleSite: true,
            modernName: k.modernNote,
            coord: k.coord,
            detail: event?.note || k.modernNote || c.factions[team]?.shortName,
          },
          v.z + 1,
        ),
    }
    hits.push(site)
    if (labelBox) hits.push({ ...site, ...labelBox })
  }
  // Sites take priority over routes at shared endpoints. Match the foreground route first.
  routes.reverse()
  if (l.units) {
    for (const { path, hit, movement, selected } of routes) {
      for (const t of [0.6, 0.55, 0.65, 0.92]) {
        const box = badge(
          v,
          trim(path, t).at(-1)!,
          movement.unitLabel,
          selected ? '#ffdf81' : color(movement.factionId),
        )
        if (!box) continue
        hits.push({ ...hit, ...box, contains: undefined })
        break
      }
    }
    for (const e of p.encirclements || [])
      if (r > (e.appearAtRatio ?? 0.65)) badge(v, project(e.center), e.label, '#edc58c', 'event')
    for (const f of p.frontlines || [])
      if (f.label) badge(v, project(f.line.at(-1)!), f.label, color(f.factionId))
  }
  hits.push(...routes.map((route) => route.hit))
  for (const a of p.annotations || [])
    if (r > 0.28) badge(v, project(a.coord), a.text, '#d1ac62', 'event')
  // Keep the regional captions quieter and sparser than moving unit plates.
  const night = atlas().night
  const zoneColors: Record<string, string> = night
    ? { r: '#ffc6bd', b: '#bcd9ff', j: '#ffda9d' }
    : { r: '#792030', b: '#163f77', j: '#753604' }
  const captions: Coord[] = []
  for (const { anchor, label, factionId } of zones) {
    const [x, y] = project(anchor)
    const size = innerWidth < 760 ? 11 : 13
    const w = (size + 1) * label.length
    if (
      x < w / 2 + 5 ||
      x > innerWidth - w / 2 - 5 ||
      y < (atlas().present ? 22 : 85) ||
      y > innerHeight - 42 ||
      captions.some(([u, b]) => Math.abs(u - x) < 147 && Math.abs(b - y) < 86)
    )
      continue
    for (const off of [0, -18, 18]) {
      if (!text(x, y + off, w + 6, size + 5)) continue
      ink(ctx, label, x, y + off, size, zoneColors[factionId] || '#d8ceba', sans, 600, 1)
      captions.push([x, y + off])
      break
    }
  }
  if (l.rail)
    for (const f of o.railways_1937_1948?.features || []) {
      if (f.geometry.type !== 'LineString') continue
      for (const coord of f.geometry.coordinates) {
        const [x, y] = project(coord as Coord)
        if (x < 55 || x > innerWidth - 70 || y < 125 || y > innerHeight - 155) continue
        const name = f.properties?.name
        if (name && text(x + 27, y - 10, name.length * 12 + 4, 16)) {
          ink(ctx, name, x + 27, y - 10, 12, '#d8ceba', sans, 500)
          break
        }
      }
    }
}
