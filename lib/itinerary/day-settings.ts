import type { DaySettings } from './types'

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

// Checks 기상, 출발 and 하루 마감 are valid clock times in that order.
// Returns a message for the traveller, or null when the times are usable.
export function checkDaySettings(settings: DaySettings): string | null {
  if (![settings.wake, settings.start, settings.end].every((t) => CLOCK.test(t))) {
    return '기상, 출발, 하루 마감 시각을 모두 넣어 주세요.'
  }
  if (toMinutes(settings.start) < toMinutes(settings.wake)) return '출발 시각은 기상 시각보다 늦어야 합니다.'
  if (toMinutes(settings.end) <= toMinutes(settings.start)) return '하루 마감 시각은 출발 시각보다 늦어야 합니다.'
  return null
}
