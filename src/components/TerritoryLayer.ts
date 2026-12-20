import { applies, focusPlace } from '../utils/places'
import { drawPlaces } from './PlaceLayer'
import type { Coord } from '../types/map'
import { mainIds, territoryAt } from '../historical/territory'
import { regionAt, regionsFor } from '../historical/regions'
import { drawRegionEdges, drawRegionNames } from '../historical/regionPaint'
import { useHistoryLayers, routesAt } from '../historical/model'
import { drawRoutes, drawRouteNames, upstream } from '../historical/paint'
import { drawChanges } from './YearChanges'
import { atlas } from '../store/useAtlasStore'
import { dot, feature, ink, serif, trace, type View } from '../utils/canvas'
import { clamp } from '../utils/geoMath'
import type { FeatureCollection } from 'geojson'
import type { PolityInfo } from '../types/dynasty'

export type Overlays = Record<string, FeatureCollection>
const seas: [string, number, number, number][] = [
  ['黄海', 123.8, 34.9, 0],
  ['东海', 125, 28.3, 0],
  ['南海', 115.3, 16.8, 0],
  ['日本海', 134.8, 40, -0.46],
  ['渤海', 119.7, 38.6, 0],
]
const rivers: [string, number, number, number][] = [
  ['黄河', 109.04, 40.98, -0.15],
  ['赤水河', 105.89, 27.56, 0.12],
  ['长江', 117.7, 30.1, -0.48],
  ['珠江', 110.8, 23.85, 0.2],
  ['松花江', 128, 46, 0.1],
  ['淮河', 116.63, 32.3, 0.12],
  ['汉水', 111.96, 32.3, 0.5],
]
function transparency(color: string, alpha: number) {
  return (
    color +
    Math.round(255 * alpha)
      .toString(16)
      .padStart(2, '0')
  )
}
function frame(right: boolean) {
  const s = atlas()
  if (right && s.second)
    return {
      geo: s.second.geo,
      current: s.second.current,
      change: null,
      index: s.compare,
      selected: s.second.selected,
    }
  return { geo: s.geo, current: s.current, change: s.change, index: s.index, selected: s.selected }
}

// A reference-place click opens its own era before looking up its modern district.
async function openReference(open: () => void) {
  const { second, compare, data, choose } = atlas()
  if (!second) return
  const year = second.current?.year
  const epoch = data.dynasties[compare].epochs?.findIndex((e) => e.year === year)
  await choose(compare, false, year != null ? epoch : 0, year != null)
  const s = atlas()
  if (s.index === compare && s.current?.year === year && !s.modern && !s.campaign) open()
}

export function hitTerritory(coord: Coord, right = false): PolityInfo | undefined {
  const { modern, campaign, data, second } = atlas()
  const { geo, current, index } = frame(right)
  if (modern || campaign || !geo) return
  const d = data.dynasties[index]
  const filter = second && useHistoryLayers.getState().mainOnly ? mainIds(d, current) : undefined
  const f = territoryAt(geo, coord, filter)
  if (f) return (current?.polities ?? d.polities).find((p) => p.id === f.properties.polityId)
}

export function historicalRegion(coord: Coord, right = false, polity = hitTerritory(coord, right)) {
  if (!polity || !useHistoryLayers.getState().regions) return
  const { current, index } = frame(right)
  const d = atlas().data.dynasties[index]
  return regionAt(regionsFor(d.id, current?.year ?? d.snapshotYear), polity.id, coord)
}

function highlight(id: string, right = false) {
  const s = atlas()
  if (right && s.second) {
    const selected = s.second.selected === id ? '' : id
    s.set({ second: { ...s.second, selected }, playing: false, pin: null })
    return
  }
  const selected = s.selected === id ? '' : id
  s.set({ selected, pin: null, playing: false, drawer: !!selected || s.drawer })
}

export function pickTerritory(coord: Coord, right = false): boolean {
  const p = hitTerritory(coord, right)
  if (!p) return false
  highlight(p.id, right)
  return true
}

