import type { Geometry } from 'geojson'
import type { Territory } from '../types/dynasty'
import { clipTo, feature, ink, serif, type View } from '../utils/canvas'
import { clamp } from '../utils/geoMath'
import { atlas } from '../store/useAtlasStore'
import { territoryAt } from './territory'
import { containsRegion, type Region, type RegionGroup } from './regions'

export function drawRegionEdges(v: View, shape: Geometry, group: RegionGroup) {
  if (!group.lines.coordinates.length) return
  const night = atlas().night
  const width = clamp(1.18 + (v.z - 3.5) * 0.19, 1, 2.1)
  clipTo(v, shape, () => {
    feature(v, group.lines, '', night ? '#18162dd4' : '#fff3d8bf', width + 1.65)
    feature(v, group.lines, '', night ? '#dbc5ff' : '#503961ef', width)
  })
}

// Anchors are label positions, not cities. If a label collides with a
// capital or a divider, only search inside the same region and polity.
export function drawRegionNames(
  v: View,
  geo: Territory,
  groups: Record<string, RegionGroup>,
  visible: Set<string> | null,
  selected: string,
) {
  const { night, present, drawer } = atlas()
  const small = innerWidth <= 760
  const edge =
    innerWidth -
    (!present && drawer && !small ? Math.min(388, Math.max(325, innerWidth * 0.26)) + 36 : 5)
  const top = present ? 14 : small ? 68 : 82
  const bottom = innerHeight - (present ? 12 : small ? 171 : 200)
  const { ctx, text, z, project } = v
  if (!present) {
    for (const control of document.querySelectorAll('.north, .map-actions, .open-brief, .brief')) {
      const { x, y, width, height } = control.getBoundingClientRect()
      if (width && height) text(x + width / 2, y + height / 2, width, height, true)
    }
  }
  const size = Math.round(clamp(13 + (z - 3) * 1.4, small ? 11 : 12, 19))
  const drawn = new Set<Region>()
  function label(id: string, region: Region, x: number, y: number) {
    const name = region.name
    const gap = name.length <= 2 ? clamp((z - 2) * 1.2, 1, 5) : 0.55
    const w = name.length * (size + gap) - gap
    const h = size + 3
    const dx = Math.min(w * 0.52, 33),
      dy = h + 4
    if (x < -dx || x > edge + dx || y < top - dy || y > bottom + dy) return
    for (const [a, b] of [
      [0, 0],
      [dx * 0.55, 0],
      [-dx * 0.55, 0],
      [0, -dy * 0.55],
      [0, dy * 0.55],
      [0, -dy],
      [0, dy],
      [dx, 0],
      [-dx, 0],
      [dx, -dy],
      [-dx, -dy],
      [-dx, dy],
      [dx, dy],
    ]) {
      const px = x + a,
        py = y + b
      if (px < w / 2 + 4 || px + w / 2 > edge || py < top || py > bottom) continue
      const point = v.m.unproject(px, py)
      if (
        !containsRegion(region, point) ||
        territoryAt(geo, point, visible ?? undefined)?.properties.polityId !== id
      )
        continue
      if (!text(px, py, w, h)) continue
      ctx.save()
      if (selected && selected !== id) ctx.globalAlpha = 0.62
      ink(ctx, name, px, py, size, night ? '#edd6ff' : '#442158', serif, 800, gap)
      ctx.restore()
      drawn.add(region)
      break
    }
  }
  for (const [id, g] of Object.entries(groups)) {
    if (visible && !visible.has(id)) continue
    for (const region of g.regions)
      if (!drawn.has(region)) label(id, region, ...project(region.center))
  }
  // A small viewport may lie wholly inside a province without its anchor.
  // Probe a few visible locations to keep its name available on touchscreens.
  if (z >= 5) {
    const cx = edge / 2,
      cy = (top + bottom) / 2
    for (const u of [1, 0.5, 1.5])
      for (const w of [0, -0.27, 0.27]) {
        const x = cx * u,
          y = cy + (bottom - top) * w
        const p = v.m.unproject(x, y)
        const id = territoryAt(geo, p, visible ?? undefined)?.properties.polityId
        const region = id && groups[id]?.regions.find((r) => containsRegion(r, p))
        if (id && region && !drawn.has(region)) label(id, region, x, y)
      }
  }
}
