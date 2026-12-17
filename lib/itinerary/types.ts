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

export type PlaceSource = 'wikidata' | 'osm' | 'google-link'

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

export type TripInput = {
  arrival: LocalDateTime
  departure: LocalDateTime
  hotel: Hotel
  places: TripPlace[]
  meals: MealChoices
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

export type DayTimetable = {
  date: LocalDate
  kind: DayKind
  wakeAt?: string
  departAt: string
  cutoff: string
  airportLeaveAt?: string
  items: TimetableItem[]
}
