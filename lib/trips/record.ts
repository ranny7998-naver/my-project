import type {
  AgeGroup,
  Delays,
  Hotel,
  LocalDateTime,
  MealChoices,
  Plan,
  TripInput,
  TripPlace,
} from '@/lib/itinerary/types'

export type Travelers = { ageGroup: AgeGroup; count: number }[]

export type TripRecord = {
  id: string
  arrival: LocalDateTime
  departure: LocalDateTime
  hotel: Hotel
  travelers: Travelers
  places: TripPlace[]
  meals: MealChoices
  plan: Plan
  delays: Delays
}

export const TRIP_COLUMNS = 'id, arrival_at, departure_at, hotel, travelers, places, meals, plan, delays'

export type TripRow = {
  id: string
  arrival_at: string
  departure_at: string
  hotel: Hotel
  travelers: Travelers
  places: TripPlace[]
  meals: MealChoices
  plan: Plan
  delays: Delays
}

export function toRecord(row: TripRow): TripRecord {
  return {
    id: row.id,
    // Postgres returns "2027-01-10T15:00:00"; the app works in minutes.
    arrival: row.arrival_at.slice(0, 16),
    departure: row.departure_at.slice(0, 16),
    hotel: row.hotel,
    travelers: row.travelers,
    places: row.places,
    meals: row.meals,
    plan: row.plan,
    delays: row.delays,
  }
}

export function toInput(record: TripRecord): TripInput {
  return {
    arrival: record.arrival,
    departure: record.departure,
    hotel: record.hotel,
    places: record.places,
    meals: record.meals,
  }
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
