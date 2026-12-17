import type { LocalDate } from './types'

export const MAX_TRIP_DAYS = 30

// Returns a message when the trip runs longer than MAX_TRIP_DAYS dates
// (arrival and departure dates both count), or null when it fits.
export function checkTripLength(arrivalDate: LocalDate, departureDate: LocalDate): string | null {
  const days = (Date.parse(departureDate) - Date.parse(arrivalDate)) / 86_400_000 + 1
  return days > MAX_TRIP_DAYS ? `여행 기간은 ${MAX_TRIP_DAYS}일까지 넣을 수 있습니다.` : null
}
