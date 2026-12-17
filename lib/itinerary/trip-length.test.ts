import { describe, expect, it } from 'vitest'

import { checkTripLength } from '@/lib/itinerary/trip-length'

describe('여행 기간 상한', () => {
  it('도착일부터 귀국일까지 30일이면 통과한다', () => {
    expect(checkTripLength('2027-01-01', '2027-01-30')).toBeNull()
  })

  it('31일이면 30일까지라고 알린다', () => {
    expect(checkTripLength('2027-01-01', '2027-01-31')).toBe('여행 기간은 30일까지 넣을 수 있습니다.')
  })

  it('달이 바뀌어도 날짜 수로 센다', () => {
    expect(checkTripLength('2027-01-20', '2027-02-18')).toBeNull()
    expect(checkTripLength('2027-01-20', '2027-02-19')).toBe('여행 기간은 30일까지 넣을 수 있습니다.')
  })
})
