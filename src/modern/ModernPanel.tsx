import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpLeft,
  ChevronRight,
  ChevronsRight,
  ChevronsLeft,
  ExternalLink,
  Globe2,
  Landmark,
  Layers3,
  Map as MapIcon,
  MapPin,
  Moon,
  Mountain,
  Route,
  Search,
  Sun,
  TrainFront,
  X,
} from 'lucide-react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import {
  byCode,
  townKind,
  townSpot,
  clearSpot,
  children,
  pathTo,
  address,
  china,
  kindName,
  landforms,
  towns,
  modern,
  useModern,
  modeName,
  fitModern,
  shortName,
  type Area,
  type Spot,
  type Mode,
} from './model'
import { useProvince } from './provinces'
import { retryStreet } from './streets'
import './modern.css'
import { ChronicleButton } from '../chronicle/Chronicle'

const modes = [
  ['admin', MapIcon],
  ['terrain', Mountain],
  ['transport', TrainFront],
  ['street', Route],
] as const
function toggle(open: boolean) {
  atlas().set({ drawer: open })
  if (innerWidth > 760 && modern().mode !== 'street') fitModern(380)
}
export function openFinder() {
  if (!atlas().drawer) toggle(true)
  requestAnimationFrame(() =>
    document.querySelector<HTMLInputElement>('.today-filter input')?.focus(),
  )
}
export function ModernActions() {
  const night = useAtlas((s) => s.night)
  return (
    <div className="top-actions today-actions">
      <button onClick={openFinder} title="查找地区或地点">
        <Search />
        <span>查找地点</span>
      </button>
      <button
        onClick={() => atlas().set({ night: !night })}
        title={night ? '切换明亮' : '切换夜色'}
      >
        {night ? <Sun /> : <Moon />}
        <span>{night ? '明亮' : '夜色'}</span>
      </button>
    </div>
  )
}
function toAmap(name: string, a: Area) {
  return (
    'https://uri.amap.com/search?' +
    new URLSearchParams({
      keyword: name,
      city: a.code,
      view: 'map',
      src: 'shanhe',
      callnative: '0',
    })
  )
}
function searchData(q: string, local: Spot[], current: string) {
  const term = q.replace(/\s+/g, '')
  if (!term) return null
  const areas = [...byCode.values()].filter(
    (a) =>
      a.code !== china &&
      (a.name.includes(term) ||
        a.code === term ||
        (term.length >= 4 &&
          address(a.code)
            .replace(/[ ·省市]/g, '')
            .includes(term.replace(/[省市]/g, '')))),
  )
  const score = (a: Area) =>
    Number(a.code === term || shortName(a.name) === term || a.name === term) * 20 +
    Number(a.parent === current) * 5 +
    Number(a.name.startsWith(term))
  areas.sort((a, b) => score(b) - score(a))
  const townList: { a: Area; n: string }[] = []
  const examine = (a: Area) => {
    for (const n of towns.get(a.code) ?? [])
      if (n.includes(term) && townList.length < 35) townList.push({ a, n })
  }
  if (term.length >= 2) {
    examine(byCode.get(current)!)
    for (const [code] of towns) {
      if (townList.length >= 35) break
      if (current !== code) examine(byCode.get(code)!)
    }
  }
  return {
    areas: areas.slice(0, 40),
    spots: local.filter((p) => p.name.includes(term)).slice(0, 35),
    land: landforms.filter((p) => p.name.includes(term)),
    townList,
  }
}
function regionTarget(a: Area) {
  return {
    name: a.name,
    coord: a.center,
    source: '区划代表点',
    district: {
      code: a.code,
      names: pathTo(a.code)
        .slice(1)
        .map((p) => p.name),
    },
  }
}
function AreaRow({ a, full = false }: { a: Area; full?: boolean }) {
  return (
    <button
      className={'region-row' + (full ? ' full' : '')}
      onClick={() => modern().select(a.code)}
      title={address(a.code)}
    >
      <span>
        {a.name}
        {full && <small>{address(a.parent) || '中国'}</small>}
      </span>
      <ChevronRight size={13} />
    </button>
  )
}
function SpotRow({ p }: { p: Spot }) {
  return (
    <button className="region-row full" onClick={() => modern().locate(p)}>
      <MapPin size={14} />
      <span>{p.name}</span>
      <small>{p.kind}</small>
    </button>
  )
}
function TownRow({ a, n, full = false }: { a: Area; n: string; full?: boolean }) {
  const spot = townSpot(a.code, n)
  const label = (
    <span>
      {n}
      {full && (
        <small>
          {address(a.code)} · {spot ? '图上定位' : '高德搜索'}
        </small>
      )}
    </span>
  )
  const cls = 'region-row' + (full ? ' full' : '')
  return spot ? (
    <button
      className={cls}
      onClick={() => modern().select(a.code, 'admin', spot)}
      title="在本地图查看参考位置"
    >
      {label}
      <MapPin size={13} />
    </button>
  ) : (
    <a
      className={cls}
      title="在高德地图搜索"
      href={toAmap(address(a.code).replaceAll(' · ', '') + n, a)}
      rel="noreferrer"
      target="_blank"
    >
      {label}
      <ExternalLink size={12} />
    </a>
  )
}
function SearchResults({ q, area }: { q: string; area: Area }) {
  const list = useModern((s) => s.nearby)
  const results = useMemo(() => searchData(q, list, area.code), [q, area.code, list])
  if (!results) return null
  const { areas, spots, land, townList } = results
  return (
    <>
      {spots.map((p) => (
        <SpotRow key={p.name} p={p} />
      ))}
      {areas.map((a) => (
        <div className="chronicle-search" key={a.code}>
          <AreaRow a={a} full />
          <ChronicleButton compact target={regionTarget(a)} />
        </div>
      ))}
      {land.map((p) => (
        <button
          className="region-row full"
          key={p.name}
          onClick={() => {
            if (modern().mode !== 'terrain') modern().switchMode('terrain')
            modern().locate({ name: p.name, kind: kindName[p.kind], coord: p.coord })
          }}
        >
          <Mountain size={15} />
          {p.name}
          <small>{kindName[p.kind]}</small>
        </button>
      ))}
      {!!townList.length && <h3>街道与乡镇</h3>}
      {townList.map(({ a, n }) => (
        <TownRow key={a.code + n} a={a} n={n} full />
      ))}
      {!(areas.length + spots.length + land.length + townList.length) && (
        <p className="today-note">
          本地目录和当前街道视野没有匹配项。可尝试区县全称，或在高德地图中检索。
        </p>
      )}
      <a className="amap" href={toAmap(q, area)} rel="noreferrer" target="_blank">
        在高德地图搜索「{q}」<ExternalLink size={13} />
      </a>
    </>
  )
}
function AreaList({ area, mode }: { area: Area; mode: Mode }) {
  const group = children.get(area.code) ?? [],
    list = towns.get(area.code) ?? []
  const root = area.code === china
  const nearby = useModern((s) => s.nearby),
    spot = useModern((s) => s.spot),
    status = useModern((s) => s.status)
  if (mode === 'street') {
    const pos = spot?.coord ?? area.center
    const mark =
      'https://uri.amap.com/marker?' +
      new URLSearchParams({
        name: spot?.name ?? area.name,
        position: pos.join(','),
        coordinate: 'wgs84',
        src: 'shanhe',
        callnative: '0',
      })
    return (
      <>
        <a className="amap" href={mark} rel="noreferrer" target="_blank">
          {spot ? spot.name : '在高德地图查看此区域'}
          <ExternalLink size={14} />
        </a>
        <h3>
          当前视野 · 道路与地点 <small>{nearby.length}</small>
        </h3>
        {!nearby.length && status === 'unavailable' && (
          <p className="today-note">当前未能联网，可返回行政区划查看本地区的街道乡镇目录。</p>
        )}
        {!nearby.length && status === 'ready' && (
          <p className="today-note">放大查看街巷、车站和建筑。点击地图上的名称或位置可以标记。</p>
        )}
        {nearby.map((p) => (
          <SpotRow key={p.name} p={p} />
        ))}
      </>
    )
  }
  return (
    <>
      {!root && (
        <button className="outline go-street" onClick={() => modern().switchMode('street')}>
          <Route size={16} />
          {spot?.historical
            ? '查看标记周边街道'
            : spot?.kind === townKind
              ? '查看' + spot.name + '周边'
              : '查看街道与地点'}{' '}
          <small>联网</small>
        </button>
      )}
      <h3>
        {root ? '省级行政区' : group.length ? '下辖地区' : '街道与乡镇'}
        <small>{group.length || list.length || ''}</small>
      </h3>
      {root ? (
        <div className="provinces">
          {group.map((a) => (
            <button key={a.code} title={a.name} onClick={() => modern().select(a.code)}>
              {shortName(a.name)}
            </button>
          ))}
        </div>
      ) : group.length ? (
        <div className="region-list">
          {group.map((a) => (
            <AreaRow key={a.code} a={a} />
          ))}
        </div>
      ) : list.length ? (
        <>
          <p className="today-note">
            {list.some((n) => townSpot(area.code, n))
              ? '点击名称查看参考位置。带外链图标的条目可在高德地图中搜索。'
              : '本区暂无离线乡镇点位。点击名称可在高德地图中搜索。'}
          </p>
          <div className="region-list">
            {list.map((n) => (
              <TownRow key={n} a={area} n={n} />
            ))}
          </div>
        </>
      ) : (
        <p className="today-note">本地区暂无更细的离线区划，进入街道地图可继续放大。</p>
      )}
    </>
  )
}
function RegionPanel() {
  const ready = useModern((s) => s.ready),
    code = useModern((s) => s.active),
    q = useModern((s) => s.query),
    mode = useModern((s) => s.mode)
  const drawer = useAtlas((s) => s.drawer)
  const a = byCode.get(code)!
  const currentSpot = useModern((s) => s.spot)
  if (!drawer)
    return (
      <button className="open-brief panel" onClick={() => toggle(true)}>
        <ChevronsLeft size={15} />
        {mode === 'street' ? '附近地点' : '地区目录'}
      </button>
    )
  const coord = (currentSpot?.coord ?? a.center).map(Math.abs)
  return (
    <aside className="brief panel today-drawer">
      <button title="收起目录" className="fold-archive icon" onClick={() => toggle(false)}>
        <ChevronsRight size={18} />
      </button>
      <div className="dhead">
        <div className="eyebrow">
          <Globe2 />
          {modeName[mode]}
          <i />
        </div>
        <h1>{code === china ? '中国地图' : a.name}</h1>
        <div className="subhead">
          {code === china ? (
            '全国 · 省市区县分级浏览'
          ) : (
            <>
              {coord[0].toFixed(3)}° E　{coord[1].toFixed(3)}° N
            </>
          )}
        </div>
      </div>
      <div className="today-filter">
        <Search size={16} />
        <input
          aria-label="查找地区和地点"
          value={q}
          placeholder={mode === 'street' ? '搜索当前视野的道路、地点' : '省、市、区县、乡镇或地名'}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              useModern.setState({ query: '' })
              e.currentTarget.blur()
            }
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && q.trim())
              document.querySelector<HTMLButtonElement>('.today-list .region-row:not(a)')?.click()
          }}
          onChange={(e) => useModern.setState({ query: e.target.value })}
        />
        {q && (
          <button aria-label="清空查找" onClick={() => useModern.setState({ query: '' })}>
            <X size={15} />
          </button>
        )}
      </div>
      <div className="today-list" key={code + mode + q}>
        {!ready ? (
          <p className="today-note">正在载入地理资料…</p>
        ) : q.trim() ? (
          <SearchResults q={q} area={a} />
        ) : (
          <>
            {a.code !== china && <ChronicleButton target={regionTarget(a)} />}
            <AreaList area={a} mode={mode} />
          </>
        )}
      </div>
      {code !== china && (
        <div className="drawer-foot">
          <button
            className="outline"
            onClick={() =>
              mode === 'street' ? modern().switchMode('admin') : modern().select(a.parent)
            }
          >
            <ArrowUpLeft size={16} />
            返回
            {mode === 'street' ? a.name : a.parent === china ? '全国' : byCode.get(a.parent)?.name}
          </button>
        </div>
      )}
    </aside>
  )
}
function ProvinceKey() {
  const { visible, center, hover } = useProvince()
  if (!visible) return null
  return (
    <div className="province-key panel" role="group" aria-label="省界与位置">
      <b>
        <i />
        省界
      </b>
      <span>
        图心 <strong>{center || '—'}</strong>
      </span>
      {hover && (
        <span>
          指针 <strong>{hover}</strong>
        </span>
      )}
    </div>
  )
}
function Switches() {
  const [shown, setShown] = useState(false)
  const s = useModern()
  const list: [
    keyof Pick<typeof s, 'labels' | 'rivers' | 'provinceBorders' | 'borders' | 'roads' | 'rail'>,
    string,
  ][] = [
    ['labels', '地名标注'],
    ['provinceBorders', '省界与省名'],
  ]
  if (s.mode !== 'street') list.push(['borders', '市县界'], ['rivers', '河流湖泊'])
  if (s.mode === 'transport') list.push(['roads', '公路'], ['rail', '铁路'])
  return (
    <div className="today-switches">
      <button title="当代图层" aria-expanded={shown} onClick={() => setShown(!shown)}>
        <Layers3 size={17} />
        <span>图层</span>
      </button>
      {shown && (
        <div className="panel today-toggles">
          {list.map(([k, n]) => (
            <label key={k}>
              <input
                type="checkbox"
                checked={s[k]}
                onChange={() => useModern.setState({ [k]: !s[k] })}
              />
              {n}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
export default function ModernPanel() {
  const code = useModern((s) => s.active),
    mode = useModern((s) => s.mode),
    status = useModern((s) => s.status),
    warning = useModern((s) => s.warning)
  const chain = pathTo(code)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || atlas().panel || e.target instanceof HTMLInputElement) return
      if (modern().spot) clearSpot()
      else if (mode === 'street') modern().switchMode('admin')
      else if (chain.length > 1) modern().select(chain[chain.length - 2].code)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [mode, code])
  return (
    <>
      <div className="today-location">
        <div className="crumbs panel">
          {chain.map((a, i) => (
            <button key={a.code} onClick={() => modern().select(a.code)}>
              {i !== 0 && <ChevronRight size={13} />}
              {i === 0 ? (
                <>
                  <Landmark size={15} />
                  全国
                </>
              ) : (
                a.name
              )}
            </button>
          ))}
        </div>
        <ProvinceKey />
      </div>
      <RegionPanel />
      <div className="mode-bar panel">
        {modes.map(([k, Icon]) => (
          <button
            key={k}
            title={k === 'street' ? '联网查看街道地图' : modeName[k]}
            aria-pressed={mode === k}
            onClick={() => modern().switchMode(k)}
          >
            <Icon size={17} />
            {modeName[k]}
            {k === 'street' && <small>在线</small>}
          </button>
        ))}
        <Switches />
      </div>
      {mode === 'street' ? (
        <div className="street-credit">
          <a href="https://openfreemap.org" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>{' '}
          ·{' '}
          <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">
            © OpenMapTiles
          </a>{' '}
          ·{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            © OpenStreetMap 贡献者
          </a>
        </div>
      ) : mode === 'transport' ? (
        <div className="traffic-key panel">
          <i />
          高速及一级公路 <b />
          铁路 <small>线路示意</small>
        </div>
      ) : null}
      {warning && <div className="today-status panel">{warning}</div>}
      {mode === 'street' && status !== 'ready' && status !== 'off' && (
        <div className="today-status panel">
          {status === 'overview' ? (
            '放大地图查看道路与地点'
          ) : status === 'loading' ? (
            '正在载入街道…'
          ) : (
            <>
              {status === 'partial' ? '部分街道未载入' : '街道图暂不可用，已显示本地底图'}
              <button onClick={retryStreet}>重试</button>
              {status === 'unavailable' && (
                <button onClick={() => modern().switchMode('admin')}>返回区划</button>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
