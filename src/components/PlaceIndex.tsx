import { atlas, useAtlasStore as useAtlas } from '../store/useAtlasStore'
import { useState } from 'react'
import { MapPin, Search } from 'lucide-react'
import { currentEntries, focusPlace, placeKinds } from '../utils/places'

export default function PlaceIndex() {
  const [q, setQ] = useState(() => atlas().pin?.filter ?? '')
  const districts = useAtlas((s) => s.data.districts)
  const selected = useAtlas((s) => s.pin)
  const all = currentEntries()
  const found = all.filter((p) =>
    [p.name, p.modern, placeKinds[p.kind], districts[p.coord.join(',')]?.names.join('') ?? ''].some(
      (n) => n.includes(q.trim()),
    ),
  )
  return (
    <div className="places">
      <div className="place-filter">
        <Search size={15} />
        <input
          placeholder="古名、今省市区县或关隘"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing && found.length)
              focusPlace(found[0], q)
          }}
        />
        <span>{found.length} 处</span>
      </div>
      <div className="index-items">
        {found.map((p, i) => (
          <button
            key={i}
            className="row"
            aria-pressed={selected?.name === p.name && selected.coord === p.coord}
            onClick={() => focusPlace(p, q)}
          >
            <MapPin size={14} />
            <b>{p.name}</b>
            <time>
              {districts[p.coord.join(',')]?.names.join(' · ') ??
                (p.name === p.modern ? placeKinds[p.kind] : '今' + p.modern)}
            </time>
          </button>
        ))}
      </div>
      {!found.length && <p>本期未收录这个名称。按 / 可以查找其他时代。</p>}
    </div>
  )
}
