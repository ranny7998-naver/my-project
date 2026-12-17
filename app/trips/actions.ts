'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { dropPlaces, planTrip } from '@/lib/itinerary/schedule'
import { resolveGoogleMapsLink } from '@/lib/itinerary/resolve-link'
import { checkStays } from '@/lib/itinerary/stays'
import { checkTripLength } from '@/lib/itinerary/trip-length'
import type { Hotel, MealSlot, Stay, TripPlace } from '@/lib/itinerary/types'
import { findRestaurant, findSight } from '@/lib/places/lookup'
import { createClient } from '@/lib/supabase/server'
import { AGE_GROUPS, TRIP_COLUMNS, toInput, toRecord, type Travelers, type TripRecord, type TripRow } from '@/lib/trips/record'

export type FormState = { error?: string; ok?: boolean }

const LINK_ERROR = '이 링크에서 장소를 읽지 못했습니다'

async function requireSignedIn() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/auth/login?next=/trips')
  return supabase
}

// Every action re-reads the trip through RLS, so a trip id that is not the
// caller's simply finds nothing.
async function loadTrip(id: string) {
  const supabase = await requireSignedIn()
  const { data } = await supabase.from('trips').select(TRIP_COLUMNS).eq('id', id).maybeSingle()
  if (!data) throw new Error('Trip not found')
  return { supabase, trip: toRecord(data as TripRow) }
}

async function saveTrip(id: string, patch: Partial<Omit<TripRecord, 'id' | 'arrival' | 'departure'>>) {
  const supabase = await requireSignedIn()
  const { data, error } = await supabase.from('trips').update(patch).eq('id', id).select('id')
  if (error || !data?.length) throw new Error(error?.message ?? 'Trip could not be saved')
  revalidatePath(`/trips/${id}`)
}

// Planning edits recompute the day assignment and clear on-site delays.
async function saveWithPlaces(trip: TripRecord, places: TripPlace[]) {
  const plan = planTrip(toInput({ ...trip, places }))
  await saveTrip(trip.id, { places, plan, delays: {} })
}

const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_STAYS = 10

type TripFields = {
  arrival: string
  departure: string
  travelers: Travelers
  stays: Stay[]
}

// A kept 숙소 comes back from the edit form as JSON in a hidden field.
function readHotel(raw: string): Hotel | null {
  try {
    const h = JSON.parse(raw)
    if (typeof h?.name === 'string' && Number.isFinite(h.lat) && Number.isFinite(h.lng)) {
      return { name: h.name, lat: h.lat, lng: h.lng }
    }
  } catch {}
  return null
}

// Reads and validates the fields shared by the create and edit forms.
async function parseTripForm(formData: FormData): Promise<{ error: string } | { fields: TripFields }> {
  const arrival = String(formData.get('arrival') ?? '')
  const departure = String(formData.get('departure') ?? '')
  if (!LOCAL_DATETIME.test(arrival) || !LOCAL_DATETIME.test(departure)) {
    return { error: '도착 일시와 출발 일시를 모두 넣어 주세요.' }
  }
  if (departure <= arrival) return { error: '귀국편 출발 일시는 도착 일시보다 뒤여야 합니다.' }
  const lengthError = checkTripLength(arrival.slice(0, 10), departure.slice(0, 10))
  if (lengthError) return { error: lengthError }

  const travelers = AGE_GROUPS.map(({ value }) => ({
    ageGroup: value,
    count: Math.max(0, Math.min(20, Math.floor(Number(formData.get(`travelers-${value}`)) || 0))),
  })).filter((t) => t.count > 0)
  if (travelers.length === 0) return { error: '인원을 한 명 이상 넣어 주세요.' }

  // Each 숙소 기간 arrives as one row of stayLink / stayHotel / stayCheckIn / stayCheckOut.
  // A blank link keeps the hotel in stayHotel (edit form only).
  // A same-day round trip has no night to sleep; the form hides the 숙소 rows then.
  const sameDay = arrival.slice(0, 10) === departure.slice(0, 10)
  const links = sameDay ? [] : formData.getAll('stayLink').map(String)
  const kept = formData.getAll('stayHotel').map(String)
  const checkIns = formData.getAll('stayCheckIn').map(String)
  const checkOuts = formData.getAll('stayCheckOut').map(String)
  if (links.length > MAX_STAYS) return { error: `숙소는 ${MAX_STAYS}곳까지 넣을 수 있습니다.` }
  if (links.some((_, i) => !LOCAL_DATE.test(checkIns[i] ?? '') || !LOCAL_DATE.test(checkOuts[i] ?? ''))) {
    return { error: '숙소마다 체크인 날짜와 체크아웃 날짜를 넣어 주세요.' }
  }
  const dates = links.map((_, i) => ({ checkIn: checkIns[i], checkOut: checkOuts[i] }))
  const stayError = checkStays(arrival.slice(0, 10), departure.slice(0, 10), dates)
  if (stayError) return { error: stayError }

  const hotels = await Promise.all(
    links.map((link, i) => (link.trim() === '' ? readHotel(kept[i] ?? '') : resolveGoogleMapsLink(link)))
  )
  const unreadable = hotels.findIndex((h) => !h)
  if (unreadable >= 0) {
    return { error: `${unreadable + 1}번째 숙소: ${LINK_ERROR}. 구글맵에서 숙소의 공유 링크를 복사해 넣어 주세요.` }
  }
  const stays: Stay[] = dates
    .map((d, i) => ({ hotel: hotels[i]!, ...d }))
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn))

  return { fields: { arrival, departure, travelers, stays } }
}

