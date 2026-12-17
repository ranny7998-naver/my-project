import {
  DEFAULT_DAY_SETTINGS,
  type DayKind,
  type DayTimetable,
  type Delays,
  type Endpoint,
  type Hotel,
  type HotelVisit,
  type LatLng,
  type LocalDate,
  type MealSlot,
  type PlaceKind,
  type Plan,
  type Stay,
  type TimetableItem,
  type TripInput,
  type TripPlace,
} from './types'

// Spec assumptions (docs/specs/osaka-kyoto-itinerary/spec.md, "Assumptions").
// 기상, 출발 and 하루 마감 of a full day come from the trip's DaySettings.
const AIRPORT_EXIT = 60
const AIRPORT_ARRIVE_BEFORE = 120
const WALK_LIMIT_KM = 1.2

const STAY_DEFAULTS: Record<PlaceKind, number> = {
  museum: 120,
  temple: 60,
  viewpoint: 45,
  theme_park: 480,
  park: 60,
  district: 60,
  restaurant: 60,
  other: 60,
}

const MEALS: Record<MealSlot, { from: number; latestStart: number; minutes: number }> = {
  lunch: { from: 11 * 60 + 30, latestStart: 14 * 60, minutes: 60 },
  dinner: { from: 17 * 60 + 30, latestStart: 19 * 60, minutes: 90 },
}

export const CITY_CENTERS = {
  osaka: { lat: 34.6937, lng: 135.5023 },
  kyoto: { lat: 35.0116, lng: 135.7681 },
} as const

export type City = keyof typeof CITY_CENTERS

const AIRPORT_MINUTES: Record<City, number> = { osaka: 75, kyoto: 105 }

export const KANSAI_AIRPORT: Endpoint = { kind: 'airport', name: '간사이공항', lat: 34.432, lng: 135.2304 }

const isAirport = (p: LatLng) => 'kind' in p && p.kind === 'airport'

