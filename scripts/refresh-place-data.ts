// Refreshes the pre-collected Osaka/Kyoto place data in data/places/.
// Sights come from Wikidata (CC0), restaurants from the Geofabrik Kansai
// OpenStreetMap extract (ODbL). Run about once a month:
//
//   bun scripts/refresh-place-data.ts
//
// See docs/decisions/place-data-and-maps.md for why the data is collected
// ahead of time instead of calling a place API per request.
import { createReadStream, createWriteStream, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

// osm-pbf-parser ships no types.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const parseOsmPbf = require('osm-pbf-parser') as () => NodeJS.ReadWriteStream

const USER_AGENT = 'osaka-kyoto-travel-guide/0.1 (place data refresh script)'
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'places')
const PBF_URL = 'https://download.geofabrik.de/asia/japan/kansai-latest.osm.pbf'

const CITIES = {
  osaka: { center: [135.5023, 34.6937], box: { s: 34.6, w: 135.4, n: 34.75, e: 135.58 } },
  kyoto: { center: [135.7681, 35.0116], box: { s: 34.93, w: 135.66, n: 35.08, e: 135.82 } },
} as const
type City = keyof typeof CITIES

// Wikidata classes worth visiting, mapped to the app's place kinds.
const KIND_BY_CLASS: Record<string, string> = {
  Q33506: 'museum', // museum
  Q207694: 'museum', // art museum
  Q43501: 'museum', // zoo
  Q2281788: 'museum', // public aquarium
  Q23413: 'museum', // castle
  Q1144661: 'museum', // Japanese castle
  Q160742: 'temple', // abbey
  Q44539: 'temple', // temple
  Q5393308: 'temple', // Buddhist temple
  Q845945: 'temple', // Shinto shrine
  Q839954: 'temple', // archaeological site
  Q1440300: 'viewpoint', // observation tower
  Q12518: 'viewpoint', // tower
  Q11303: 'viewpoint', // skyscraper
  Q194195: 'theme_park', // amusement park
  Q2416723: 'theme_park', // theme park
  Q22698: 'park', // park
  Q1107656: 'park', // garden
  Q79007: 'district', // street
  Q12284: 'district', // canal
  Q123705: 'district', // neighborhood
  Q5327369: 'district', // shopping district
  Q1133961: 'district', // commercial district
  Q37654: 'district', // market
  Q570116: 'other', // tourist attraction
  Q12280: 'other', // bridge
  Q4989906: 'other', // monument
}
// Things that match a class above through a subclass but are not sightseeing.
const EXCLUDED_CLASSES = ['Q483110', 'Q515', 'Q1637706', 'Q55488', 'Q1248784', 'Q4830453']
const KIND_PRIORITY = ['theme_park', 'museum', 'temple', 'viewpoint', 'park', 'district', 'other']

type Sight = {
  id: string
  name: string
  originalName: string
  lat: number
  lng: number
  kind: string
  city: City
  popularity: number
}

type Restaurant = {
  id: string
  name: string
  originalName: string
  lat: number
  lng: number
  city: City
  cuisine?: string
  hoursKnown: boolean
}

