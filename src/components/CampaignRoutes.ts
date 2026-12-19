import { atlas } from '../store/useAtlasStore'
import type { CampaignPhase, CampaignScript } from '../types/campaign'
import type { Coord } from '../types/map'
import { clamp, dist, mix, smooth, trim } from '../utils/geoMath'
import { trace, type Ctx, type Hit, type View } from '../utils/canvas'

type Movement = CampaignPhase['movements'][number]
const actions = { advance: '推进', flank: '迂回', retreat: '撤退', block: '阻击' }
const width = (m: Movement) => (innerWidth <= 760 ? 0.72 : 1) * (4 + (m.width ?? 1) * 2)

function route(v: View, m: Movement) {
  const path = m.path.map(v.project)
  return m.smooth === false ? path : smooth(path)
}

function pathHit(path: Coord[], radius: number) {
  const limit = radius * radius
  return (x: number, y: number) => {
    for (let i = 1; i < path.length; ++i) {
      const [ax, ay] = path[i - 1],
        [bx, by] = path[i]
      const dx = bx - ax,
        dy = by - ay
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))
      if ((x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= limit) return true
    }
    return false
  }
}

export function activeRoutes(
  v: View,
  c: CampaignScript,
  p: CampaignPhase,
  progress: number,
  hover?: string,
) {
  const routes: { movement: Movement; path: Coord[]; hit: Hit; selected: boolean }[] = []
  const pin = atlas().pin
  for (const movement of p.movements) {
    const { startRatio = 0, endRatio = 1, unitLabel, commander, type, factionId } = movement
    const t = clamp((progress - startRatio) / (endRatio - startRatio || 1))
    if (t <= 0 || movement.path.length < 2) continue
    const path = trim(route(v, movement), t)
    const faction = c.factions[factionId]
    const leadership = commander
      ? '指挥 · ' + commander
      : faction.commanders.length
        ? '本方主要将领 · ' + faction.commanders.join('、')
        : ''
    const detail = [faction.shortName, actions[type], leadership].filter(Boolean).join(' · ')
    const routeId = [c.id, p.id, movement.id].join('/')
    const xs = path.map((pt) => pt[0]),
      ys = path.map((pt) => pt[1])
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys)
    const radius = Math.max(width(movement) * 1.32, innerWidth < 760 ? 13 : 9)
    if (
      right < -radius ||
      bottom < -radius ||
      left > innerWidth + radius ||
      top > innerHeight + radius
    )
      continue
    const hit: Hit = {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      w: right - left + radius * 2,
      h: bottom - top + radius * 2,
      routeId,
      contains: pathHit(path, radius),
      hint: unitLabel + ' · ' + detail,
      click() {
        const [x, y] = trim(path, 0.6).at(-1)!
        atlas().focus({ name: unitLabel, detail, coord: v.m.unproject(x, y) }, v.z)
      },
    }
    const selected = hover ? routeId === hover : pin?.name === unitLabel && pin.detail === detail
    routes.push({ movement, path, hit, selected })
  }
  // The selected formation should stay visible even if several units share a road.
  return routes.sort((a, b) => Number(a.selected) - Number(b.selected))
}

export function wall(ctx: Ctx, p: Coord[], color: string, dashed: boolean) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 3.5
  if (dashed) ctx.setLineDash([10, 3])
  trace(ctx, p)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.lineWidth = 2
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i],
      d = dist(a, b)
    for (let k = 6; k < d; k += 13) {
      const [x, y] = mix(a, b, k / d)
      if (x < -10 || x > innerWidth + 10 || y < -10 || y > innerHeight + 10) continue
      trace(ctx, [
        [x, y],
        [x + ((b[1] - a[1]) * 7) / d, y - ((b[0] - a[0]) * 7) / d],
      ])
      ctx.stroke()
    }
  }
  ctx.restore()
}

