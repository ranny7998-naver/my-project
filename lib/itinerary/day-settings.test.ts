import { describe, expect, it } from 'vitest'

import { checkDaySettings } from '@/lib/itinerary/day-settings'

describe('checkDaySettings', () => {
  it('기상 ≤ 출발 < 하루 마감이면 통과한다', () => {
    expect(checkDaySettings({ wake: '07:30', start: '09:00', end: '20:00' })).toBeNull()
  })

  it('출발이 기상보다 빠르면 막는다', () => {
    expect(checkDaySettings({ wake: '09:00', start: '08:00', end: '20:00' })).toMatch(/출발/)
  })

  it('하루 마감이 출발보다 빠르거나 같으면 막는다', () => {
    expect(checkDaySettings({ wake: '07:30', start: '09:00', end: '09:00' })).toMatch(/하루 마감/)
  })

  it('시각이 비어 있으면 막는다', () => {
    expect(checkDaySettings({ wake: '', start: '09:00', end: '20:00' })).toMatch(/넣어/)
  })
})
