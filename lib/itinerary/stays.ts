import type { LocalDate, Stay } from './types'

const nextDay = (date: LocalDate): LocalDate => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

const shortDate = (date: LocalDate) => {
  const [, m, d] = date.split('-').map(Number)
  return `${m}월 ${d}일`
}

// Checks that the 숙소 기간 cover every night of the trip exactly once.
// Returns a message for the traveller, or null when the stays are usable.
export function checkStays(
  arrivalDate: LocalDate,
  departureDate: LocalDate,
  stays: Pick<Stay, 'checkIn' | 'checkOut'>[]
): string | null {
  // A same-day round trip has no night to sleep, so it takes no 숙소.
  if (arrivalDate === departureDate) {
    return stays.length === 0 ? null : '당일 귀국 여행에는 숙소를 넣지 않습니다.'
  }
  if (stays.length === 0) return '숙소를 한 곳 이상 넣어 주세요.'
  if (stays.some((s) => s.checkOut <= s.checkIn)) return '체크아웃 날짜는 체크인 날짜보다 뒤여야 합니다.'
  if (stays.some((s) => s.checkIn < arrivalDate || s.checkOut > departureDate)) {
    return `숙소 기간은 도착일(${shortDate(arrivalDate)})부터 귀국일(${shortDate(departureDate)}) 사이여야 합니다.`
  }
  for (let night = arrivalDate; night < departureDate; night = nextDay(night)) {
    const count = stays.filter((s) => s.checkIn <= night && night < s.checkOut).length
    if (count === 0) return `${shortDate(night)} 밤에 묵을 숙소가 없습니다.`
    if (count > 1) return `${shortDate(night)} 밤에 숙소가 두 곳 이상입니다.`
  }
  return null
}