export async function createTrip(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await requireSignedIn()
  const parsed = await parseTripForm(formData)
  if ('error' in parsed) return parsed
  const { arrival, departure, travelers, stays } = parsed.fields

  const input = { arrival, departure, stays, places: [], meals: {} }
  const { data, error } = await supabase
    .from('trips')
    .insert({
      arrival_at: arrival,
      departure_at: departure,
      stays,
      travelers,
      plan: planTrip(input),
    })
    .select('id')
    .single()
  if (error || !data) return { error: '여행을 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.' }
  revalidatePath('/trips')
  redirect(`/trips/${data.id}`)
}

// Changing dates, 숙소 or people re-plans the days. The chosen places stay;
// meals outside the new dates and on-site delays are dropped.
export async function updateTrip(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, trip } = await loadTrip(id)
  const parsed = await parseTripForm(formData)
  if ('error' in parsed) return parsed
  const { arrival, departure, travelers, stays } = parsed.fields

  const firstDay = arrival.slice(0, 10)
  const lastDay = departure.slice(0, 10)
  const meals = Object.fromEntries(Object.entries(trip.meals).filter(([date]) => date >= firstDay && date <= lastDay))
  const plan = planTrip({ arrival, departure, stays, places: trip.places, meals })

  const { data, error } = await supabase
    .from('trips')
    .update({ arrival_at: arrival, departure_at: departure, stays, travelers, meals, plan, delays: {} })
    .eq('id', id)
    .select('id')
  if (error || !data?.length) return { error: '여행을 수정하지 못했습니다. 잠시 후 다시 시도해 주세요.' }
  revalidatePath('/trips')
  revalidatePath(`/trips/${id}`)
  return { ok: true }
}

export async function deleteTrip(id: string) {
  const supabase = await requireSignedIn()
  const { data, error } = await supabase.from('trips').delete().eq('id', id).select('id')
  if (error || !data?.length) throw new Error(error?.message ?? 'Trip could not be deleted')
  revalidatePath('/trips')
  redirect('/trips')
}

// Deletes every trip checked in the list (one `tripId` field per trip).
export async function deleteTrips(formData: FormData) {
  const ids = formData.getAll('tripId').map(String).filter(Boolean)
  if (ids.length === 0) return
  const supabase = await requireSignedIn()
  const { data, error } = await supabase.from('trips').delete().in('id', ids).select('id')
  if (error || !data?.length) throw new Error(error?.message ?? 'Trips could not be deleted')
  revalidatePath('/trips')
}

export async function addSight(tripId: string, placeId: string) {
  const { trip } = await loadTrip(tripId)
  const sight = findSight(placeId)
  if (!sight || trip.places.some((p) => p.id === placeId)) return
  await saveWithPlaces(trip, [...trip.places, sight])
}

export async function addLinkedPlace(tripId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { trip } = await loadTrip(tripId)
  const linked = await resolveGoogleMapsLink(String(formData.get('link') ?? ''))
  if (!linked) return { error: LINK_ERROR }
  const id = `gm:${linked.lat.toFixed(6)},${linked.lng.toFixed(6)}`
  if (trip.places.some((p) => p.id === id)) return { error: '이미 고른 장소입니다.' }
  const place: TripPlace = { id, ...linked, kind: 'other', source: 'google-link', hoursKnown: false }
  await saveWithPlaces(trip, [...trip.places, place])
  return { ok: true }
}

export async function removePlace(tripId: string, placeId: string) {
  const { trip } = await loadTrip(tripId)
  await saveWithPlaces(
    trip,
    trip.places.filter((p) => p.id !== placeId)
  )
}

export async function setStay(tripId: string, placeId: string, formData: FormData) {
  const minutes = Math.floor(Number(formData.get('stayMinutes')))
  if (!Number.isFinite(minutes) || minutes < 10 || minutes > 720) return
  const { trip } = await loadTrip(tripId)
  await saveWithPlaces(
    trip,
    trip.places.map((p) => (p.id === placeId ? { ...p, stayMinutes: minutes } : p))
  )
}

export async function chooseMeal(tripId: string, date: string, slot: MealSlot, restaurantId: string | null) {
  const { trip } = await loadTrip(tripId)
  const restaurant = restaurantId ? findRestaurant(restaurantId) : null
  if (restaurantId && !restaurant) return
  const day = { ...(trip.meals[date] ?? {}) }
  if (restaurant) day[slot] = restaurant
  else delete day[slot]
  await saveTrip(trip.id, { meals: { ...trip.meals, [date]: day } })
}

export async function addDelay(tripId: string, date: string, key: string, formData: FormData) {
  const minutes = Math.floor(Number(formData.get('minutes')))
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) return
  const { trip } = await loadTrip(tripId)
  const day = { ...(trip.delays[date] ?? {}) }
  day[key] = (day[key] ?? 0) + minutes
  await saveTrip(trip.id, { delays: { ...trip.delays, [date]: day } })
}

export async function dropOverCutoff(tripId: string, date: string, formData: FormData) {
  const { trip } = await loadTrip(tripId)
  const onDay = new Set(trip.plan.days.find((d) => d.date === date)?.placeIds ?? [])
  const placeIds = formData.getAll('placeId').map(String).filter((id) => onDay.has(id))
  if (placeIds.length === 0) return
  const day = { ...(trip.delays[date] ?? {}) }
  for (const id of placeIds) delete day[id]
  await saveTrip(trip.id, {
    plan: dropPlaces(trip.plan, date, placeIds),
    delays: { ...trip.delays, [date]: day },
  })
}