function marker(v: View, p: PolityInfo, right: boolean) {
  const { ctx, project, hits, text } = v,
    [x, y] = project(p.capital.coord)
  const name = p.capital.ancientName.split('（')[0]
  if (x < -140 || x > innerWidth + 140 || y < 0 || y > innerHeight) return
  const size = innerWidth <= 760 ? 12 : 15,
    w = name.length * size + 8
  text(x, y, 15, 15, true)
  const loc = [
    [x + w / 2 + 12, y],
    [x - w / 2 - 12, y],
    [x, y + 22],
    [x, y - 22],
  ].find(([a, b]) => text(a, b, w, size + 3))
  ctx.save()
  ctx.shadowColor = '#0f0b07'
  ctx.shadowBlur = 5
  dot(ctx, [x, y], 8, '#231913', '#f7d08d', 1.2)
  ctx.fillStyle = '#ffe5a6'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 2.65 : 6,
      a = (i * Math.PI) / 5
    ctx.lineTo(x + r * Math.sin(a), y - r * Math.cos(a))
  }
  ctx.fill()
  ctx.restore()
  if (loc) ink(ctx, name, loc[0], loc[1], size, '#ffe6aa', serif, 700, 0.6)
  const open = () =>
    atlas().focus({
      name: p.capital.ancientName,
      coord: p.capital.coord,
      detail: p.name,
      modernName: p.capital.modernName,
      kind: 'capital',
    })
  const click = right ? () => openReference(open) : open
  const hint = p.name + ' · ' + p.capital.ancientName + '（今' + p.capital.modernName + '）'
  hits.push({ x, y, w: 22, h: 22, click, hint })
  if (loc) hits.push({ x: loc[0], y: loc[1], w, h: 22, click, hint })
}
export function renderAtlas(v: View, o: Overlays, right = false) {
  const { ctx, z, project, text, hits } = v
  const { night, data, second, layers: l, campaign } = atlas()
  const { index, geo, current, change, selected } = frame(right)
  const d = data.dynasties[index]
  if (!d) return
  const settings = useHistoryLayers.getState()
  const regions =
    !campaign && settings.regions ? regionsFor(d.id, current?.year ?? d.snapshotYear) : undefined
  const focus = second && settings.mainOnly
  const ids = focus ? mainIds(d, current) : null
  const compareIds = focus ? mainIds(data.dynasties[atlas().compare], second?.current) : null
  const lines = campaign
    ? []
    : routesAt(current?.year ?? d.snapshotYear).filter((r) => settings[r.properties.topic])
  const polities = (current?.polities ?? d.polities).filter((p) => !ids || ids.has(p.id)),
    polity = (id: string) => polities.find((p) => p.id === id)
  if (!l.relief) {
    ctx.fillStyle = night ? '#101d27' : '#a3c7d0'
    ctx.fillRect(0, 0, innerWidth, innerHeight)
    o.land?.features.forEach((f) =>
      feature(v, f.geometry, night ? '#2e2c25' : '#efe5ca', night ? '#564e40' : '#b3a581', 0.6),
    )
  }
  if (l.grid) {
    const step = z > 7 ? 1 : z > 5 ? 2 : 5
    ctx.lineWidth = 0.7
    ctx.strokeStyle = night ? 'rgba(207,217,205,.095)' : 'rgba(90,81,64,.12)'
    ctx.beginPath()
    for (let i = 0; i < 180; i += step) {
      const [x, y] = project([i, i - 80])
      ctx.moveTo(x, 0)
      ctx.lineTo(x, innerHeight)
      ctx.moveTo(0, y)
      ctx.lineTo(innerWidth, y)
    }
    ctx.stroke()
  }
  if (!campaign && geo) {
    for (const f of geo.features) {
      const p = polity(f.properties.polityId)
      if (!p) continue
      const picked = p.id === selected,
        opacity = selected ? (picked ? 0.58 : 0.19) : 0.43
      feature(
        v,
        f.geometry,
        transparency(p.color, opacity),
        night ? '#16161399' : '#fff0c984',
        night ? 3.2 : 3.6,
      )
      const group = regions?.groups[p.id]
      if (group) drawRegionEdges(v, f.geometry, group)
    }
    for (const f of geo.features) {
      const p = polity(f.properties.polityId)
      if (!p) continue
      feature(
        v,
        f.geometry,
        '',
        p.id === selected
          ? night
            ? '#ffe7a4'
            : '#70281d'
          : transparency(night ? p.borderColor : p.color, 0.96),
        p.id === selected ? 2.6 : 1.32,
      )
    }
    if (l.changes && change) drawChanges(v, change)
    if (second && !settings.swipe)
      for (const f of second.geo.features) {
        if (compareIds && !compareIds.has(f.properties.polityId)) continue
        feature(
          v,
          f.geometry,
          night ? '#f4e5bd19' : '#fff0c821',
          night ? '#fae9bc' : '#694b22',
          2,
          [7, 5],
        )
      }
  }
  if (l.rivers)
    drawWater(
      v,
      o,
      lines.some((r) => r.properties.topic === 'yellow'),
    )
  if (l.borders) {
    for (const k of ['borders', 'china_modern_provinces'])
      o[k]?.features.forEach((f) => {
        feature(
          v,
          f.geometry,
          '',
          night ? (f.properties?.name === '' ? '#d3c29e' : '#eee5c799') : '#544536b8',
          f.properties?.name === '' ? 1.5 : 0.95,
          [4, 3],
        )
      })
  }
  if (l.rail) {
    o.railways_1937_1948?.features.forEach((f) => {
      feature(v, f.geometry, '', '#171620', 3.65)
      feature(v, f.geometry, '', '#d8cfb9', 1.8, [5, 5])
    })
  }
  if (!campaign && geo) {
    drawRoutes(v, lines)
    const count = polities.length
    const density = (count >= 6 ? 0.71 : 1) * (innerWidth <= 760 ? 0.74 : 1)
    const split =
      second && settings.swipe
        ? document.querySelector('.swipe-line')?.getBoundingClientRect().left
        : undefined
    if (l.labels)
      for (const f of geo.features) {
        const { polityId, labelCoord } = f.properties,
          p = polity(polityId)
        if (!labelCoord || !p) continue
        const [anchorX, anchorY] = project(labelCoord)
        const name = p.name.replace(/（.*?）/g, '')
        const size = Math.round(
          clamp(
            (p.role === 'primary' ? 37 : p.role === 'neighbor' ? 24 : 30) *
              (name.length > 5 ? 0.57 : name.length > 3 ? 0.8 : 1) *
              density *
              (regions?.groups[p.id] ? 0.8 : 1) *
              clamp(1 + (z - 3.8) * 0.12, 0.8, 1.3),
            13,
            44,
          ),
        )
        const gap = size * (name.length > 3 ? 0.19 : 0.44)
        const labelWidth = name.length * (size + gap) - gap
        let x = anchorX
        if (split != null) {
          const safe = 9 + labelWidth / 2
          x = right ? Math.max(x, split + safe) : Math.min(x, split - safe)
          if (Math.abs(x - anchorX) > labelWidth + 30) continue
        }
        const y = [0, -1, 1, -1.8, 1.8]
          .map((n) => anchorY + n * (size * 0.7 + 12))
          .find((py) => {
            if (
              l.capitals &&
              polities.some((other) => {
                const [a, b] = project(other.capital.coord)
                return Math.abs(a - x) < labelWidth * 0.5 + 10 && Math.abs(b - py) < size * 0.55 + 9
              })
            )
              return false
            if (
              x !== anchorX &&
              territoryAt(geo, v.m.unproject(x, py))?.properties.polityId !== p.id
            )
              return false
            return text(x, py, labelWidth, size * 1.05)
          })
        if (y === undefined) continue
        ctx.save()
        if (selected && selected !== p.id) ctx.globalAlpha = 0.58
        const tones: Record<string, string> = {
          '#B93A32': '#6d221d',
          '#3B6291': '#1b3958',
          '#C68B39': '#644010',
          '#3D7A6E': '#183e34',
          '#7C4D79': '#4b2b47',
        }
        ink(
          ctx,
          name,
          x,
          y,
          size,
          night ? '#ffedd3' : tones[p.color.toUpperCase()] || '#38291b',
          serif,
          800,
          gap,
        )
        ctx.restore()
        hits.push({
          x,
          y,
          w: name.length * (size + gap),
          h: size + 8,
          hint: name + ' · ' + p.capital.ancientName,
          click: () => highlight(p.id, right),
        })
      }
    if (l.capitals) polities.forEach((p) => marker(v, p, right))
    if (l.battles && !(current && d.id === 'prc-modern'))
      for (const id of d.relatedCampaignIds) {
        const c = data.campaigns.find((x) => x.id === id)
        if (!c) continue
        let [x, y] = project(c.locationCoord)
        const pos = [
          [x, y],
          [x + 24, y - 14],
          [x - 24, y + 14],
          [x + 24, y + 14],
          [x - 24, y - 14],
        ].find(([a, b]) => text(a, b, 23, 23))
        if (!pos) continue
        ;[x, y] = pos
        dot(ctx, [x, y], 12, '#4b241c', '#efb878', 1.2)
        ctx.save()
        ctx.translate(x, y)
        ctx.strokeStyle = '#ffda97'
        ctx.lineWidth = 1.8
        for (const a of [-1, 1]) {
          trace(ctx, [
            [a * 5, -5],
            [-a * 5, 5],
          ])
          ctx.stroke()
          trace(ctx, [
            [-a * 5, 1],
            [-a, 5],
          ])
          ctx.stroke()
        }
        ctx.restore()
        hits.push({
          x,
          y,
          w: 26,
          h: 26,
          hint: c.title + ' · 点击推演',
          click: () => atlas().enter(id),
        })
      }
    if (regions) drawRegionNames(v, geo, regions.groups, ids, selected)
    drawRouteNames(v, lines)
    if (l.names) {
      if (right && second) {
        const year = current?.year ?? d.snapshotYear
        const points = second.gazetteer
          .filter((p) => applies(p, year))
          .sort((a, b) => a.rank - b.rank)
        drawPlaces(v, polities, points, (p) => openReference(() => focusPlace(p)), current)
      } else drawPlaces(v, polities)
    }
  }
  if (l.names && l.borders && !campaign)
    for (const f of o.china_modern_provinces?.features || []) {
      const p = f.properties
      if (!p?.center) continue
      const [x, y] = project(p.center)
      if (text(x, y, p.name.length * 12, 16)) ink(ctx, p.name, x, y, 12, '#d1ceb9', serif, 500, 1)
    }
  if (l.names) {
    for (const [str, lng, lat, a] of [...seas, ...(l.rivers ? rivers : [])]) {
      const [x, y] = project([lng, lat]),
        sea = str.includes('海')
      if (str === '赤水河' && z < 6) continue
      if (
        y > innerHeight - (atlas().present ? 40 : 204) ||
        x < 22 ||
        x > innerWidth - 22 ||
        (!sea && z < 3.35) ||
        !text(x, y, sea ? 38 : 53, sea ? 72 : 26)
      )
        continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(a)
      if (sea) {
        ;[...str].forEach((s, i) => ink(ctx, s, 0, (i - 0.5) * 33, 17, '#7794a3', serif, 500))
      } else ink(ctx, str, 0, 0, 13, '#a5c3ce', serif, 500, 5)
      ctx.restore()
    }
  }
}

