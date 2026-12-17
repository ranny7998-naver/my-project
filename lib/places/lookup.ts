import restaurantData from '@/data/places/restaurants.json'
import sightData from '@/data/places/sights.json'
import type { PlaceKind, TripPlace } from '@/lib/itinerary/types'

// Server-side lookups so a client can only add places that exist in the
// pre-collected data.

export function findSight(id: string): TripPlace | null {
  const s = sightData.sights.find((x) => x.id === id)
  if (!s) return null
  return { id: s.id, name: s.name, lat: s.lat, lng: s.lng, kind: s.kind as PlaceKind, source: 'wikidata', hoursKnown: false }
}

export function findRestaurant(id: string): TripPlace | null {
  const r = restaurantData.restaurants.find((x) => x.id === id)
  if (!r) return null
  return { id: r.id, name: r.name, lat: r.lat, lng: r.lng, kind: 'restaurant', source: 'osm', hoursKnown: r.hoursKnown }
}