// Airport legs use the fixed airport–city times from the spec; the straight-line
// estimate does not fit a trip that is mostly an airport express.
export function legMinutes(from: LatLng, to: LatLng): number {
  if (isAirport(from)) return isAirport(to) ? 0 : AIRPORT_MINUTES[cityOf(to)]
  if (isAirport(to)) return AIRPORT_MINUTES[cityOf(from)]
  return travelMinutes(from, to)
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export function travelMinutes(from: LatLng, to: LatLng): number {
  const km = distanceKm(from, to)
  if (km <= WALK_LIMIT_KM) return Math.round((km / 4) * 60)
  return Math.round((km / 20) * 60) + 10
}

export function cityOf(point: LatLng): City {
  return distanceKm(point, CITY_CENTERS.kyoto) < distanceKm(point, CITY_CENTERS.osaka) ? 'kyoto' : 'osaka'
}

export function stayMinutesOf(place: TripPlace): number {
  return place.stayMinutes ?? STAY_DEFAULTS[place.kind]
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const formatClock = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

function addDays(date: LocalDate, n: number): LocalDate {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

type DayFrame = {
  date: LocalDate
  kind: DayKind
  // Minutes between waking up and leaving (출발).
  wakeBefore: number
  visits: HotelVisit[]
  from: Endpoint
  to: Endpoint
  start: number
  // Full days: the last item must end by this time (하루 마감).
  // Departure day: the time to be at the airport.
  cutoff: number
}

const hotelEndpoint = (hotel: Hotel): Endpoint => ({ kind: 'hotel', name: hotel.name, lat: hotel.lat, lng: hotel.lng })

// The hotel slept in on the night of `date`. Stays are checked to cover every
// night before a trip is saved; the nearest stay is a fallback for old data.
function hotelForNight(stays: Stay[], date: LocalDate): Endpoint {
  const stay =
    stays.find((s) => s.checkIn <= date && date < s.checkOut) ??
    (date < stays[0].checkIn ? stays[0] : stays[stays.length - 1])
  return hotelEndpoint(stay.hotel)
}

function dayFrames(trip: TripInput): DayFrame[] {
  const settings = trip.settings ?? DEFAULT_DAY_SETTINGS
  const dayStart = toMinutes(settings.start)
  const dayEnd = toMinutes(settings.end)
  const wakeBefore = Math.max(0, dayStart - toMinutes(settings.wake))
  const [arrivalDate, arrivalClock] = trip.arrival.split('T')
  const [departureDate, departureClock] = trip.departure.split('T')
  const frames: DayFrame[] = []
  for (let date = arrivalDate; date <= departureDate; date = addDays(date, 1)) {
    const isArrival = date === arrivalDate
    const isDeparture = date === departureDate
    const from = isArrival ? KANSAI_AIRPORT : hotelForNight(trip.stays, addDays(date, -1))
    const to = isDeparture ? KANSAI_AIRPORT : hotelForNight(trip.stays, date)
    const start = isArrival ? Math.max(dayStart, toMinutes(arrivalClock) + AIRPORT_EXIT) : dayStart
    const visits = (trip.hotelVisits ?? [])
      .filter((v) => v.date === date)
      .sort((a, b) => toMinutes(a.at) - toMinutes(b.at))
    if (isDeparture) {
      frames.push({
        date,
        kind: 'departure',
        wakeBefore,
        visits,
        from,
        to,
        start,
        cutoff: toMinutes(departureClock) - AIRPORT_ARRIVE_BEFORE,
      })
    } else {
      frames.push({ date, kind: isArrival ? 'arrival' : 'full', wakeBefore, visits, from, to, start, cutoff: dayEnd })
    }
  }
  return frames
}

type Simulated = { items: TimetableItem[]; fits: boolean; end: number; here: LatLng }

// Walks one day in order from 출발지: travel, stay, and a meal slot once the
// clock passes its window. An item fits when it ends by 하루 마감; on the
// departure day, when the airport can still be reached in time from it.
function simulateDay(
  frame: DayFrame,
  places: TripPlace[],
  meals: Partial<Record<MealSlot, TripPlace>>,
  delays: Record<string, number>
): Simulated {
  const items: TimetableItem[] = []
  let clock = frame.start
  let here: LatLng = frame.from
  let fits = true
  // A theme park day is spent inside the park, lunch included.
  const done = new Set<MealSlot>(places.some((p) => p.kind === 'theme_park') ? ['lunch'] : [])
  const late = (leave: number, at: LatLng) =>
    (frame.kind === 'departure' ? leave + legMinutes(at, frame.to) : leave) > frame.cutoff

  const tryMeal = (slot: MealSlot) => {
    const rule = MEALS[slot]
    if (done.has(slot) || clock < rule.from || clock > rule.latestStart) return
    const restaurant = meals[slot]
    const travel = restaurant ? legMinutes(here, restaurant) : 0
    const stay = rule.minutes + (delays[slot] ?? 0)
    const arrive = clock + travel
    if (late(arrive + stay, restaurant ?? here)) return
    done.add(slot)
    items.push({
      type: 'meal',
      key: slot,
      meal: slot,
      restaurant,
      near: here,
      travelMinutes: travel,
      arriveAt: formatClock(arrive),
      leaveAt: formatClock(arrive + stay),
      stayMinutes: stay,
      overCutoff: false,
    })
    clock = arrive + stay
    if (restaurant) here = restaurant
  }

  // A 숙소 visit goes in before the first stop that would start after its time.
  const pending = [...frame.visits]
  const visitHotel = (visit: HotelVisit) => {
    const travel = legMinutes(here, visit.hotel)
    const stay = visit.stayMinutes + (delays[visit.id] ?? 0)
    const arrive = Math.max(clock + travel, toMinutes(visit.at))
    const leave = arrive + stay
    const overCutoff = late(leave, visit.hotel)
    if (overCutoff) fits = false
    items.push({
      type: 'hotel',
      key: visit.id,
      hotel: visit.hotel,
      travelMinutes: travel,
      arriveAt: formatClock(arrive),
      leaveAt: formatClock(leave),
      stayMinutes: stay,
      overCutoff,
    })
    clock = leave
    here = visit.hotel
  }
  const visitsBefore = (nextArrival: number) => {
    while (pending.length > 0 && toMinutes(pending[0].at) <= nextArrival) visitHotel(pending.shift()!)
  }

  for (const place of places) {
    tryMeal('lunch')
    tryMeal('dinner')
    visitsBefore(clock + legMinutes(here, place))
    const travel = legMinutes(here, place)
    const stay = stayMinutesOf(place) + (delays[place.id] ?? 0)
    const arrive = clock + travel
    const leave = arrive + stay
    const overCutoff = late(leave, place)
    if (overCutoff) fits = false
    items.push({
      type: 'place',
      key: place.id,
      place,
      travelMinutes: travel,
      arriveAt: formatClock(arrive),
      leaveAt: formatClock(leave),
      stayMinutes: stay,
      overCutoff,
    })
    clock = leave
    here = place
  }
  if (places.length > 0) {
    tryMeal('lunch')
    tryMeal('dinner')
  }
  visitsBefore(Infinity)
  return { items, fits, end: clock, here }
}

// Greedy nearest-neighbour packing: from 출발지, take the nearest remaining
// place that still fits.
function packDay(frame: DayFrame, pool: TripPlace[]): TripPlace[] {
  const left = [...pool]
  const chosen: TripPlace[] = []
  let here: LatLng = frame.from
  while (left.length > 0) {
    const byDistance = [...left].sort((a, b) => distanceKm(here, a) - distanceKm(here, b))
    const next = byDistance.find((p) => simulateDay(frame, [...chosen, p], {}, {}).fits)
    if (!next) break
    chosen.push(next)
    left.splice(left.indexOf(next), 1)
    here = next
  }
  return chosen
}

const frameCities = (frame: DayFrame) =>
  new Set([frame.from, frame.to].filter((p) => p.kind === 'hotel').map(cityOf))

// Places in a city with no hotel go together on full days first, so a day trip
// there stays on one date. Then each day takes places in the city of its hotels,
// and whatever is left fills any day that is still empty.
export function planTrip(trip: TripInput): Plan {
  const frames = dayFrames(trip)
  const hotelCities = new Set(trip.stays.map((s) => cityOf(s.hotel)))
  const assigned = new Map<LocalDate, TripPlace[]>(frames.map((f) => [f.date, []]))
  let rest = [...trip.places]
  const fill = (frame: DayFrame, pool: TripPlace[]) => {
    const chosen = packDay(frame, pool)
    assigned.set(frame.date, chosen)
    rest = rest.filter((p) => !chosen.includes(p))
  }

  for (const frame of frames.filter((f) => f.kind === 'full')) {
    const away = rest.filter((p) => !hotelCities.has(cityOf(p)))
    if (away.length === 0) break
    fill(frame, away)
  }
  for (const frame of frames) {
    if (assigned.get(frame.date)!.length > 0) continue
    const cities = frameCities(frame)
    fill(frame, rest.filter((p) => cities.has(cityOf(p))))
  }
  for (const frame of frames) {
    if (rest.length === 0) break
    if (assigned.get(frame.date)!.length > 0) continue
    fill(frame, rest)
  }

  return {
    days: frames.map((f) => ({ date: f.date, placeIds: assigned.get(f.date)!.map((p) => p.id) })),
    unplaced: rest.map((p) => p.id),
  }
}

export function buildTimetable(trip: TripInput, plan: Plan, delays: Delays = {}): DayTimetable[] {
  const byId = new Map(trip.places.map((p) => [p.id, p]))
  return dayFrames(trip).map((frame) => {
    const placeIds = plan.days.find((d) => d.date === frame.date)?.placeIds ?? []
    const places = placeIds.map((id) => byId.get(id)).filter((p): p is TripPlace => Boolean(p))
    const day = simulateDay(frame, places, trip.meals[frame.date] ?? {}, delays[frame.date] ?? {})
    // A same-day round trip has no hotel: it starts at the airport and ends there.
    const startsAtAirport = isAirport(frame.from)
    const arriveTravelMinutes = legMinutes(day.here, frame.to)
    // With nothing to visit on the departure day, leave the hotel just in time for the airport.
    const departAt =
      frame.kind === 'departure' && day.items.length === 0 && !startsAtAirport
        ? frame.cutoff - arriveTravelMinutes
        : frame.start
    const end = day.items.length === 0 ? departAt : day.end
    return {
      date: frame.date,
      kind: frame.kind,
      wakeAt: frame.kind === 'arrival' || startsAtAirport ? undefined : formatClock(departAt - frame.wakeBefore),
      from: frame.from,
      departAt: formatClock(departAt),
      to: frame.to,
      arriveTravelMinutes,
      arriveAt: formatClock(end + arriveTravelMinutes),
      cutoff: formatClock(frame.cutoff),
      items: day.items,
    }
  })
}

// Moves one place a step earlier (-1) or later (+1) within its day. Anything
// that cannot move (unknown day or place, already first or last) returns the plan as is.
export function movePlace(plan: Plan, date: LocalDate, placeId: string, step: -1 | 1): Plan {
  const day = plan.days.find((d) => d.date === date)
  const from = day?.placeIds.indexOf(placeId) ?? -1
  const to = from + step
  if (!day || from < 0 || to < 0 || to >= day.placeIds.length) return plan
  const placeIds = [...day.placeIds]
  ;[placeIds[from], placeIds[to]] = [placeIds[to], placeIds[from]]
  return { ...plan, days: plan.days.map((d) => (d === day ? { ...d, placeIds } : d)) }
}

// Sets a day's visiting order at once (drag and drop). The new order must hold
// exactly the places already on that day; otherwise the plan is returned as is.
export function reorderDay(plan: Plan, date: LocalDate, placeIds: string[]): Plan {
  const day = plan.days.find((d) => d.date === date)
  if (!day || placeIds.length !== day.placeIds.length) return plan
  const current = new Set(day.placeIds)
  if (new Set(placeIds).size !== placeIds.length || placeIds.some((id) => !current.has(id))) return plan
  if (placeIds.every((id, i) => id === day.placeIds[i])) return plan
  return { ...plan, days: plan.days.map((d) => (d === day ? { ...d, placeIds } : d)) }
}

// Moves a place to the end of another day. A place waiting in 넣지 못한 장소 can
// be moved onto a day too. Unknown places or days, or the day it is already on, change nothing.
export function movePlaceToDay(plan: Plan, placeId: string, toDate: LocalDate): Plan {
  const target = plan.days.find((d) => d.date === toDate)
  const source = plan.days.find((d) => d.placeIds.includes(placeId))
  const waiting = plan.unplaced.includes(placeId)
  if (!target || target === source || (!source && !waiting)) return plan
  return {
    days: plan.days.map((d) =>
      d === target ? { ...d, placeIds: [...d.placeIds, placeId] } : d === source ? { ...d, placeIds: d.placeIds.filter((id) => id !== placeId) } : d
    ),
    unplaced: plan.unplaced.filter((id) => id !== placeId),
  }
}

export function dropPlaces(plan: Plan, date: LocalDate, placeIds: string[]): Plan {
  const drop = new Set(placeIds)
  return {
    days: plan.days.map((d) => (d.date === date ? { ...d, placeIds: d.placeIds.filter((id) => !drop.has(id)) } : d)),
    unplaced: [...plan.unplaced, ...placeIds.filter((id) => !plan.unplaced.includes(id))],
  }
}
