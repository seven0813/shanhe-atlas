import Situation from './Situation'
import { BattleGuide, MiniGuide } from './BattleGuide'
import PlaceIndex from './PlaceIndex'
import {
  BookOpen,
  ChevronRight,
  ChevronsRight,
  ChevronsLeft,
  Castle,
  ScrollText,
  Swords,
  Flag,
  MapPin,
  Columns2,
} from 'lucide-react'
import { yearLabel } from '../types/dynasty'
import { useEffect, useRef, useState } from 'react'
import { mainIds } from '../historical/territory'
import { useHistoryLayers } from '../historical/model'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { categories, type CampaignScript } from '../types/campaign'
function Archive() {
  const data = useAtlas((s) => s.data),
    index = useAtlas((s) => s.index),
    sel = useAtlas((s) => s.selected)
  const d = data.dynasties[index]
  const current = useAtlas((s) => s.current),
    epoch = useAtlas((s) => s.epoch),
    changes = useAtlas((s) => s.layers.changes)
  const comparing = useAtlas((s) => !!s.second)
  const { mainOnly, toggle } = useHistoryLayers()
  const filter = comparing && mainOnly ? mainIds(d, current) : null
  const polities = (current?.polities ?? d.polities).filter((p) => !filter || filter.has(p.id))
  const previous = d.epochs?.[epoch - 1]
  const focus = polities.find((p) => current?.focusIds.includes(p.id))?.name
  const modern = d.id === 'prc-modern'
  const change = useAtlas((s) => s.change)
  const gain = change?.features.some((f) => f.properties.kind === 'gain')
  const loss = change?.features.some((f) => f.properties.kind === 'loss')
  const [tab, setTab] = useState(() => (atlas().pin?.filter !== undefined ? 1 : 0))
  const selectedRow = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (sel) setTab(0)
  }, [sel])
  useEffect(() => {
    if (sel && tab === 0) selectedRow.current?.scrollIntoView({ block: 'nearest' })
  }, [sel, tab])
  if (!d) return null
  const campaigns = data.campaigns.filter((x) => d.relatedCampaignIds.includes(x.id))
  return (
    <>
      <div className="dhead">
        <div className="eyebrow">
          <BookOpen />
          {current ? (modern ? '区划变迁' : d.shortName + ' · 疆域演变') : '时代档案'}
          <i />
        </div>
        <h1>{current ? current.title : d.name}</h1>
        <div className="subhead">
          {current ? (
            <>
              {yearLabel(current.year)}
              <span className="step-count">
                第 {epoch + 1} / {d.epochs!.length} 期
              </span>
            </>
          ) : (
            d.snapshotLabel.replace('（', '  ·  ').replace('）', '')
          )}
        </div>
      </div>
      <div className="brief-body" key={epoch}>
        {tab !== 1 && <p>{current?.description ?? d.summary}</p>}
        {tab !== 1 && current && previous && current.changePath && (
          <button
            className={'change-toggle ' + (changes ? 'on' : '')}
            title="切换本期变化高亮"
            aria-pressed={changes}
            onClick={() => atlas().set({ layers: { ...atlas().layers, changes: !changes } })}
          >
            <span>
              {modern ? '省级区划调整' : (focus ?? '主线') + ' · 较' + yearLabel(previous.year)}
            </span>
            {modern ? (
              <b>
                <i className="gain" />
                标示
              </b>
            ) : (
              <>
                {gain && (
                  <b>
                    <i className="gain" />
                    新增
                  </b>
                )}
                {loss && (
                  <b>
                    <i className="loss" />
                    减少
                  </b>
                )}
              </>
            )}
          </button>
        )}
        <div className="tabs atlas-tabs">
          {['政权与都城', '地名索引', '大事', ...(campaigns.length ? ['战役'] : [])].map(
            (name, i) => (
              <button
                key={name}
                onClick={() => {
                  setTab(i)
                  if (i !== 0) atlas().set({ playing: false, selected: '' })
                }}
                className={i === tab ? 'active' : ''}
              >
                {name}
              </button>
            ),
          )}
        </div>
        {tab === 0 &&
          polities.map((p) => (
            <button
              className={'polity ' + (sel === p.id ? 'picked' : '')}
              ref={sel === p.id ? selectedRow : null}
              aria-pressed={sel === p.id}
              key={p.id}
              onClick={() => {
                const s = atlas()
                if (sel === p.id) s.reset()
                else {
                  s.set({ selected: p.id })
                  s.focus(
                    {
                      name: p.capital.ancientName,
                      detail: p.name,
                      modernName: p.capital.modernName,
                      kind: 'capital',
                      coord: p.capital.coord,
                    },
                    Math.max(5.25, d.defaultCamera.zoom + 0.7),
                  )
                }
              }}
            >
              <i style={{ background: p.color, borderColor: p.borderColor }} />
              <b>{p.name}</b>
              <span>
                <Castle size={14} />
                {p.capital.ancientName}
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        {tab === 0 && filter && (
          <button className="history-all" onClick={() => toggle('mainOnly')}>
            主线对比中 · 显示全部政权
          </button>
        )}
        {tab === 1 && <PlaceIndex />}
        {tab === 2 && (
          <ul className="facts">
            {current && <p>{d.summary}</p>}
            {d.keyFacts.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {tab === 3 &&
          campaigns.map((x) => (
            <button className="row" key={x.id} onClick={() => atlas().enter(x.id)}>
              <Swords size={16} />
              {x.title}
              <ChevronRight size={15} />
            </button>
          ))}
      </div>
      <div className="drawer-foot">
        <button
          className="outline"
          onClick={() => atlas().set({ panel: 'compare', playing: false })}
        >
          <Columns2 size={16} />
          疆域对比
        </button>
      </div>
    </>
  )
}
function Battle({ c }: { c: CampaignScript }) {
  const phase = useAtlas((s) => s.phase),
    p = c.phases[phase]
  const finished = useAtlas((s) => s.progress >= 1 && !s.playing)
  const changingStrength = c.phases.some((frame) => frame.situation?.some((s) => s.strength))
  const fs = Object.entries(c.factions)
  const total = fs.reduce((sum, [, f]) => sum + (f.strengthNumber || 0), 0)
  const [view, setView] = useState(0)
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [phase])
  return (
    <>
      <div className="dhead">
        <div className="eyebrow">
          <ScrollText />
          战局讲解 · 第 {phase + 1} / {c.phases.length} 阶段
          <i />
        </div>
        <span className="mobile-title">{c.title}</span>
        <h1>{p.title}</h1>
        <div className="subhead">{p.dateLabel}</div>
      </div>
      <div className="brief-body" ref={body}>
        <div className="tabs first">
          {['战局讲解', '阶段战报', '战役始末'].map((t, i) => (
            <button
              key={i}
              className={view === i ? 'active' : ''}
              onClick={() => {
                setView(i)
                if (i !== 0) atlas().set({ playing: false })
              }}
            >
              {t}
            </button>
          ))}
        </div>
        {view !== 2 && <Situation c={c} phase={phase} />}
        {view === 0 ? (
          <BattleGuide c={c} p={p} />
        ) : view === 1 ? (
          <>
            <p>{p.narrative}</p>
            <ul className="facts">
              {p.highlights.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            {finished &&
              p.controlChanges?.map(
                (cc) =>
                  cc.eventNote && (
                    <small key={cc.locationId + cc.triggerAtRatio}>
                      <MapPin size={14} />
                      {cc.eventNote}
                    </small>
                  ),
              )}
          </>
        ) : (
          <>
            <h3>{c.title}</h3>
            <p>{c.summary}</p>
            <h3>
              <Flag size={16} />
              战果与影响
            </h3>
            <p>{c.outcome}</p>
          </>
        )}
        <h3>
          <Swords size={16} />
          {changingStrength ? '参战各方 · 初始兵力' : '参战各方'}
        </h3>
        {!changingStrength && fs.every(([, f]) => f.strengthNumber) && (
          <div className="forces">
            {fs.map(([id, f]) => (
              <i
                key={id}
                style={{ background: f.color, width: (100 * f.strengthNumber!) / total + '%' }}
              />
            ))}
          </div>
        )}
        {fs.map(([id, f]) => (
          <div key={id} className="faction">
            <div>
              <i style={{ background: f.color }} />
              {f.shortName}
              <span>{f.initialStrength}</span>
            </div>
            <p>
              {f.name !== f.shortName ? f.name + ' · ' : ''}
              {f.commanders.join('、')}
            </p>
          </div>
        ))}
        {view !== 2 && phase === c.phases.length - 1 && (
          <>
            <h3>
              <Flag size={16} />
              战果与影响
            </h3>
            <p>{c.outcome}</p>
          </>
        )}
      </div>
      <div className="drawer-foot">
        <button
          className="outline"
          onClick={() => atlas().set({ panel: 'campaigns', category: c.category, playing: false })}
        >
          <Swords size={16} />
          {categories[c.category]} · 战役目录
        </button>
      </div>
    </>
  )
}
export default function BriefingDrawer() {
  const c = useAtlas((s) => s.campaign),
    drawer = useAtlas((s) => s.drawer),
    index = useAtlas((s) => s.index)
  function toggle() {
    const s = atlas()
    s.set({ drawer: !drawer, panel: null })
    if (!s.pin) s.reset()
  }
  if (!drawer)
    return (
      <>
        {c && <MiniGuide c={c} open={toggle} />}
        <button className="open-brief panel" onClick={toggle}>
          <ChevronsLeft size={15} />
          {c ? '战局讲解' : '时代档案'}
        </button>
      </>
    )
  return (
    <aside className={c ? 'brief panel battle-drawer' : 'brief panel'}>
      <button className="fold-archive icon" title="收起面板" onClick={toggle}>
        <ChevronsRight size={19} />
      </button>
      {c ? <Battle c={c} key={c.id} /> : <Archive key={index} />}
    </aside>
  )
}
