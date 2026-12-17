// Local Japan time, written as "YYYY-MM-DDTHH:mm" (no zone; always Asia/Tokyo).
export type LocalDateTime = string
// "YYYY-MM-DD"
export type LocalDate = string

export type LatLng = { lat: number; lng: number }

export type PlaceKind =
  | 'museum'
  | 'temple'
  | 'viewpoint'
  | 'theme_park'
  | 'park'
  | 'district'
  | 'restaurant'
  | 'other'

export type PlaceSource = 'wikidata' | 'osm' | 'google-link' | 'hotel'

export type TripPlace = LatLng & {
  id: string
  name: string
  kind: PlaceKind
  source: PlaceSource
  // Set when the user changed 머무는 시간; otherwise the kind default applies.
  stayMinutes?: number
  // False when opening hours are missing or uncertain ("방문 전 확인 필요").
  hoursKnown: boolean
}

export type Hotel = LatLng & { name: string }

// One 숙소 기간: the hotel slept in from the night of checkIn until the morning of checkOut.
export type Stay = { hotel: Hotel; checkIn: LocalDate; checkOut: LocalDate }

// Where a day starts (출발지) or ends (도착지): Kansai Airport or a hotel.
export type Endpoint = LatLng & { kind: 'airport' | 'hotel'; name: string }

export type AgeGroup = 'infant' | 'child' | 'teen' | 'adult' | 'senior'

export type MealSlot = 'lunch' | 'dinner'

export type MealChoices = Record<LocalDate, Partial<Record<MealSlot, TripPlace>>>

// The persisted day assignment. Planning edits recompute it; on-site changes
// (delays, dropping a place that ran past 하루 마감) only edit it.
export type Plan = {
  days: { date: LocalDate; placeIds: string[] }[]
  unplaced: string[]
}

// Extra minutes added to an item's stay, keyed by date then item key
// (a place id, or "lunch" / "dinner").
export type Delays = Record<LocalDate, Record<string, number>>

// The clock times a full day follows, "HH:mm". 기상 must be before 출발, and 출발 before 하루 마감.
export type DaySettings = { wake: string; start: string; end: string }

export const DEFAULT_DAY_SETTINGS: DaySettings = { wake: '07:30', start: '09:00', end: '20:00' }

// A stop at a 숙소 during the day (e.g. to rest or drop luggage), at a time the user chose.
export type HotelVisit = {
  id: string
  date: LocalDate
  hotel: Hotel
  // "HH:mm": the time to be there. Earlier arrival waits; running late shows the real time.
  at: string
  stayMinutes: number
}

export type TripInput = {
  arrival: LocalDateTime
  departure: LocalDateTime
  stays: Stay[]
  places: TripPlace[]
  meals: MealChoices
  // Defaults apply when missing.
  settings?: DaySettings
  hotelVisits?: HotelVisit[]
}

export type DayKind = 'arrival' | 'full' | 'departure'

export type TimetableItem =
  | {
      type: 'place'
      key: string
      place: TripPlace
      travelMinutes: number
      arriveAt: string // "HH:mm"
      leaveAt: string
      stayMinutes: number
      overCutoff: boolean
    }
  | {
      type: 'meal'
      key: MealSlot
      meal: MealSlot
      restaurant?: TripPlace
      near: LatLng
      travelMinutes: number
      arriveAt: string
      leaveAt: string
      stayMinutes: number
      overCutoff: boolean
    }
  | {
      type: 'hotel'
      key: string
      hotel: Hotel
      travelMinutes: number
      arriveAt: string
      leaveAt: string
      stayMinutes: number
      overCutoff: boolean
    }

export type DayTimetable = {
  date: LocalDate
  kind: DayKind
  wakeAt?: string
  from: Endpoint
  departAt: string
  to: Endpoint
  // Travel from the last stop to 도착지, and the time of arrival there.
  arriveTravelMinutes: number
  arriveAt: string
  // 하루 마감; on the departure day, the time to be at the airport.
  cutoff: string
  items: TimetableItem[]
}