async function fetchSights(city: City): Promise<Sight[]> {
  const [lng, lat] = CITIES[city].center
  const classes = Object.keys(KIND_BY_CLASS).map((q) => `wd:${q}`).join(' ')
  const excluded = EXCLUDED_CLASSES.map((q) => `wd:${q}`).join(' ')
  const query = `
SELECT ?i ?ko ?ja ?en ?s ?c (GROUP_CONCAT(DISTINCT STRAFTER(STR(?cls), "entity/"); separator=" ") AS ?classes) WHERE {
  SERVICE wikibase:around { ?i wdt:P625 ?c. bd:serviceParam wikibase:center "Point(${lng} ${lat})"^^geo:wktLiteral; wikibase:radius "10". }
  VALUES ?cls { ${classes} }
  ?i wdt:P31/wdt:P279? ?cls.
  FILTER NOT EXISTS { VALUES ?ex { ${excluded} } ?i wdt:P31/wdt:P279? ?ex. }
  ?i wikibase:sitelinks ?s. FILTER(?s >= 5)
  OPTIONAL { ?i rdfs:label ?ko FILTER(lang(?ko) = "ko") }
  OPTIONAL { ?i rdfs:label ?ja FILTER(lang(?ja) = "ja") }
  OPTIONAL { ?i rdfs:label ?en FILTER(lang(?en) = "en") }
} GROUP BY ?i ?ko ?ja ?en ?s ?c ORDER BY DESC(?s)`
  const res = await fetch('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ query }),
  })
  if (!res.ok) throw new Error(`Wikidata query for ${city} failed: ${res.status}`)
  const json = (await res.json()) as {
    results: { bindings: Record<string, { value: string } | undefined>[] }
  }
  return json.results.bindings.flatMap((b) => {
    const point = b.c?.value.match(/Point\(([-\d.]+) ([-\d.]+)\)/)
    const original = b.ja?.value ?? b.en?.value
    if (!point || !original) return []
    const kinds = (b.classes?.value ?? '').split(' ').map((q) => KIND_BY_CLASS[q]).filter(Boolean)
    const kind = KIND_PRIORITY.find((k) => kinds.includes(k)) ?? 'other'
    return [
      {
        id: `wd:${b.i!.value.split('/').pop()}`,
        name: b.ko?.value ?? original,
        originalName: original,
        lng: Number(point[1]),
        lat: Number(point[2]),
        kind,
        city,
        popularity: Number(b.s!.value),
      },
    ]
  })
}

async function downloadPbf(): Promise<string> {
  const file = join(tmpdir(), 'kansai-latest.osm.pbf')
  if (existsSync(file) && process.argv.includes('--reuse-download')) return file
  const res = await fetch(PBF_URL, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok || !res.body) throw new Error(`Download failed: ${res.status}`)
  await pipeline(Readable.fromWeb(res.body as import('node:stream/web').ReadableStream), createWriteStream(file))
  return file
}

const FOOD = new Set(['restaurant', 'fast_food'])

async function readRestaurants(file: string): Promise<Restaurant[]> {
  const out: Restaurant[] = []
  await new Promise<void>((resolve, reject) => {
    createReadStream(file)
      .pipe(parseOsmPbf())
      .on('data', (items: { type: string; id: number; lat: number; lon: number; tags?: Record<string, string> }[]) => {
        for (const it of items) {
          if (it.type !== 'node' || !it.tags || !FOOD.has(it.tags.amenity) || !it.tags.name) continue
          const city = (Object.keys(CITIES) as City[]).find((c) => {
            const b = CITIES[c].box
            return it.lat >= b.s && it.lat <= b.n && it.lon >= b.w && it.lon <= b.e
          })
          if (!city) continue
          out.push({
            id: `osm:node/${it.id}`,
            name: it.tags['name:ko'] ?? it.tags.name,
            originalName: it.tags.name,
            lat: Number(it.lat.toFixed(6)),
            lng: Number(it.lon.toFixed(6)),
            city,
            ...(it.tags.cuisine ? { cuisine: it.tags.cuisine } : {}),
            hoursKnown: Boolean(it.tags.opening_hours),
          })
        }
      })
      .on('end', () => resolve())
      .on('error', reject)
  })
  return out.sort((a, b) => a.id.localeCompare(b.id))
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true })
  // An item with several coordinates comes back once per coordinate; keep the first.
  const all = [...(await fetchSights('osaka')), ...(await fetchSights('kyoto'))]
  const sights = all.filter((s, i) => all.findIndex((t) => t.id === s.id) === i)
  console.log(`sights: ${sights.length}`)
  const pbf = await downloadPbf()
  const restaurants = await readRestaurants(pbf)
  console.log(`restaurants: ${restaurants.length}`)
  const refreshedAt = new Date().toISOString().slice(0, 10)
  writeFileSync(join(OUT_DIR, 'sights.json'), JSON.stringify({ refreshedAt, sights }))
  writeFileSync(join(OUT_DIR, 'restaurants.json'), JSON.stringify({ refreshedAt, restaurants }))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
