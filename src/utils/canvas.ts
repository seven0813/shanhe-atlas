import { atlas } from '../store/useAtlasStore'
import type { AtlasMap, Coord } from '../types/map'
import type { Geometry } from 'geojson'
import { merc } from './geoMath'
export type Ctx = CanvasRenderingContext2D
export type Hit = {
  x: number
  y: number
  w: number
  h: number
  hint: string
  click: () => void
  routeId?: string
  contains?: (x: number, y: number) => boolean
}
export type View = {
  ctx: Ctx
  m: AtlasMap
  hits: Hit[]
  text: ReturnType<typeof labels>
  z: number
  project: AtlasMap['project']
}
export const serif = '"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC","SimSun",serif'
export const sans = '"PingFang SC","Microsoft YaHei",sans-serif'
export function ink(
  ctx: Ctx,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string,
  font = serif,
  weight = 600,
  space = 0,
) {
  ctx.save()
  ctx.font = weight + ' ' + size + 'px ' + font
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.letterSpacing = space + 'px'
  const night = atlas().night
  ctx.shadowColor = night ? '#0b0b0a' : '#fff4dc'
  ctx.shadowBlur = size * (night ? 0.29 : 0.19)
  ctx.shadowOffsetY = night ? 1.5 : 0
  const dayColors: Record<string, string> = {
    '#ffe6aa': '#452810',
    '#e0d7be': '#3c3429',
    '#d1ceb9': '#554939',
    '#7794a3': '#466f80',
    '#a5c3ce': '#22556b',
    '#ffefd6': '#332414',
    '#d8ceba': '#4b4033',
  }
  ctx.fillStyle = night ? color : dayColors[color] || color
  ctx.lineWidth = Math.min(4, size * 0.14)
  ctx.strokeStyle = night ? 'rgba(13,15,14,.58)' : 'rgba(255,244,214,.67)'
  ctx.strokeText(str, x + space / 2, y)
  ctx.fillText(str, x + space / 2, y)
  ctx.restore()
}
export function dot(ctx: Ctx, [x, y]: Coord, r: number, color: string, stroke = '', w = 1) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  if (color) {
    ctx.fillStyle = color
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = w
    ctx.stroke()
  }
}
export function trace(ctx: Ctx, path: Coord[]) {
  ctx.beginPath()
  path.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
}
export function labels(boxes: number[][] = []) {
  function fit(x: number, y: number, w: number, h: number, force = false) {
    if (x < -w / 2 || y < -h / 2 || x > innerWidth + w / 2 || y > innerHeight + h / 2) return false
    if (
      !force &&
      boxes.some(
        ([a, b, c, d]) => Math.abs(a - x) * 2 < c + w + 5 && Math.abs(b - y) * 2 < d + h + 4,
      )
    )
      return false
    boxes.push([x, y, w, h])
    return true
  }
  return fit
}
const cache = new WeakMap<Geometry, { path: Path2D; bounds: number[] }>()
function build(g: Geometry, round: boolean) {
  let obj = cache.get(g)
  if (obj) return obj
  const path = new Path2D(),
    bounds = [Infinity, Infinity, -Infinity, -Infinity]
  function walk(c: any) {
    if (!c?.length) return
    if (typeof c[0][0] === 'number') {
      c.forEach((p: Coord, i: number) => {
        const [x, y] = merc(p)
        if (i === 0) path.moveTo(x, y)
        else if (!round || i === c.length - 1 || g.type.includes('Polygon')) path.lineTo(x, y)
        else {
          const [a, b] = merc(c[i + 1])
          path.quadraticCurveTo(x, y, (a + x) / 2, (b + y) / 2)
        }
        bounds[0] = Math.min(x, bounds[0])
        bounds[1] = Math.min(y, bounds[1])
        bounds[2] = Math.max(x, bounds[2])
        bounds[3] = Math.max(y, bounds[3])
      })
      if (g.type.includes('Polygon')) path.closePath()
    } else c.forEach(walk)
  }
  if ('coordinates' in g) walk(g.coordinates)
  obj = { path, bounds }
  cache.set(g, obj)
  return obj
}
// Use the same world-space path as the fill, including detached islands and holes.
export function clipTo(v: View, geometry: Geometry, paint: () => void) {
  const { ctx, z, project } = v
  const scale = 512 * 2 ** z
  const [cx, cy] = project([0, 0])
  ctx.save()
  const screen = ctx.getTransform()
  ctx.translate(cx - scale / 2, cy - scale / 2)
  ctx.scale(scale, scale)
  ctx.clip(build(geometry, false).path, 'evenodd')
  ctx.setTransform(screen)
  paint()
  ctx.restore()
}
export function feature(
  v: View,
  g: Geometry,
  fill: string | CanvasPattern,
  line = '',
  width = 1,
  dash: number[] = [],
  round = false,
) {
  const { ctx, project, z } = v,
    { path, bounds: b } = build(g, round)
  const scale = 512 * 2 ** z,
    [cx, cy] = project([0, 0]),
    x = cx - scale / 2,
    y = cy - scale / 2
  if (
    b[0] * scale + x > innerWidth ||
    b[1] * scale + y > innerHeight ||
    b[2] * scale + x < 0 ||
    b[3] * scale + y < 0
  )
    return
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  if (fill) {
    if (typeof fill !== 'string')
      fill.setTransform(new DOMMatrix().translate(-x / scale, -y / scale).scale(1 / scale))
    ctx.fillStyle = fill
    ctx.fill(path, 'evenodd')
  }
  if (line) {
    ctx.strokeStyle = line
    ctx.lineWidth = width / scale
    ctx.setLineDash(dash.map((n) => n / scale))
    ctx.stroke(path)
  }
  ctx.restore()
}
export function viewport(
  canvas: HTMLCanvasElement,
  m: AtlasMap,
  hits: Hit[],
  boxes?: number[][],
): View {
  const dpr = Math.min(devicePixelRatio, 2),
    ctx = canvas.getContext('2d')!
  if (
    canvas.width !== Math.round(innerWidth * dpr) ||
    canvas.height !== Math.round(innerHeight * dpr)
  ) {
    canvas.width = Math.round(innerWidth * dpr)
    canvas.height = Math.round(innerHeight * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const half = 256 * 2 ** m.zoom(),
    [x, y] = m.project([0, 0])
  return {
    ctx,
    m,
    hits,
    text: labels(boxes),
    z: m.zoom(),
    project: (c) => {
      const [u, v] = merc(c)
      return [x + (2 * u - 1) * half, y + (2 * v - 1) * half]
    },
  }
}
