import { Check, Columns2, Layers } from 'lucide-react'
import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { yearLabel } from '../types/dynasty'
import { useHistoryLayers, routesAt, type Topic } from './model'
import { mainIds } from './territory'
import { regionsFor } from './regions'
import './historical.css'

function FocusSwitch() {
  const { mainOnly, toggle } = useHistoryLayers()
  return (
    <button
      className="history-focus"
      role="switch"
      aria-checked={mainOnly}
      onClick={() => toggle('mainOnly')}
    >
      只对比主线政权
      <span>{mainOnly && <Check size={11} />}</span>
    </button>
  )
}

export function CompareFocus() {
  const index = useAtlas((s) => s.index)
  const compare = useAtlas((s) => s.compare)
  const current = useAtlas((s) => s.current)
  const data = useAtlas((s) => s.data)
  const mainOnly = useHistoryLayers((s) => s.mainOnly)
  const d = data.dynasties[index]
  const ids = mainIds(d, current)
  const name = (current?.polities ?? d.polities).find((p) => ids.has(p.id))?.name
  const other = data.dynasties[compare]
  const reference = useAtlas((s) => s.second?.current)
  const { swipe, toggle } = useHistoryLayers()
  const compareName =
    other && mainOnly
      ? (reference?.polities ?? other.polities).find((p) => mainIds(other, reference).has(p.id))
          ?.name
      : other?.shortName
  return (
    <>
      <div className="compare-options">
        <button aria-pressed={swipe} onClick={() => !swipe && toggle('swipe')}>
          <Columns2 size={16} />
          左右卷帘
        </button>
        <button aria-pressed={!swipe} onClick={() => swipe && toggle('swipe')}>
          <Layers size={16} />
          虚线叠加
        </button>
      </div>
      <p className="compare-note">
        {swipe ? '选择另一时代，拖动分界线对照两幅地图。' : '选择另一时代，以虚线叠加它的疆域。'}
        {mainOnly ? '两期只显示主线及其属地。' : '两期显示各政权。'}
      </p>
      <div className="history-compare switches">
        <FocusSwitch />
        <small>
          当前 · {yearLabel(current?.year ?? d.snapshotYear)} {mainOnly ? name : d.shortName}
        </small>
        {other && (
          <small>
            {swipe ? '右侧' : '虚线'} · {yearLabel(reference?.year ?? other.snapshotYear)}{' '}
            {compareName}
          </small>
        )}
        {compare >= 0 && (
          <button className="history-back" onClick={() => atlas().set({ panel: null })}>
            查看对比
          </button>
        )}
      </div>
    </>
  )
}

const topics: [Topic, string, string][] = [
  ['yellow', '黄河下游', '此期流路不详'],
  ['canal', '大运河', '隋唐汴渠、元明清京杭线'],
  ['wall', '历代长城', '秦、汉、明主要防线'],
]

export function HistoricalLayers() {
  const year = useAtlas((s) => s.current?.year ?? s.data.dynasties[s.index].snapshotYear)
  const dynasty = useAtlas((s) => s.data.dynasties[s.index])
  const other = useAtlas((s) => s.second && s.data.dynasties[s.compare])
  const otherYear = useAtlas((s) => s.second?.current?.year)
  const compare = useAtlas((s) => s.compare >= 0)
  const settings = useHistoryLayers()
  const sheet = regionsFor(dynasty.id, year)
  const example = !sheet && regionsFor(dynasty.id, dynasty.snapshotYear)
  const here = sheet?.title ?? '本期未绘省级分区'
  const there =
    other &&
    settings.swipe &&
    (regionsFor(other.id, otherYear ?? other.snapshotYear)?.title ?? '本期未绘省级分区')
  const slices = routesAt(year)
  return (
    <>
      {compare && <FocusSwitch />}
      <div className="history-heading">
        历史专题 <small>随年份切换 · 示意</small>
      </div>
      <button
        className="history-option regions"
        role="switch"
        aria-checked={settings.regions}
        aria-label="历史一级政区"
        onClick={() => settings.toggle('regions')}
      >
        <div>
          <i />
          历史一级政区
          <small>{there ? '左 · ' + here : here}</small>
          {there && <small>右 · {there}</small>}
          {settings.regions && (
            <small className="route-info">
              {sheet || there
                ? '只标州、道、路、行省等大区，界线仅供示意。'
                : '切换到有资料的年份后自动显示。'}
            </small>
          )}
        </div>
        <span>{settings.regions && <Check size={11} />}</span>
      </button>
      {example && settings.regions && (
        <button
          className="region-example"
          onClick={() => {
            const index = dynasty.epochs?.findIndex((e) => e.year === dynasty.snapshotYear)
            if (index != null && index >= 0) atlas().seekYear(index)
          }}
        >
          查看{yearLabel(dynasty.snapshotYear)} · {example.title}
        </button>
      )}
      {topics.map(([key, title, hint]) => {
        const line = slices.find((f) => f.properties.topic === key)
        const detail = line?.properties.name ?? '本期无图 · ' + hint
        return (
          <button
            key={key}
            className={'history-option ' + key}
            role="switch"
            aria-checked={settings[key]}
            aria-label={title}
            title={line?.properties.caption ?? '本期无图，开启后有资料的年份会自动显示'}
            onClick={() => settings.toggle(key)}
          >
            <div>
              <i />
              {title}
              <small>{detail}</small>
              {settings[key] && (
                <small className="route-info">
                  {line?.properties.caption ?? '切换至有资料的年份后自动显示。'}
                </small>
              )}
            </div>
            <span>{settings[key] && <Check size={11} />}</span>
          </button>
        )
      })}
      <div className="history-heading">基础图层</div>
    </>
  )
}