export function drawWater(v: View, o: Overlays, historicalRiver = false) {
  const { z } = v
  const { night } = atlas()
  o.lakes?.features.forEach((f) =>
    feature(
      v,
      f.geometry,
      night ? '#264353cc' : '#8fbac8',
      night ? '#77989c77' : '#537f91aa',
      0.65,
    ),
  )
  for (const f of o.rivers_major?.features || []) {
    const r = f.properties?.rank
    if (z < (f.properties?.minZoom ?? 0)) continue
    if ((r >= 6 && z < 5) || (r >= 8 && z < 6.3)) continue
    const river =
      historicalRiver && f.properties?.name === 'Huang' ? upstream(f.geometry) : f.geometry
    if (!river) continue
    const w =
      clamp(0.8 + (z - 3) * 0.27, 0.7, 2.7) * (r === 1 ? 1.8 : r === 2 ? 1.15 : r >= 6 ? 0.62 : 0.8)
    if (r < 3) feature(v, river, '', night ? '#142a389e' : '#f9ecd688', w + 0.9, [], true)
    feature(
      v,
      river,
      '',
      night
        ? r === 1
          ? '#7ea6b9df'
          : r === 2
            ? '#658fa5cb'
            : '#6381968f'
        : r === 1
          ? '#467f9c'
          : r === 2
            ? '#4c849ec9'
            : '#628fa690',
      w,
      [],
      true,
    )
  }
}
