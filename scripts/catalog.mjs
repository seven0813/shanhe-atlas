// Keep full source files available for editing. Ship compact per-era slices for browsing.
import { chronicle } from './chronicle.mjs'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const base = new URL('../public/data/', import.meta.url)
const read = (file) => JSON.parse(readFileSync(new URL(file, base), 'utf8'))
export function splitCatalog() {
  const manifest = read('manifest.json')
  const names = read('gazetteer.json')
  const districts = read('modern/ancient.json')
  const lookup = (points) =>
    Object.fromEntries(
      points.map(({ coord }) => {
        const key = coord.join(',')
        if (!(key in districts))
          throw new Error('区划对照缺少坐标 ' + key + '，请运行 npm run link-places')
        return [key, districts[key]]
      }),
    )
  const files = {}
  const dynasties = manifest.dynasties.map((d) => {
    const gazetteer = names.filter((p) => p.era === d.id)
    const capitals = [d, ...d.epochs].flatMap((e) => e.polities.map((p) => p.capital))
    files[d.id + '.json'] = {
      epochs: d.epochs,
      gazetteer,
      districts: lookup([...gazetteer, ...capitals, ...manifest.places]),
    }
    const epochs = d.epochs.map(
      ({ year, title, shortTitle, focusIds, geojsonPath, changePath }) => ({
        year,
        title,
        shortTitle,
        focusIds,
        geojsonPath,
        changePath,
      }),
    )
    return { ...d, epochs }
  })
  files['chronicle.json'] = chronicle(manifest)
  files['index.json'] = { ...manifest, dynasties }
  files['battle-sites.json'] = lookup(
    manifest.campaigns.flatMap((c) => read(c.path.slice('/data/'.length)).keyLocations),
  )
  return files
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  mkdirSync(new URL('catalog/', base), { recursive: true })
  for (const [path, data] of Object.entries(splitCatalog()))
    writeFileSync(new URL('catalog/' + path, base), JSON.stringify(data) + '\n')
}
