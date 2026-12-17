import type {
  AgeGroup,
  DaySettings,
  Delays,
  HotelVisit,
  LocalDateTime,
  MealChoices,
  Plan,
  Stay,
  TripInput,
  TripPlace,
} from '@/lib/itinerary/types'

export type Travelers = { ageGroup: AgeGroup; count: number }[]

export type TripRecord = {
  id: string
  arrival: LocalDateTime
  departure: LocalDateTime
  stays: Stay[]
  travelers: Travelers
  places: TripPlace[]
  meals: MealChoices
  plan: Plan
  delays: Delays
  settings: DaySettings
  hotelVisits: HotelVisit[]
}

export const TRIP_COLUMNS =
  'id, arrival_at, departure_at, stays, travelers, places, meals, plan, delays, day_settings, hotel_visits'

export type TripRow = {
  id: string
  arrival_at: string
  departure_at: string
  stays: Stay[]
  travelers: Travelers
  places: TripPlace[]
  meals: MealChoices
  plan: Plan
  delays: Delays
  day_settings: DaySettings
  hotel_visits: HotelVisit[]
}

export function toRecord(row: TripRow): TripRecord {
  return {
    id: row.id,
    // Postgres returns "2027-01-10T15:00:00"; the app works in minutes.
    arrival: row.arrival_at.slice(0, 16),
    departure: row.departure_at.slice(0, 16),
    stays: row.stays,
    travelers: row.travelers,
    places: row.places,
    meals: row.meals,
    plan: row.plan,
    delays: row.delays,
    settings: row.day_settings,
    hotelVisits: row.hotel_visits,
  }
}

export function toInput(record: TripRecord): TripInput {
  return {
    arrival: record.arrival,
    departure: record.departure,
    stays: record.stays,
    places: record.places,
    meals: record.meals,
    settings: record.settings,
    hotelVisits: record.hotelVisits,
  }
}

// The trip's title: its first hotel, and how many more follow.
export function describeStays(stays: Stay[]): string {
  if (stays.length === 0) return '당일 귀국 여행'
  return stays.length > 1 ? `${stays[0].hotel.name} 외 ${stays.length - 1}곳` : stays[0].hotel.name
}

export const AGE_GROUPS: { value: AgeGroup; label: string }[] = [
  { value: 'infant', label: '영유아' },
  { value: 'child', label: '어린이' },
  { value: 'teen', label: '청소년' },
  { value: 'adult', label: '성인' },
  { value: 'senior', label: '어르신' },
]

export function describeTravelers(travelers: Travelers): string {
  const total = travelers.reduce((sum, t) => sum + t.count, 0)
  const parts = AGE_GROUPS.flatMap(({ value, label }) => {
    const count = travelers.find((t) => t.ageGroup === value)?.count ?? 0
    return count > 0 ? [`${label} ${count}`] : []
  })
  return `${total}명 (${parts.join(', ')})`
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export function formatDateKo(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAYS[d.getUTCDay()]})`
}

export function formatDateTimeKo(value: LocalDateTime): string {
  const [date, clock] = value.split('T')
  return `${formatDateKo(date)} ${clock}`
}
