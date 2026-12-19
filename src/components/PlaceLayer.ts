import type { PlaceEntry } from '../types/map'
import { atlas } from '../store/useAtlasStore'
import { currentEntries, focusPlace, placeDetail } from '../utils/places'
import { dot, ink, serif, type View } from '../utils/canvas'
import type { PolityInfo } from '../types/dynasty'

// One box covers both the symbol and the label. Only commit it if both fit.
export function drawPlaces(
  v: View,
  polities: PolityInfo[],
  points = currentEntries(),
  open: (point: PlaceEntry) => void = focusPlace,
  frame = atlas().current,
) {
  const { ctx, z, project, text, hits } = v
  const { density, night, layers, present, drawer } = atlas()
  const small = innerWidth <= 760
  const guards = layers.capitals ? polities.map((p) => project(p.capital.coord)) : []
  const anchors: number[][] = []
  const scale = Math.max(0, Math.min(1, (z - 3.8) / 2.5))
  const floor = (small ? 26 : 31) + [20, 0, -13][density] - 7 * scale
  const wanted = density === 2 || z >= 4.3 ? 3 : density === 0 && z < 3.9 ? 1 : 2
  const bottom = innerHeight - (present ? 70 : small ? 140 : 168)
  const right =
    innerWidth -
    (drawer && !small && !present ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 38 : 6)
  const story = frame ? frame.title + frame.description : ''
  for (const p of points) {
    const mentioned = p.name.length > 1 && story.includes(p.name)
    if (p.rank > wanted && !mentioned) continue
    const [x, y] = project(p.coord)
    if (x < 5 || x > right || y < (present ? 10 : small ? 68 : 80) || y > bottom) continue
    if (guards.some(([a, b]) => Math.hypot(a - x, b - y) < 18)) continue
    if (
      anchors.some(
        ([a, b]) => Math.hypot(a - x, b - y) < (mentioned ? 8 : floor + (p.rank - 1) * 3),
      )
    )
      continue
    const pass = p.kind === 'pass',
      region = p.kind === 'region'
    const size = (small ? 11 : 12) + (p.rank === 1 || mentioned ? 1 : 0) + (z > 5.2 ? 1 : 0)
    const w = p.name.length * (size + 0.5) + 2,
      h = size + 3
    const offset = 7 + w / 2
    const positions = [
      [offset, 0],
      [-offset, 0],
      [0, -h / 2 - 5],
      [0, h / 2 + 5],
    ]
    const pos = positions.find(([u, b]) => {
      if (
        x + u - w / 2 < 4 ||
        x + u + w / 2 > right ||
        y + b > bottom + 3 ||
        y + b < (present ? 10 : small ? 63 : 78)
      )
        return false
      return text(x + u / 2, y + b / 2, w + (u ? 13 : 0), h + (b ? 11 : 0))
    })
    if (!pos) continue
    const [u, b] = pos
    anchors.push([x, y])
    const edge = night ? '#3c3227' : '#fff5da'
    const color = pass ? (night ? '#f4bd81' : '#853821') : night ? '#ebdfbe' : '#413020'
    if (pass || p.kind === 'site') {
      ctx.save()
      ctx.translate(x, y)
      if (pass) ctx.rotate(Math.PI / 4)
      ctx.fillStyle = color
      ctx.strokeStyle = edge
      ctx.lineWidth = 1.1
      ctx.fillRect(-3.3, -3.3, 6.6, 6.6)
      ctx.strokeRect(-3.3, -3.3, 6.6, 6.6)
      ctx.restore()
    } else if (!region) dot(ctx, [x, y], p.rank === 1 ? 3.3 : 2.5, color, edge, 1)
    ink(
      ctx,
      p.name,
      x + u,
      y + b + 0.5,
      size,
      pass ? color : '#e0d7be',
      serif,
      p.rank === 1 || pass || mentioned ? 700 : 550,
      0.5,
    )
    hits.push({
      x: x + u / 2,
      y: y + b / 2,
      w: w + (u ? 14 : 0),
      h: h + (b ? 12 : 3),
      hint: p.name + ' · ' + placeDetail(p),
      click: () => open(p),
    })
  }
}
