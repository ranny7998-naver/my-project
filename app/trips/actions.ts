'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'

import { dropPlaces, movePlace, movePlaceToDay, planTrip, reorderDay } from '@/lib/itinerary/schedule'
import { resolveGoogleMapsLink } from '@/lib/itinerary/resolve-link'
import { checkStays } from '@/lib/itinerary/stays'
import { checkTripLength } from '@/lib/itinerary/trip-length'
import { checkDaySettings } from '@/lib/itinerary/day-settings'
import type { DaySettings, Hotel, HotelVisit, MealSlot, Stay, TripPlace } from '@/lib/itinerary/types'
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

type TripPatch = Partial<Omit<TripRecord, 'id' | 'arrival' | 'departure' | 'settings' | 'hotelVisits'>> & {
  hotel_visits?: HotelVisit[]
}

async function saveTrip(id: string, patch: TripPatch) {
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

// A 숙소 stop changes what fits in a day, so it re-plans like a place change does.
async function saveWithVisits(trip: TripRecord, hotelVisits: HotelVisit[]) {
  const plan = planTrip(toInput({ ...trip, hotelVisits }))
  await saveTrip(trip.id, { hotel_visits: hotelVisits, plan, delays: {} })
}

const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/
const MAX_STAYS = 10

type TripFields = {
  arrival: string
  departure: string
  travelers: Travelers
  stays: Stay[]
  settings: DaySettings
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

  const settings: DaySettings = {
    wake: String(formData.get('wakeAt') ?? ''),
    start: String(formData.get('startAt') ?? ''),
    end: String(formData.get('endAt') ?? ''),
  }
  const settingsError = checkDaySettings(settings)
  if (settingsError) return { error: settingsError }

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

  return { fields: { arrival, departure, travelers, stays, settings } }
}

export async function createTrip(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await requireSignedIn()
  const parsed = await parseTripForm(formData)
  if ('error' in parsed) return parsed
  const { arrival, departure, travelers, stays, settings } = parsed.fields

  const input = { arrival, departure, stays, places: [], meals: {}, settings }
  const { data, error } = await supabase
    .from('trips')
    .insert({
      arrival_at: arrival,
      departure_at: departure,
      stays,
      travelers,
      day_settings: settings,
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
  const { arrival, departure, travelers, stays, settings } = parsed.fields

  const firstDay = arrival.slice(0, 10)
  const lastDay = departure.slice(0, 10)
  const meals = Object.fromEntries(Object.entries(trip.meals).filter(([date]) => date >= firstDay && date <= lastDay))
  // A 숙소 stop stays only while its date is still on the trip and its hotel is still a 숙소.
  const hotelVisits = trip.hotelVisits.filter(
    (v) =>
      v.date >= firstDay &&
      v.date <= lastDay &&
      stays.some((s) => s.hotel.lat === v.hotel.lat && s.hotel.lng === v.hotel.lng)
  )
  const plan = planTrip({ arrival, departure, stays, places: trip.places, meals, settings, hotelVisits })

  const { data, error } = await supabase
    .from('trips')
    .update({
      arrival_at: arrival,
      departure_at: departure,
      stays,
      travelers,
      meals,
      day_settings: settings,
      hotel_visits: hotelVisits,
      plan,
      delays: {},
    })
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

// Moves a place one step within its day. Delays stay with the place, and the
// meals and 숙소 stops are re-slotted by the clock when the timetable is built.
export async function movePlaceInDay(tripId: string, date: string, placeId: string, step: -1 | 1) {
  if (step !== -1 && step !== 1) return
  const { trip } = await loadTrip(tripId)
  const plan = movePlace(trip.plan, date, placeId, step)
  if (plan === trip.plan) return
  await saveTrip(trip.id, { plan })
}

// Saves the order a day was dragged into.
export async function reorderPlaces(tripId: string, date: string, placeIds: string[]) {
  if (!Array.isArray(placeIds) || placeIds.some((id) => typeof id !== 'string')) return
  const { trip } = await loadTrip(tripId)
  const plan = reorderDay(trip.plan, date, placeIds)
  if (plan === trip.plan) return
  await saveTrip(trip.id, { plan })
}

// Moves a place to the end of another day (the `toDate` field). Its on-site delay
// goes with it, since delays are kept per day.
export async function movePlaceToDate(tripId: string, placeId: string, formData: FormData) {
  const toDate = String(formData.get('toDate') ?? '')
  const { trip } = await loadTrip(tripId)
  const plan = movePlaceToDay(trip.plan, placeId, toDate)
  if (plan === trip.plan) return
  const delays = Object.fromEntries(
    Object.entries(trip.delays).map(([date, day]) => [date, Object.fromEntries(Object.entries(day).filter(([key]) => key !== placeId))])
  )
  const carried = Object.values(trip.delays).find((day) => placeId in day)?.[placeId]
  if (carried) delays[toDate] = { ...(delays[toDate] ?? {}), [placeId]: carried }
  await saveTrip(trip.id, { plan, delays })
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/

// Adds one of the trip's 숙소 to the trip. With no date and time it joins the
// chosen places and the planner finds its day and order; with both, it is a
// fixed stop at that time.
export async function addHotelVisit(tripId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { trip } = await loadTrip(tripId)
  const stay = trip.stays[Math.floor(Number(formData.get('stay')))]
  const date = String(formData.get('date') ?? '')
  const at = String(formData.get('at') ?? '')
  const stayMinutes = Math.floor(Number(formData.get('stayMinutes')))
  if (!stay) return { error: '넣을 숙소를 골라 주세요.' }
  if (!Number.isFinite(stayMinutes) || stayMinutes < 10 || stayMinutes > 720) {
    return { error: '머무는 시간은 10분에서 720분 사이로 넣어 주세요.' }
  }
  if (date === '' && at === '') {
    const place: TripPlace = {
      id: `hotel:${crypto.randomUUID()}`,
      name: stay.hotel.name,
      lat: stay.hotel.lat,
      lng: stay.hotel.lng,
      kind: 'other',
      source: 'hotel',
      stayMinutes,
      hoursKnown: true,
    }
    await saveWithPlaces(trip, [...trip.places, place])
    return { ok: true }
  }
  if (date === '' || at === '') return { error: '날짜와 시각을 함께 넣거나, 둘 다 비워 두세요.' }
  if (!LOCAL_DATE.test(date) || date < trip.arrival.slice(0, 10) || date > trip.departure.slice(0, 10)) {
    return { error: '여행 기간 안의 날짜를 골라 주세요.' }
  }
  if (!CLOCK.test(at)) return { error: '숙소에 도착할 시각을 넣어 주세요.' }
  const visit: HotelVisit = { id: `hotel:${crypto.randomUUID()}`, date, hotel: stay.hotel, at, stayMinutes }
  await saveWithVisits(trip, [...trip.hotelVisits, visit])
  return { ok: true }
}

export async function removeHotelVisit(tripId: string, visitId: string) {
  const { trip } = await loadTrip(tripId)
  await saveWithVisits(
    trip,
    trip.hotelVisits.filter((v) => v.id !== visitId)
  )
}