function head(ctx: Ctx, path: Coord[], w: number, color: string, edge: string, edgeWidth: number) {
  const tip = path.at(-1)!
  let j = path.length - 2
  while (j > 0 && dist(tip, path[j]) < w * 1.85) j--
  const d = dist(tip, path[j])
  if (d < 1) return
  const angle = Math.atan2(tip[1] - path[j][1], tip[0] - path[j][0])
  ctx.save()
  ctx.translate(...tip)
  ctx.rotate(angle)
  const h = Math.min(w * 1.32, d * 0.55)
  trace(ctx, [
    [3, 0],
    [-2.04 * h, -h],
    [-1.6 * h, 0],
    [-2.04 * h, h],
    [3, 0],
  ])
  ctx.fillStyle = color
  ctx.fill()
  if (edgeWidth) {
    ctx.lineWidth = edgeWidth
    ctx.strokeStyle = edge
    ctx.stroke()
  }
  ctx.restore()
}

export function arrow(
  ctx: Ctx,
  item: ReturnType<typeof activeRoutes>[number],
  color: string,
  ratio: number,
) {
  const { movement: m, path, selected } = item
  const japanese = m.factionId === 'j'
  const w = width(m),
    a = path[0],
    b = path.at(-1)!
  const retreat = m.type === 'retreat',
    dash = m.type === 'flank'
  ctx.save()
  if (selected) {
    ctx.lineWidth = w + 8
    ctx.strokeStyle = atlas().night ? '#ffdf81ef' : '#fffbdb'
    ctx.shadowColor = atlas().night ? '#ffcc59' : '#784b0c'
    ctx.shadowBlur = 12
    trace(ctx, path)
    ctx.stroke()
  }
  if (m.type === 'block') {
    ctx.restore()
    wall(ctx, path, color, false)
    return
  }
  if (retreat) color = '#d1d9de'
  ctx.lineCap = 'butt'
  const grad = ctx.createLinearGradient(...a, ...b)
  grad.addColorStop(0, color + (selected ? 'cc' : '33'))
  grad.addColorStop(0.38, color + 'e6')
  grad.addColorStop(1, color)
  ctx.shadowBlur = 9
  ctx.shadowColor = color + '9f'
  ctx.lineWidth = w + 2
  ctx.strokeStyle = japanese ? '#9a3412' : '#121418aa'
  if (dash) {
    ctx.setLineDash([w * 1.8, w])
    ctx.lineDashOffset = -ratio * 80
  }
  trace(ctx, path)
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.strokeStyle = grad
  ctx.lineWidth = w
  ctx.stroke()
  if (retreat || japanese) {
    ctx.strokeStyle = retreat ? '#353939' : '#ffdc92'
    ctx.lineWidth = retreat ? w * 0.55 : 1.65
    ctx.stroke()
  }
  ctx.setLineDash([])
  const edge = selected ? '#fff0b8' : retreat ? color : japanese ? '#ffdb97' : '#ffffff60'
  head(ctx, path, w, retreat ? '#2c3030' : color, edge, selected ? 2.6 : retreat ? 2 : 1)
  ctx.restore()
}

// Evaluate the prefix of the script, independent of playback history or the current camera.
export function trails(v: View, c: CampaignScript, phase: number, color: (key: string) => string) {
  const { ctx, project } = v
  ctx.save()
  ctx.globalAlpha = 0.26
  for (const p of c.phases.slice(0, phase)) {
    for (const m of p.movements) {
      const path = route(v, m)
      const w = width(m) * 0.72
      const tint =
        m.type === 'retreat' ? (atlas().night ? '#d1d9de' : '#474747') : color(m.factionId)
      ctx.lineWidth = w
      ctx.strokeStyle = tint
      ctx.setLineDash(m.type === 'flank' ? [w * 1.8, w] : [])
      trace(ctx, path)
      ctx.stroke()
      ctx.setLineDash([])
      if (m.type !== 'block') head(ctx, path, w, tint, '', 0)
    }
    for (const f of p.frontlines || [])
      wall(ctx, f.line.map(project), color(f.factionId), f.style === 'blockade')
    for (const e of p.encirclements || []) {
      ctx.lineWidth = 2.6
      ctx.setLineDash([8, 5])
      ctx.strokeStyle = color(e.attackerFactionId)
      trace(ctx, e.polygon.map(project))
      ctx.closePath()
      ctx.stroke()
      ctx.setLineDash([])
    }
  }
  ctx.restore()
}
