import restaurantData from '@/data/places/restaurants.json'
import sightData from '@/data/places/sights.json'
import { distanceKm } from '@/lib/itinerary/schedule'
import type { LatLng, PlaceKind, TripPlace } from '@/lib/itinerary/types'

// Recommendations read only the pre-collected data in data/places/
// (refreshed by scripts/refresh-place-data.ts); no place API is called.

export type RecommendedPlace = TripPlace & { originalName: string; distanceKm?: number }
export type Area = 'nearby' | 'osaka' | 'kyoto'

const NEARBY_KM = 3
const CITY_LIMIT = 40

const sights: RecommendedPlace[] = sightData.sights.map((s) => ({
  id: s.id,
  name: s.name,
  originalName: s.originalName,
  lat: s.lat,
  lng: s.lng,
  kind: s.kind as PlaceKind,
  source: 'wikidata',
  // Wikidata has no opening hours.
  hoursKnown: false,
}))
const popularity = new Map(sightData.sights.map((s) => [s.id, s.popularity]))
const cityOfSight = new Map(sightData.sights.map((s) => [s.id, s.city]))

export const placeDataRefreshedAt = sightData.refreshedAt

// Distances are from the nearest of the given hotels; "nearby" takes one hotel.
export function recommendSights(area: Area, hotels: LatLng[]): RecommendedPlace[] {
  const withDistance = sights.map((s) => ({ ...s, distanceKm: Math.min(...hotels.map((h) => distanceKm(h, s))) }))
  const pool =
    area === 'nearby'
      ? withDistance.filter((s) => s.distanceKm <= NEARBY_KM)
      : withDistance.filter((s) => cityOfSight.get(s.id) === area)
  const ranked = pool.sort((a, b) => popularity.get(b.id)! - popularity.get(a.id)!)
  return area === 'nearby' ? ranked : ranked.slice(0, CITY_LIMIT)
}

export function restaurantsNear(point: LatLng, limit = 5): RecommendedPlace[] {
  return restaurantData.restaurants
    .map((r) => ({ r, d: distanceKm(point, r) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)
    .map(({ r, d }) => ({
      id: r.id,
      name: r.name,
      originalName: r.originalName,
      lat: r.lat,
      lng: r.lng,
      kind: 'restaurant' as const,
      source: 'osm' as const,
      hoursKnown: r.hoursKnown,
      distanceKm: d,
    }))
}
