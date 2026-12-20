import { ArrowLeft, ArrowRight, MapPin, X } from 'lucide-react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { useProvince } from '../modern/provinces'
import { clearSpot, showModern, useModern } from '../modern/model'
import { yearLabel } from '../types/dynasty'
import { placeKinds } from '../utils/places'
import { ChronicleButton, ChroniclePortal } from '../chronicle/Chronicle'
import { referencePin } from '../chronicle/model'
import { historicalRegion } from './TerritoryLayer'
import { useHistoryLayers } from '../historical/model'

export default function PlaceCard() {
  // The portal remains mounted when a search result or a region opens the timeline without a pin.
  return (
    <>
      <ChroniclePortal />
      <CardContents />
    </>
  )
}

function CardContents() {
  const data = useAtlas((s) => s.data),
    index = useAtlas((s) => s.index),
    current = useAtlas((s) => s.current)
  const today = useAtlas((s) => s.modern),
    pin = useAtlas((s) => s.pin),
    saved = useAtlas((s) => s.historyView)
  const battle = useAtlas((s) => s.campaign)
  const spot = useModern((s) => s.spot)
  const province = useProvince((s) => s.selected)
  const showRegions = useHistoryLayers((s) => s.regions)
  const place = today ? (spot?.historical ? saved?.pin : null) : pin
  const close = (
    <button
      className="close-pin"
      aria-label="关闭标记"
      onClick={() => (today ? clearSpot() : atlas().set({ pin: null }))}
    >
      <X size={15} />
    </button>
  )
  if (!place || (battle && !place.battleSite)) {
    const p = today ? spot : pin
    if (!p) return null
    return (
      <>
        {close}
        <b>{p.name}</b>
        <span>
          {today && spot
            ? [province, spot.kind, spot.coord.map((x) => x.toFixed(5)).join(', ')]
                .filter(Boolean)
                .join(' · ')
            : pin?.detail}
        </span>
        {today && spot && (
          <ChronicleButton target={{ name: p.name, coord: p.coord, source: spot.kind }} />
        )}
      </>
    )
  }
  const d = data.dynasties[index]
  const site = place.battleSite && (battle || saved?.campaign)
  const era = site ? site.title : d.shortName || d.name
  const phase = site ? site.phases[saved?.phase ?? atlas().phase] : null
  const when = phase ? phase.dateLabel : yearLabel(current?.year ?? d.snapshotYear)
  const reference = referencePin(place)
  const district = reference ? reference.reference.district : data.districts[place.coord.join(',')]
  const label = site
    ? ''
    : place.kind === 'capital'
      ? place.detail && place.detail !== era
        ? place.detail
        : '都城与重镇'
      : place.kind
        ? placeKinds[place.kind]
        : ''
  const region = place.kind === 'region'
  const division = !today && !site && showRegions && historicalRegion(place.coord)
  const aliases = place.kind || site ? '' : place.detail
  const uncertain = place.modernName && /争议|待考|推测/.test(place.modernName)
  const note = site
    ? [place.modernName, '按战役标记点匹配，仅供方位参考'].filter(Boolean).join(' · ')
    : (district?.note ??
      (uncertain
        ? place.modernName + '，仅作示意'
        : region
          ? '仅对应区域内的代表点'
          : district?.partial
            ? '暂未匹配到更细的区划'
            : place.kind === 'city' || place.kind === 'capital'
              ? '按图中标记点匹配，城址可能跨区县'
              : '按图中标记点匹配'))
  return (
    <div className="place-card" role="region" aria-label="古今对照">
      {close}
      <div className="place-date">{[era, when, label].filter(Boolean).join(' · ')}</div>
      <b>{place.name}</b>
      {division && <div className="old-names">图示政区 · {division}</div>}
      {reference && (
        <>
          <div className="old-names">图示点归属 · {reference.estimated}</div>
          {reference.nearby && <div className="match-note">当期地名 · {reference.nearby}</div>}
        </>
      )}
      {site && place.detail && place.detail !== place.modernName && (
        <div className="old-names">{place.detail}</div>
      )}
      {aliases && <div className="old-names">{aliases}</div>}
      {reference ? (
        <div className="match-note">
          {district?.names.join(' · ')}　按原坐标定位，名称仅供识别。
        </div>
      ) : district ? (
        <>
          <div className="present-day">
            <MapPin size={15} />
            <strong>{district.names.join(' · ')}</strong>
          </div>
          <div className="match-note">
            {region && !uncertain && place.modernName ? place.modernName + '，' : ''}
            {note}
          </div>
        </>
      ) : (
        <>
          {place.modernName && (
            <div className="present-day">{place.modernName.replace(/^今/, '')}</div>
          )}
          <div className="match-note">
            {district === undefined ? '区划对照暂不可用' : '此处未匹配到当代中国行政区划'}
          </div>
        </>
      )}
      <div className="chronicle-links">
        <ChronicleButton
          target={
            reference?.reference ?? {
              name: place.name,
              coord: place.coord,
              district,
              source: region
                ? '区域代表点'
                : site
                  ? '战役据点'
                  : place.kind
                    ? era + ' · ' + when
                    : undefined,
            }
          }
        />
        {today ? (
          <button className="jump-place" onClick={() => atlas().backToHistory()}>
            <ArrowLeft size={15} />
            返回{era} · {phase ? phase.title : when}
          </button>
        ) : (
          district && (
            <button className="jump-place" onClick={() => showModern(district.code, 'admin', true)}>
              在当代中国查看
              <ArrowRight size={15} />
            </button>
          )
        )}
      </div>
    </div>
  )
}
