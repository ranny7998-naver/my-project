import type {
  DayKind,
  DayTimetable,
  Delays,
  Hotel,
  LatLng,
  LocalDate,
  MealSlot,
  PlaceKind,
  Plan,
  TimetableItem,
  TripInput,
  TripPlace,
} from './types'

// Spec assumptions (docs/specs/osaka-kyoto-itinerary/spec.md, "Assumptions").
const ARRIVAL_BUFFER = 120
const AIRPORT_ARRIVE_BEFORE = 120
const DAY_START = 9 * 60
const DAY_END = 20 * 60
const WAKE_BEFORE_DEPART = 90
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

type DayFrame = { date: LocalDate; kind: DayKind; start: number; cutoff: number; airportLeave?: number }

function dayFrames(trip: TripInput): DayFrame[] {
  const [arrivalDate, arrivalClock] = trip.arrival.split('T')
  const [departureDate, departureClock] = trip.departure.split('T')
  const airportLeave =
    toMinutes(departureClock) - AIRPORT_ARRIVE_BEFORE - AIRPORT_MINUTES[cityOf(trip.hotel)]
  const frames: DayFrame[] = []
  for (let date = arrivalDate; date <= departureDate; date = addDays(date, 1)) {
    const isArrival = date === arrivalDate
    const isDeparture = date === departureDate
    const start = isArrival ? Math.max(DAY_START, toMinutes(arrivalClock) + ARRIVAL_BUFFER) : DAY_START
    if (isDeparture) {
      frames.push({ date, kind: 'departure', start, cutoff: airportLeave, airportLeave })
    } else {
      frames.push({ date, kind: isArrival ? 'arrival' : 'full', start, cutoff: DAY_END })
    }
  }
  return frames
}

type Simulated = { items: TimetableItem[]; fits: boolean }

// Walks one day in order: travel, stay, and a meal slot once the clock passes
// its window. A place fits when it ends by 하루 마감 (and, on the departure
// day, when there is still time to get back to the hotel before leaving).
function simulateDay(
  frame: DayFrame,
  hotel: Hotel,
  places: TripPlace[],
  meals: Partial<Record<MealSlot, TripPlace>>,
  delays: Record<string, number>
): Simulated {
  const items: TimetableItem[] = []
  let clock = frame.start
  let here: LatLng = hotel
  let fits = true
  const done = new Set<MealSlot>()

  const tryMeal = (slot: MealSlot) => {
    const rule = MEALS[slot]
    if (done.has(slot) || clock < rule.from || clock > rule.latestStart) return
    const restaurant = meals[slot]
    const travel = restaurant ? travelMinutes(here, restaurant) : 0
    const stay = rule.minutes + (delays[slot] ?? 0)
    const arrive = clock + travel
    const backToHotel = frame.kind === 'departure' ? travelMinutes(restaurant ?? here, hotel) : 0
    if (arrive + stay + backToHotel > frame.cutoff) return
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

  for (const place of places) {
    tryMeal('lunch')
    tryMeal('dinner')
    const travel = travelMinutes(here, place)
    const stay = stayMinutesOf(place) + (delays[place.id] ?? 0)
    const arrive = clock + travel
    const leave = arrive + stay
    const backToHotel = frame.kind === 'departure' ? travelMinutes(place, hotel) : 0
    const overCutoff = leave + backToHotel > frame.cutoff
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
  return { items, fits }
}

// Greedy nearest-neighbour packing: from the current spot, take the nearest
// remaining place that still fits before 하루 마감.
function packDay(frame: DayFrame, hotel: Hotel, pool: TripPlace[]): TripPlace[] {
  const chosen: TripPlace[] = []
  let here: LatLng = hotel
  while (pool.length > 0) {
    const byDistance = [...pool].sort((a, b) => distanceKm(here, a) - distanceKm(here, b))
    const next = byDistance.find((p) => simulateDay(frame, hotel, [...chosen, p], {}, {}).fits)
    if (!next) break
    chosen.push(next)
    pool.splice(pool.indexOf(next), 1)
    here = next
  }
  return chosen
}

// Places in the city the hotel is not in go together on full days first, so a
// day trip to the other city stays on one date; the rest fill the remaining days.
export function planTrip(trip: TripInput): Plan {
  const frames = dayFrames(trip)
  const hotelCity = cityOf(trip.hotel)
  const away = trip.places.filter((p) => cityOf(p) !== hotelCity)
  const home = trip.places.filter((p) => cityOf(p) === hotelCity)
  const assigned = new Map<LocalDate, TripPlace[]>(frames.map((f) => [f.date, []]))

  for (const frame of frames.filter((f) => f.kind === 'full')) {
    if (away.length === 0) break
    assigned.set(frame.date, packDay(frame, trip.hotel, away))
  }
  // Whatever did not fit on full days joins the hotel-city places for the remaining days.
  const rest = [...home, ...away]
  for (const frame of frames) {
    if (rest.length === 0) break
    if (assigned.get(frame.date)!.length > 0) continue
    assigned.set(frame.date, packDay(frame, trip.hotel, rest))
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
    const { items } = simulateDay(frame, trip.hotel, places, trip.meals[frame.date] ?? {}, delays[frame.date] ?? {})
    const departAt = frame.kind === 'departure' && places.length === 0 ? frame.airportLeave! : frame.start
    return {
      date: frame.date,
      kind: frame.kind,
      wakeAt: frame.kind === 'arrival' ? undefined : formatClock(departAt - WAKE_BEFORE_DEPART),
      departAt: formatClock(departAt),
      cutoff: formatClock(frame.cutoff),
      airportLeaveAt: frame.airportLeave === undefined ? undefined : formatClock(frame.airportLeave),
      items,
    }
  })
}

export function dropPlaces(plan: Plan, date: LocalDate, placeIds: string[]): Plan {
  const drop = new Set(placeIds)
  return {
    days: plan.days.map((d) => (d.date === date ? { ...d, placeIds: d.placeIds.filter((id) => !drop.has(id)) } : d)),
    unplaced: [...plan.unplaced, ...placeIds.filter((id) => !plan.unplaced.includes(id))],
  }
}
