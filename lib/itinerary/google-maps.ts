import type { LatLng } from './types'

export type LinkedPlace = LatLng & { name: string }

const SHORT_LINK_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl'])

export function isGoogleMapsHost(hostname: string): boolean {
  return (
    SHORT_LINK_HOSTS.has(hostname) ||
    /^(www\.|maps\.)?google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(hostname)
  )
}

export function isShortLink(url: URL): boolean {
  return SHORT_LINK_HOSTS.has(url.hostname)
}

const COORD = '(-?\\d{1,3}\\.\\d+)'

function coordsFrom(text: string, pattern: RegExp): LatLng | null {
  const m = text.match(pattern)
  if (!m) return null
  const lat = Number(m[1])
  const lng = Number(m[2])
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

function decodeSegment(s: string): string {
  const spaced = s.replace(/\+/g, ' ')
  try {
    return decodeURIComponent(spaced).trim()
  } catch {
    return spaced.trim()
  }
}

// Reads the place name and pin from an expanded Google Maps URL. The format is
// not an official API, so anything unexpected returns null.
export function parseGoogleMapsUrl(raw: string): LinkedPlace | null {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (!isGoogleMapsHost(url.hostname) || isShortLink(url)) return null

  const path = url.pathname
  const pin =
    coordsFrom(path, new RegExp(`!3d${COORD}!4d${COORD}`)) ??
    coordsFrom(path, new RegExp(`@${COORD},${COORD}`))
  const placeName = path.match(/\/maps\/place\/([^/]+)/)?.[1]

  const q = url.searchParams.get('q') ?? url.searchParams.get('query')
  const qCoords = q ? coordsFrom(q, new RegExp(`^${COORD},\\s*${COORD}$`)) : null
  const ll = url.searchParams.get('ll')
  const llCoords = ll ? coordsFrom(ll, new RegExp(`^${COORD},${COORD}$`)) : null

  const coords = pin ?? llCoords ?? qCoords
  const name = placeName ? decodeSegment(placeName) : q && !qCoords ? q.trim() : null
  if (!coords || !name) return null
  return { name, ...coords }
}

export function directionsUrl(from: LatLng, to: LatLng): string {
  const url = new URL('https://www.google.com/maps/dir/')
  url.searchParams.set('api', '1')
  url.searchParams.set('origin', `${from.lat},${from.lng}`)
  url.searchParams.set('destination', `${to.lat},${to.lng}`)
  url.searchParams.set('travelmode', 'transit')
  return url.toString()
}
