import { describe, expect, it } from 'vitest'

import { checkStays } from '@/lib/itinerary/stays'
import type { Stay } from '@/lib/itinerary/types'

const osaka = { name: '오사카 호텔', lat: 34.6665, lng: 135.5013 }
const kyoto = { name: '교토 호텔', lat: 35.0037, lng: 135.7588 }
const stay = (hotel: Stay['hotel'], checkIn: string, checkOut: string): Stay => ({ hotel, checkIn, checkOut })

describe('숙소 기간 확인', () => {
  it('도착일 밤부터 귀국 전날 밤까지 빈틈없이 이어지면 통과한다', () => {
    expect(checkStays('2027-01-10', '2027-01-13', [stay(osaka, '2027-01-10', '2027-01-12'), stay(kyoto, '2027-01-12', '2027-01-13')])).toBeNull()
  })

  it('입력 순서가 달라도 이어지기만 하면 통과한다', () => {
    expect(checkStays('2027-01-10', '2027-01-13', [stay(kyoto, '2027-01-12', '2027-01-13'), stay(osaka, '2027-01-10', '2027-01-12')])).toBeNull()
  })

  it('숙소가 없는 밤이 있으면 그 날짜를 알린다', () => {
    expect(checkStays('2027-01-10', '2027-01-13', [stay(osaka, '2027-01-10', '2027-01-11'), stay(kyoto, '2027-01-12', '2027-01-13')])).toBe(
      '1월 11일 밤에 묵을 숙소가 없습니다.'
    )
  })

  it('숙소가 두 곳인 밤이 있으면 그 날짜를 알린다', () => {
    expect(checkStays('2027-01-10', '2027-01-13', [stay(osaka, '2027-01-10', '2027-01-12'), stay(kyoto, '2027-01-11', '2027-01-13')])).toBe(
      '1월 11일 밤에 숙소가 두 곳 이상입니다.'
    )
  })

  it('체크아웃이 체크인보다 뒤가 아니면 알린다', () => {
    expect(checkStays('2027-01-10', '2027-01-13', [stay(osaka, '2027-01-12', '2027-01-10')])).toBe('체크아웃 날짜는 체크인 날짜보다 뒤여야 합니다.')
  })

  it('여행 기간 밖의 숙소 기간은 알린다', () => {
    expect(checkStays('2027-01-10', '2027-01-13', [stay(osaka, '2027-01-09', '2027-01-13')])).toBe(
      '숙소 기간은 도착일(1월 10일)부터 귀국일(1월 13일) 사이여야 합니다.'
    )
  })

  it('숙소를 하나도 넣지 않으면 알린다', () => {
    expect(checkStays('2027-01-10', '2027-01-13', [])).toBe('숙소를 한 곳 이상 넣어 주세요.')
  })

  it('도착일과 귀국일이 같으면 숙소 없이 통과한다', () => {
    expect(checkStays('2027-01-10', '2027-01-10', [])).toBeNull()
  })

  it('당일 귀국에 숙소를 넣으면 알린다', () => {
    expect(checkStays('2027-01-10', '2027-01-10', [stay(osaka, '2027-01-10', '2027-01-11')])).not.toBeNull()
  })
})
