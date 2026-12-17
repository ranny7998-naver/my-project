import { isGoogleMapsHost, isShortLink, parseGoogleMapsUrl, type LinkedPlace } from './google-maps'

type FetchLike = (url: string, init: RequestInit) => Promise<Pick<Response, 'status' | 'headers'>>

const MAX_HOPS = 5

// Share text often carries a title before the link, so take the first URL.
function firstUrl(input: string): URL | null {
  const match = input.match(/https?:\/\/\S+/)
  if (!match) return null
  try {
    return new URL(match[0])
  } catch {
    return null
  }
}

// Expands a Google Maps share link by following redirects by hand, and only
// while every hop stays on a Google Maps host.
export async function resolveGoogleMapsLink(
  input: string,
  fetchImpl: FetchLike = fetch
): Promise<LinkedPlace | null> {
  let url = firstUrl(input)
  for (let hop = 0; url && hop <= MAX_HOPS; hop++) {
    if (url.hostname === 'consent.google.com') {
      const next = url.searchParams.get('continue')
      url = next ? firstUrl(next) : null
      continue
    }
    if (!isGoogleMapsHost(url.hostname)) return null
    const parsed = parseGoogleMapsUrl(url.toString())
    if (parsed) return parsed
    if (!isShortLink(url) && hop > 0) return null

    let location: string | null
    try {
      const res = await fetchImpl(url.toString(), {
        redirect: 'manual',
        signal: AbortSignal.timeout(8000),
      })
      location = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null
    } catch {
      return null
    }
    if (!location) return null
    url = new URL(location, url)
  }
  return null
}
