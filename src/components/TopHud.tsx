import { showModern, modern, china } from '../modern/model'
import { ModernActions, openFinder } from '../modern/ModernPanel'
import { Globe2 } from 'lucide-react'
import { applies, locateEntry, placeKinds } from '../utils/places'
import { yearLabel } from '../types/dynasty'
import { useEffect, useState } from 'react'
import {
  Sun,
  Moon,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
  Info,
  Layers3,
  Map,
  MapPin,
  Presentation,
  Search,
  Swords,
  X,
} from 'lucide-react'
import { atlas, useAtlasStore as useAtlas, type Panel } from '../store/useAtlasStore'
import { categories, type CampaignCategory } from '../types/campaign'
import type { Layers, Coord } from '../types/map'
import { fetchSearch } from '../utils/dataLoader'
import { HistoricalLayers, CompareFocus } from '../historical/Controls'
import { ChronicleButton } from '../chronicle/Chronicle'
import type { Target } from '../chronicle/query'
const cats = Object.entries(categories) as [CampaignCategory, string][]
export function present() {
  const s = atlas()
  if (s.present) {
    s.set({ present: false, playing: false })
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  } else {
    if (s.campaign && s.progress >= 1) s.go((s.phase + 1) % s.campaign.phases.length)
    else if (s.current && !s.campaign && s.progress >= 1) s.seekYear(0, true)
    s.set({ present: true, panel: null, playing: true, progress: s.progress >= 1 ? 0 : s.progress })
    document.documentElement.requestFullscreen?.().catch(() => {})
  }
  atlas().reset()
}
function show(panel: Panel) {
  const s = atlas()
  if (s.panel === panel) s.set({ panel: null })
  else s.set({ panel, playing: panel === 'layers' ? s.playing : false })
}
export function TopHud() {
  const today = useAtlas((s) => s.modern)
  const returning = useAtlas((s) => s.historyView !== null && !s.historyView.campaign)
  const returnToBattle = useAtlas((s) => !!s.historyView?.campaign)
  const c = useAtlas((s) => s.campaign),
    panel = useAtlas((s) => s.panel)
  return (
    <header>
      <button
        className="brand"
        onClick={() => {
          const s = atlas()
          if (s.modern) modern().select(china)
          else if (s.campaign) s.choose(s.index)
          else s.reset()
        }}
        title="回到全图"
      >
        <img src="/seal.svg" alt="" />
        山河与战图
      </button>
      <div className="sep" />
      <nav>
        <button
          className={!today && !c && panel !== 'campaigns' ? 'active' : ''}
          onClick={() =>
            returning
              ? atlas().backToHistory()
              : c || today
                ? atlas().choose(atlas().index)
                : show('eras')
          }
        >
          {c || returning ? <ArrowLeft /> : <Map />}
          {c || returning ? '返回疆域' : '历代疆域'}
          {!c && !today && <ChevronDown className="down" />}
        </button>
        <button
          className={c || panel === 'campaigns' ? 'active' : ''}
          onClick={() => (returnToBattle ? atlas().backToHistory() : show('campaigns'))}
        >
          {returnToBattle ? <ArrowLeft /> : <Swords />}
          {returnToBattle ? '返回战役' : '战役推演'}
          {!returnToBattle && <ChevronDown className="down" />}
        </button>
        <button
          className={today && panel !== 'campaigns' ? 'active' : ''}
          onClick={() => (today ? modern().select(china, 'admin') : showModern())}
        >
          <Globe2 />
          当代中国
        </button>
      </nav>
      {c && (
        <button className="campaign-title" onClick={() => show('campaigns')}>
          {c.title}
          <small>{c.dateRange}</small>
        </button>
      )}
      {today ? (
        <ModernActions />
      ) : (
        <div className="top-actions">
          <button
            className={'search-button ' + (c ? 'mini' : '')}
            title="搜索地名、时代或战役"
            onClick={() => show('search')}
          >
            <Search />
            <span>搜索地名、战役</span>
            <kbd>/</kbd>
          </button>
          <button
            className={panel === 'layers' ? 'on' : ''}
            title="图层设置"
            onClick={() => show('layers')}
          >
            <Layers3 />
            <span>图层</span>
          </button>
          <button onClick={present} title="全屏演播">
            <Presentation />
            <span>演播</span>
          </button>
          <div className="sep" />
          <button title="图例与使用说明" className="about-btn" onClick={() => show('about')}>
            <Info />
          </button>
        </div>
      )}
    </header>
  )
}
function BattleMenu() {
  const data = useAtlas((s) => s.data),
    category = useAtlas((s) => s.category)
  return (
    <>
      <div className="category">
        {cats.map(([id, n]) => (
          <button
            key={id}
            className={category === id ? 'active' : ''}
            onClick={() => atlas().set({ category: id })}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="choices battle-list">
        {data.campaigns
          .filter((c) => c.category === category)
          .map((c) => (
            <button className="row" key={c.id} onClick={() => atlas().enter(c.id)}>
              <Swords size={17} />
              <div>
                {c.title}
                <small>{c.subtitle}</small>
              </div>
              <time>{c.dateRange}</time>
              <ChevronRight size={15} />
            </button>
          ))}
      </div>
    </>
  )
}
function EraMenu({ compare }: { compare: boolean }) {
  const data = useAtlas((s) => s.data),
    evolution = useAtlas((s) => s.evolution),
    index = useAtlas((s) => s.index)
  return (
    <>
      {compare && <CompareFocus />}
      <div className="era-grid">
        {data.dynasties.map((d, i) => (
          <button
            key={d.id}
            disabled={compare && i === index}
            className={i === index ? 'active' : ''}
            onClick={() => (compare ? atlas().contrast(i) : atlas().choose(i, evolution, 0))}
          >
            <span>{d.name}</span>
            <small>
              {!compare && evolution && d.epochs
                ? d.epochs.length + ' 个节点 · ' + d.periodLabel
                : d.snapshotLabel.split('（')[0]}
            </small>
          </button>
        ))}
      </div>
    </>
  )
}
async function locate(name: string, coord: Coord, detail: string) {
  const s = atlas()
  if (s.campaign) await s.choose(s.index)
  atlas().focus({ name, coord, detail })
}
function SearchBox() {
  const [q, setQ] = useState(''),
    data = useAtlas((s) => s.data),
    term = q.trim().toLowerCase()
  const [full, setFull] = useState<Awaited<ReturnType<typeof fetchSearch>>>()
  const [failed, setFailed] = useState(false)
  const [submitted, submit] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    fetchSearch()
      .then((res) => {
        if (active) setFull(res)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
    }
  }, [])
  const { gazetteer, districts } = full ?? data
  const matches = (...a: string[]) => a.some((x) => x.toLowerCase().includes(term))
  const index = useAtlas((s) => s.index),
    current = useAtlas((s) => s.current)
  const year = current?.year ?? data.dynasties[index].snapshotYear
  const historic = term
    ? data.dynasties
        .flatMap((d, i) => {
          const target = i === index ? year : d.snapshotYear
          return gazetteer
            .filter(
              (p) =>
                p.era === d.id &&
                matches(p.name, p.modern, districts[p.coord.join(',')]?.names.join('') ?? ''),
            )
            .flatMap((p) => {
              const date = applies(p, target)
                ? target
                : d.epochs?.find((e) => applies(p, e.year))?.year
              if (date === undefined) return []
              const priority =
                (i === index && date === year ? 8 : 0) +
                (p.name === term ? 12 : p.name.includes(term) ? 3 : 0)
              return [
                {
                  name: p.name,
                  desc: [
                    d.shortName,
                    yearLabel(date),
                    districts[p.coord.join(',')]?.names.join(' · ') ??
                      (p.name === p.modern ? placeKinds[p.kind] : '今' + p.modern),
                  ].join(' · '),
                  icon: MapPin,
                  priority,
                  point: {
                    name: p.name,
                    coord: p.coord,
                    district: districts[p.coord.join(',')],
                    source: d.shortName + ' · ' + yearLabel(date),
                    origin: { index: i, year: date },
                  },
                  action: () => locateEntry(p, i, date),
                },
              ]
            })
        })
        .sort((a, b) => b.priority - a.priority)
    : []
  const places = data.places.filter((p) => matches(p.name, ...p.aliases))
  const capitals = data.dynasties
    .flatMap((d, index) => d.polities.map((p) => ({ ...p.capital, era: d.name, index })))
    .filter((p) => matches(p.ancientName, p.modernName))
  const campaigns = data.campaigns.filter((c) => matches(c.title, c.subtitle, c.dateRange)),
    ds = data.dynasties.filter((d) => matches(d.name, d.shortName || '', d.snapshotLabel))
  const milestones = data.dynasties
    .flatMap((d, i) => (d.epochs ?? []).map((f, j) => ({ f, i, j, d })))
    .filter(({ f }) => term && matches(yearLabel(f.year), f.title))
  const results: {
    name: string
    desc: string
    action: () => void
    icon: typeof MapPin
    point?: Target
  }[] = [
    ...historic.filter((h) => h.name === term),
    ...milestones.map(({ f, i, j, d }) => ({
      name: f.title,
      desc: d.shortName + ' · ' + yearLabel(f.year),
      icon: Map,
      action: () => atlas().choose(i, false, j, true),
    })),
    ...historic.filter((h) => h.name !== term && h.priority >= 8),
    ...places.map((p) => ({
      name: p.name,
      desc: p.aliases.join(' · '),
      icon: MapPin,
      point: { name: p.name, coord: p.coord, district: districts[p.coord.join(',')] },
      action: () => locate(p.name, p.coord, p.aliases.join(' · ')),
    })),
    ...campaigns.map((c) => ({
      name: c.title,
      desc: c.dateRange,
      icon: Swords,
      action: () => atlas().enter(c.id),
    })),
    ...ds.map((d) => ({
      name: d.name,
      desc: d.snapshotLabel,
      icon: Map,
      action: () => atlas().choose(data.dynasties.indexOf(d)),
    })),
    ...historic.filter((h) => h.priority < 8),
    ...capitals.map((p) => ({
      name: p.ancientName,
      desc: p.era + ' · 今' + p.modernName,
      point: {
        name: p.ancientName,
        coord: p.coord,
        district: districts[p.coord.join(',')],
        source: p.era,
        origin: { index: p.index, year: data.dynasties[p.index].snapshotYear },
      },
      icon: MapPin,
      action: async () => {
        const s = atlas()
        const snapshot = s.data.dynasties[p.index]
        const epoch = snapshot.epochs?.findIndex((e) => e.year === snapshot.snapshotYear) ?? -1
        await s.choose(p.index, false, Math.max(0, epoch), epoch >= 0)
        if (atlas().index === p.index && !atlas().campaign && !atlas().modern)
          atlas().focus({
            name: p.ancientName,
            coord: p.coord,
            modernName: p.modernName,
            kind: 'capital',
          })
      },
    })),
  ]
  useEffect(() => {
    if (submitted === term && (full || failed)) {
      submit(null)
      results[0]?.action()
    }
  }, [submitted, term, full, failed])
  return (
    <>
      <div className="search-field">
        <Search size={19} />
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            submit(null)
            setQ(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) submit(term)
          }}
          placeholder="输入古今地名、朝代或战役名称"
        />
      </div>
      {!term && (
        <div className="suggest">
          {['长安', '奉天', '北平', '徐州', '淮海', '赤壁', '长征'].map((x) => (
            <button key={x} onClick={() => setQ(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      <div className="choices">
        {results.slice(0, term ? 60 : 6).map(({ name, desc, action, icon: Icon, point }, i) => (
          <div key={i} className={point ? 'chronicle-search' : undefined}>
            <button className="row" onClick={action}>
              <Icon size={16} />
              {name}
              <time>{desc}</time>
              <ChevronRight size={14} />
            </button>
            {point && <ChronicleButton compact target={point} />}
          </div>
        ))}
        {!full && <p>{failed ? '跨朝代地名暂未载入，仍可查本期地名。' : '正在载入跨朝代地名…'}</p>}
        {!results.length && full && <p>未找到匹配条目，可尝试简称或今名。</p>}
      </div>
    </>
  )
}
function LayerMenu() {
  const night = useAtlas((s) => s.night),
    density = useAtlas((s) => s.density)
  const l = useAtlas((s) => s.layers),
    c = useAtlas((s) => s.campaign)
  const keys: [keyof Layers, string][] = [
    ['relief', '地形山影'],
    ['rivers', '主要河湖'],
    ['borders', '现代省界与国界'],
    ['names', '古今地名'],
    ['rail', '近代铁路干线'],
    ['grid', '经纬网格'],
    ['legend', '地图图例'],
  ]
  if (!c && atlas().current) keys.unshift(['changes', '本期变化高亮'])
  if (c) {
    if (c.phases.some((p) => p.zones?.length)) keys.unshift(['zones', '战区示意'])
    keys.unshift(['units', '部队番号与阵地'], ['trail', '前期战迹'])
  } else keys.unshift(['labels', '政权名称'], ['capitals', '都城与重镇'], ['battles', '战役标记'])
  return (
    <div className="switches">
      <div className="theme">
        <button className={!night ? 'active' : ''} onClick={() => atlas().set({ night: false })}>
          <Sun size={16} />
          明亮
        </button>
        <button className={night ? 'active' : ''} onClick={() => atlas().set({ night: true })}>
          <Moon size={16} />
          夜色
        </button>
      </div>
      {!c && (
        <div className="density-row">
          地名密度
          <div>
            {(['精简', '标准', '详细'] as const).map((label, i) => (
              <button
                key={label}
                aria-pressed={density === i && l.names}
                onClick={() =>
                  atlas().set({ density: i as 0 | 1 | 2, layers: { ...l, names: true } })
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!c && <HistoricalLayers />}
      {keys.map(([k, n]) => (
        <button
          key={k}
          role="switch"
          aria-checked={l[k]}
          onClick={() => atlas().set({ layers: { ...l, [k]: !l[k] } })}
        >
          {n}
          <span>{l[k] && <Check size={11} />}</span>
        </button>
      ))}
      <button className="mobile-about" onClick={() => show('about')}>
        <Info size={16} />
        图例与使用说明
      </button>
    </div>
  )
}
function Help() {
  return (
    <div className="help">
      <h3>地图操作</h3>
      <p>
        拖拽平移，滚轮或双指缩放。点击疆域或政权名称，可高亮范围并定位到档案中的政权。点击都城可定位。交叉双剑标记可直接进入关联战役。用
        / 搜索，按 ← → 切换年份或阶段，Shift 加方向键切换时代，空格播放或暂停，Esc
        关闭浮层或退出演播。
      </p>
      <h3>疆域演变</h3>
      <p>
        选择「本朝演变」，点击朝代从第一个关键年开始。年份间隔按事件选取，每个节点停留约 4
        秒。金色斜纹标出主线政权相对上一节点增加的范围，蓝色斜纹标出减少的范围。现代部分用现行轮廓定位省级建置变化。切换到「历代总览」可按代表年份跨时代播放。
      </p>
      <h3>历史专题与对比</h3>
      <p>
        紫色细实线为历史一级政区示意。鼠标指向空白处或点击地名，可查看该处的图示分区。各时期制度不同，汉代刺史部、唐代道等也包含监察分区。仅显示有资料的时期和地区，未画线的地方不代表当时没有政区。
      </p>
      <p>
        在「图层」中开启黄河下游、大运河或长城，线路随年份切换。黄河专题会替换底图中的现代下游河段。运河、长城只画代表时期的主要线路，图层面板会提示当期是否有图。专题线为示意，海岸仍用现代轮廓。
      </p>
      <p>
        在「疆域对比」中选另一时代，拖动卷帘对照两幅地图，或用虚线叠加疆域。对比条可选右侧年份。开启「只对比主线政权」可只看两期主线及其属地。再次点击已选政权取消高亮。
      </p>
      <h3>查找地名</h3>
      <p>
        地名随时代和年份切换。圆点代表城邑，菱形标记关隘，方块标记遗址。放大地图或在「图层」中选「详细」可查看更多。打开「地名索引」可按古今名称搜索。点「此地千年变迁」查看同一坐标在不同年份的归属和附近地名，也可进入相关战役。
      </p>
      <h3>战局讲解</h3>
      <p>
        讲解随部队行动逐句高亮，涉及的地图据点会出现金色圆环。点一句停在相应画面，空格继续。点「语音朗读」可用系统中文语音读出讲解。抗战和解放战争可从当前场次开启「整篇连播」，到专题末尾暂停。全屏演播时，讲解显示在画面下方。
      </p>
      <p>
        方位图的小框跟随主图视野。长征和远征军剧本可拖动海拔剖面暂停看图。解放战争全局按时点列出全国总兵力，其余阶段态势条按图中据点计数。
      </p>
      <h3>战场符号</h3>
      <p>
        渐变箭头表示主攻，虚线箭头表示迂回，空心箭头表示撤退。短齿线标出阻击阵地，虚线环标出合围，城镇易手时会出现脉冲。抗战专题中，蓝色与红色同属中国抗战力量，橙色双线代表日军。
      </p>
      <p>
        浅色线保留前期战迹。部分剧本用色块示意战区，斜纹表示根据地。图层中可分别关闭。指向行军箭头可查看部队及指挥信息，点据点可查今天的区划。切到当代地图后，点「返回战役」可回到刚才的进度。
      </p>
      <h3>当代省界</h3>
      <p>
        放大后，紫色实线标识省界。左上角显示图心所在省份，移动指针可对照两侧。点击街道地图中的位置可查该点所在省份。省界经过简化，近界地点仅供参考。
      </p>
      <h3>数据与范围</h3>
      <p>
        历史疆域、战线与行军路径均为示意，代表年份采用时代切片。古今地名归属按坐标与示意范围估算。底图水文、海岸与地形以现代资料为参照。近代铁路按主要节点连线，不表示当时全线通车。现代边界仅供对照，不能代替标准地图。
      </p>
      <p>
        地形取自 Mapzen Terrain Tiles、USGS 和 NOAA，海陆与水系取自 Natural
        Earth，历史图的现代省界参考阿里云 DataV，当代区划参考 AreaCity。完整署名与史料说明见项目
        docs 目录。
      </p>
    </div>
  )
}
const titles = {
  campaigns: '战役推演',
  eras: '历代疆域',
  layers: '地图图层',
  search: '搜索地图',
  compare: '疆域对比',
  about: '图例与使用说明',
}
export function Panels() {
  const panel = useAtlas((s) => s.panel)
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      const s = atlas()
      if (e.key === 'Escape') {
        if (s.present) present()
        else s.set({ panel: null, pin: null, selected: '' })
        return
      }
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.ctrlKey ||
        e.metaKey
      )
        return
      if (s.modern) {
        if (e.key === '/' && !s.panel) {
          e.preventDefault()
          openFinder()
        }
        return
      }
      if (s.present && e.key === '/') return
      if (e.shiftKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !s.campaign) {
        e.preventDefault()
        const n = s.data.dynasties.length
        s.choose((s.index + (e.key === 'ArrowRight' ? 1 : -1) + n) % n, false, 0)
        return
      }
      if (e.key === '/') {
        e.preventDefault()
        show('search')
        return
      }
      if (s.panel) return
      if (e.code === 'Space') {
        e.preventDefault()
        s.play()
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        s.step(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    const change = () => {
      if (!document.fullscreenElement && atlas().present) {
        atlas().set({ present: false, playing: false })
        atlas().reset()
      }
    }
    window.addEventListener('keydown', listener)
    document.addEventListener('fullscreenchange', change)
    return () => {
      window.removeEventListener('keydown', listener)
      document.removeEventListener('fullscreenchange', change)
    }
  }, [])
  if (!panel) return null
  return (
    <div
      className={'backdrop ' + panel}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) show(null)
      }}
    >
      <section className="panel dialog" role="dialog" aria-label={titles[panel]}>
        <div className="dialog-head">
          {panel === 'compare' ? <Columns2 size={19} /> : null}
          {titles[panel]}
          <button className="icon" onClick={() => show(null)} title="关闭">
            <X size={19} />
          </button>
        </div>
        {panel === 'layers' ? (
          <LayerMenu />
        ) : panel === 'search' ? (
          <SearchBox />
        ) : panel === 'campaigns' ? (
          <BattleMenu />
        ) : panel === 'about' ? (
          <Help />
        ) : (
          <EraMenu compare={panel === 'compare'} />
        )}
      </section>
    </div>
  )
}
