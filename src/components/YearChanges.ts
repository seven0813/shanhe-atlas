import type { Changes } from '../types/dynasty'
import { feature, ink, serif, dot, type View } from '../utils/canvas'
import { atlas } from '../store/useAtlasStore'

const patterns = new Map<string, CanvasPattern>()
function stripes(v: View, loss: boolean, night: boolean) {
  const key = String(loss) + night
  const cached = patterns.get(key)
  if (cached) return cached
  const tile = document.createElement('canvas')
  tile.width = tile.height = 9
  const t = tile.getContext('2d')!
  t.fillStyle = loss ? '#558bad50' : '#ffcf495c'
  t.fillRect(0, 0, 9, 9)
  if (loss) {
    t.translate(9, 0)
    t.scale(-1, 1)
  }
  t.lineWidth = 1.7
  t.strokeStyle = loss ? (night ? '#9ae5ff' : '#064f7088') : night ? '#fbe377' : '#fff2a8ed'
  for (const i of [-9, 0, 9]) {
    t.moveTo(i, 9)
    t.lineTo(i + 9, 0)
  }
  t.stroke()
  const pat = v.ctx.createPattern(tile, 'repeat')!
  patterns.set(key, pat)
  return pat
}
export function drawChanges(v: View, change: Changes) {
  const { night } = atlas()
  for (const f of change.features) {
    const { kind, point, label } = f.properties
    const loss = kind === 'loss'
    const stroke = loss ? (night ? '#7ad5ff' : '#175b80') : night ? '#ffe48c' : '#9a5007'
    feature(v, f.geometry, stripes(v, loss, night), '#fff5dcab', 3)
    feature(v, f.geometry, '', stroke, 1.65, loss ? [5, 3] : [])
    if (point && label) {
      const [x, y] = v.project(point)
      dot(v.ctx, [x, y], 9, '#e6a5176b', '#7b3916', 1.5)
      dot(v.ctx, [x, y], 4, '#c44420', '#fffae6', 1)
      ink(v.ctx, label, x, y + 22, 16, '#ffefd6', serif, 700)
      v.text(x, y + 10, label.length * 17, 44, true)
    }
  }
}

// Only the presentation transitions between dates. The atlas never invents
// intermediate dates or interpolates the coordinates of an inferred frontier.
export class YearTransition {
  private copy = document.createElement('canvas')
  private start = -1
  private origins: [number, number][] = []
  private duration = 900
  capture(source: HTMLCanvasElement) {
    const s = atlas()
    if (!s.map || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    this.copy.width = source.width
    this.copy.height = source.height
    this.copy.getContext('2d')!.drawImage(source, 0, 0)
    this.origins = (s.change?.features || []).flatMap((f) =>
      f.properties.point ? [s.map!.project(f.properties.point)] : [],
    )
    this.duration = s.playing ? Math.min(1220, 1050 / s.speed) : 530
    this.start = performance.now()
  }
  stop() {
    this.start = -1
  }
  paint(v: View) {
    if (this.start < 0) return false
    const t = (performance.now() - this.start) / this.duration
    if (t >= 1) {
      this.stop()
      return false
    }
    const { ctx } = v
    ctx.save()
    ctx.globalAlpha = 1 - t * t
    ctx.drawImage(this.copy, 0, 0, innerWidth, innerHeight)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'destination-out'
    for (const [x, y] of this.origins) {
      const r = 12 + t * Math.min(700, innerWidth * 0.55)
      const brush = ctx.createRadialGradient(x, y, 0, x, y, r)
      brush.addColorStop(0, '#000')
      brush.addColorStop(0.5, '#000')
      brush.addColorStop(1, '#0000')
      ctx.fillStyle = brush
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    ctx.restore()
    if (atlas().layers.changes) {
      for (const f of atlas().change?.features ?? []) {
        ctx.save()
        ctx.globalAlpha = Math.sin(Math.PI * t) * 0.87
        ctx.lineDashOffset = -t * 48
        feature(
          v,
          f.geometry,
          '',
          f.properties.kind === 'loss' ? '#5fd0ff' : '#fff6ae',
          3.3,
          [13, 8],
        )
        ctx.restore()
      }
    }
    return true
  }
}
