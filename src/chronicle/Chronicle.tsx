import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowUpRight,
  History,
  MapPin,
  Swords,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import { useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { loadJSON } from '../utils/dataLoader'
import { yearLabel } from '../types/dynasty'
import { useChronicle, dismissChronicle, openChronicle, visitYear, visitBattle } from './model'
import { timeline, nearbyBattles, offset, type Chronicle, type Target } from './query'
import './chronicle.css'

export function ChronicleButton({
  target,
  compact = false,
}: {
  target: Target
  compact?: boolean
}) {
  const label = target.name + ' · 此地千年变迁'
  return (
    <button
      className={'chronicle-trigger' + (compact ? ' compact' : '')}
      title={label}
      aria-label={label}
      onClick={() => openChronicle(target)}
    >
      <History size={15} />
      {compact ? '变迁' : '此地千年变迁'}
    </button>
  )
}

export function ChroniclePortal() {
  const target = useChronicle((s) => s.target)
  return target ? createPortal(<Timeline target={target} />, document.body) : null
}

function Timeline({ target }: { target: Target }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const ribbon = useRef<HTMLDivElement>(null)
  function scrollNames(direction: number) {
    const el = ribbon.current
    if (el) el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' })
  }
  const [data, setData] = useState<Chronicle>()
  const [failed, setFailed] = useState(false)
  const [attempt, retry] = useState(0)
  const [wars, showWars] = useState(false)
  const [pending, setPending] = useState(false)
  const catalog = useAtlas((s) => s.data)
  const era = useAtlas((s) => target.origin?.index ?? (s.modern || s.campaign ? -1 : s.index))
  const year = useAtlas(
    (s) => target.origin?.year ?? s.current?.year ?? s.data.dynasties[s.index]?.snapshotYear,
  )
  const results = useMemo(() => {
    if (!data) return
    try {
      const groups = timeline(data, target.coord, catalog.dynasties)
      const names = groups
        .flatMap((group) =>
          group.periods.flatMap((p) => {
            const nearest = p.names[0]
            return nearest
              ? [{ name: nearest.name, km: nearest.km, y: p.years[0], p, era: group.label }]
              : []
          }),
        )
        .sort((a, b) => a.y.year - b.y.year)
      const trail = names.filter((item, i) => !i || names[i - 1].name !== item.name)
      return {
        groups,
        trail,
        battles: nearbyBattles(data, target.coord, catalog.campaigns),
      }
    } catch {
      return null
    }
  }, [data, target, catalog])
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    let active = true
    loadJSON<Chronicle>('/data/catalog/chronicle.json')
      .then((index) => {
        if (active) setData(index)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [attempt])
  function scrollToEra(i: number) {
    list.current
      ?.querySelector<HTMLElement>('[data-era="' + i + '"]')
      ?.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    if (!wars && results && era >= 0) {
      const selected = list.current?.querySelector<HTMLElement>('[aria-current="date"]')
      selected?.closest('.chronicle-period')?.scrollIntoView({ block: 'center' })
    }
  }, [results, wars, era])
  async function follow(action: () => Promise<void>) {
    if (pending) return
    setPending(true)
    try {
      await action()
    } finally {
      dismissChronicle()
    }
  }
  const district = target.district?.names.join(' · ')
  const dates = data?.frames.reduce((n, items) => n + items.length, 0)
  return (
    <dialog
      className="chronicle"
      aria-labelledby="chronicle-title"
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault()
        dismissChronicle()
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        if (e.target === e.currentTarget) dismissChronicle()
      }}
    >
      <div className="chronicle-body">
        <div className="chronicle-header">
          <button
            className="icon chronicle-close"
            aria-label="关闭此地千年变迁"
            onClick={dismissChronicle}
          >
            <X size={19} />
          </button>
          <div className="chronicle-overline">
            <History size={15} />
            此地千年变迁
          </div>
          <h2 id="chronicle-title">{target.name}</h2>
          <div className="chronicle-meta">
            <MapPin size={14} />
            {[
              district,
              target.source,
              target.coord.map((x, i) => x.toFixed(3) + '°' + (i ? 'N' : 'E')).join(' '),
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          {target.district?.note && <div className="chronicle-caution">{target.district.note}</div>}
        </div>
        {results ? (
          <>
            <div className="chronicle-actions">
              <button aria-pressed={!wars} onClick={() => showWars(false)}>
                地名与归属 <small>{dates}</small>
              </button>
              <button aria-pressed={wars} onClick={() => showWars(true)}>
                相关战役 <small>{results.battles.length}</small>
              </button>
              {!wars && (
                <label>
                  跳至朝代
                  <ChevronDown size={13} />
                  <select
                    aria-label="跳至朝代"
                    value=""
                    onChange={(e) => scrollToEra(Number(e.target.value))}
                  >
                    <option disabled value="">
                      跳至朝代
                    </option>
                    {results.groups.map((group, i) => (
                      <option key={group.id} value={i}>
                        {group.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="chronicle-hint">
              {wars
                ? '按 40 公里内的据点关联，每场列最近一处。据点可能是指挥地或出发地。'
                : '按同一坐标估算归属。横轴取各期 20 公里内最近地名，可能属于不同城址。点年份定位。'}
            </div>
            {!wars && results.trail.length > 0 && (
              <div className="name-strip">
                <button aria-label="向前浏览地名" onClick={() => scrollNames(-1)}>
                  <ChevronLeft size={16} />
                </button>
                <div className="name-trail" aria-label="各期最近地名" ref={ribbon}>
                  {results.trail.map(({ name, km, y, p, era }) => (
                    <button
                      key={y.index + '-' + y.epoch}
                      disabled={pending}
                      title={yearLabel(y.year) + ' · ' + offset(km) + ' · 点击定位'}
                      onClick={() => follow(() => visitYear(target, y, p))}
                    >
                      <span>
                        {era} · {yearLabel(y.year)}
                      </span>
                      <b>{name}</b>
                    </button>
                  ))}
                </div>
                <button aria-label="向后浏览地名" onClick={() => scrollNames(1)}>
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
            <div ref={list} key={String(wars)} className="chronicle-list" aria-busy={pending}>
              {wars ? (
                <>
                  {results.battles.map((item) => (
                    <button
                      className="chronicle-war"
                      key={item.id}
                      disabled={pending}
                      onClick={() => follow(() => visitBattle(item))}
                    >
                      <Swords size={18} />
                      <div>
                        <strong>{item.title}</strong>
                        <small>
                          {item.location} · {offset(item.km)}　{item.date}
                        </small>
                      </div>
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                  {!results.battles.length && (
                    <div className="chronicle-empty">附近暂无已收录的战役据点。</div>
                  )}
                </>
              ) : (
                results.groups.map(({ id, label, periods }, i) => (
                  <section className="chronicle-group" data-era={i} key={id}>
                    <h3>{label}</h3>
                    <div>
                      {periods.map((p) => (
                        <div key={p.years[0].year} className="chronicle-period">
                          <strong>
                            <i style={{ background: p.color }} />
                            {p.owner ?? '本期疆域图未覆盖'}
                          </strong>
                          {p.names.length > 0 && (
                            <div className="chronicle-names">
                              {p.names.map((n) => (
                                <div key={n.name}>
                                  {n.name}
                                  <small>
                                    {n.type} · {offset(n.km)}
                                  </small>
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="chronicle-years">
                            {p.years.map((y) => (
                              <button
                                key={y.year}
                                title={y.title + ' · 定位到本点'}
                                disabled={pending}
                                aria-current={i === era && y.year === year ? 'date' : undefined}
                                onClick={() => follow(() => visitYear(target, y, p))}
                              >
                                {yearLabel(y.year)}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="chronicle-empty" role="status">
            {failed ? (
              <>
                资料暂时无法载入。
                <button
                  onClick={() => {
                    setFailed(false)
                    retry(attempt + 1)
                  }}
                >
                  重试
                </button>
              </>
            ) : results === null ? (
              '地名索引已更新，请刷新后再试。'
            ) : (
              '正在比对各时期的版图…'
            )}
          </div>
        )}
      </div>
    </dialog>
  )
}
