import type { DayKind, PlaceKind } from '@/lib/itinerary/types'

export const KIND_LABELS: Record<PlaceKind, string> = {
  museum: '박물관·볼거리',
  temple: '절·신사·유적',
  viewpoint: '전망대',
  theme_park: '테마파크',
  park: '공원·정원',
  district: '거리·지역',
  restaurant: '식당',
  other: '명소',
}

export const DAY_KIND_LABELS: Record<DayKind, string> = {
  arrival: '도착일',
  full: '여행일',
  departure: '귀국일',
}

export const CHECK_BEFORE_VISIT = '방문 전 확인 필요'

export const OSM_ATTRIBUTION = '© OpenStreetMap 기여자'
