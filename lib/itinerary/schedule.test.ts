import { describe, expect, it } from 'vitest'

import { buildTimetable, dropPlaces, planTrip, travelMinutes } from '@/lib/itinerary/schedule'
import type { PlaceKind, TimetableItem, TripInput, TripPlace } from '@/lib/itinerary/types'

const namba = { name: '난바 호텔', lat: 34.6665, lng: 135.5013 }

function place(id: string, lat: number, lng: number, kind: PlaceKind = 'other', extra: Partial<TripPlace> = {}): TripPlace {
  return { id, name: id, lat, lng, kind, source: 'wikidata', hoursKnown: true, ...extra }
}

const osakaCastle = place('osaka-castle', 34.6873, 135.5262, 'museum')
const dotonbori = place('dotonbori', 34.6687, 135.5013, 'district')
const kaiyukan = place('kaiyukan', 34.6545, 135.429, 'museum')
const kiyomizu = place('kiyomizu', 34.9949, 135.785, 'temple')
const fushimi = place('fushimi-inari', 34.9671, 135.7727, 'temple')
const kinkakuji = place('kinkakuji', 35.0394, 135.7292, 'temple')

// 2027-01-10 15:00 arrival, 2027-01-13 13:00 departure, hotel near Namba (spec criterion 2).
function trip(places: TripPlace[], extra: Partial<TripInput> = {}): TripInput {
  return {
    arrival: '2027-01-10T15:00',
    departure: '2027-01-13T13:00',
    hotel: namba,
    places,
    meals: {},
    ...extra,
  }
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
const placeItems = (items: TimetableItem[]) => items.filter((i) => i.type === 'place')

describe('travelMinutes', () => {
  it('1.2km 이하는 시속 4km 도보로 계산한다', () => {
    // 0.008993° of latitude is about 1km.
    expect(travelMinutes({ lat: 34.6, lng: 135.5 }, { lat: 34.608993, lng: 135.5 })).toBe(15)
  })

  it('1.2km를 넘으면 시속 20km 대중교통에 대기 10분을 더한다', () => {
    expect(travelMinutes({ lat: 34.6, lng: 135.5 }, { lat: 34.68993, lng: 135.5 })).toBe(40)
  })
})

describe('여행 날짜와 하루 범위', () => {
  it('도착일부터 출발일까지 날짜마다 시간표가 생긴다', () => {
    const t = trip([dotonbori])
    const days = buildTimetable(t, planTrip(t))
    expect(days.map((d) => d.date)).toEqual(['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13'])
    expect(days.map((d) => d.kind)).toEqual(['arrival', 'full', 'full', 'departure'])
  })

  it('첫날 첫 일정은 도착 2시간 뒤인 17:00 이후에 시작한다', () => {
    const t = trip([dotonbori])
    const [first] = buildTimetable(t, planTrip(t))
    expect(first.departAt).toBe('17:00')
    const items = placeItems(first.items)
    expect(items.map((i) => i.key)).toEqual(['dotonbori'])
    expect(toMin(items[0].arriveAt)).toBeGreaterThanOrEqual(toMin('17:00'))
  })

  it('마지막 날은 09:45에 공항으로 떠나고 그 뒤에는 장소를 넣지 않는다', () => {
    const t = trip([dotonbori, osakaCastle, kaiyukan])
    const days = buildTimetable(t, planTrip(t))
    const last = days[days.length - 1]
    expect(last.airportLeaveAt).toBe('09:45')
    expect(last.cutoff).toBe('09:45')
    expect(placeItems(last.items)).toEqual([])
    expect(last.wakeAt).toBe('08:15')
  })

  it('교토에 묵으면 공항까지 1시간 45분을 잡는다', () => {
    const t = trip([], { hotel: { name: '교토 호텔', lat: 35.0037, lng: 135.7588 } })
    const last = buildTimetable(t, planTrip(t)).at(-1)!
    expect(last.airportLeaveAt).toBe('09:15')
  })

  it('중간 날짜는 09:00에 출발해 20:00 전에 끝나고 기상은 07:30이다', () => {
    const t = trip([osakaCastle, kaiyukan, kiyomizu, fushimi, kinkakuji])
    const days = buildTimetable(t, planTrip(t))
    expect(days.flatMap((d) => placeItems(d.items))).toHaveLength(5)
    const fullDays = days.filter((d) => d.kind === 'full')
    expect(fullDays).toHaveLength(2)
    expect(fullDays.some((d) => d.items.length > 0)).toBe(true)
    for (const day of fullDays) {
      expect(day.departAt).toBe('09:00')
      expect(day.wakeAt).toBe('07:30')
      expect(day.cutoff).toBe('20:00')
      for (const item of day.items) {
        expect(toMin(item.arriveAt)).toBeGreaterThanOrEqual(toMin('09:00'))
        expect(toMin(item.leaveAt)).toBeLessThanOrEqual(toMin('20:00'))
      }
    }
  })
})

describe('머무는 시간', () => {
  it('장소 종류별 기본 머무는 시간을 쓴다', () => {
    const t = trip([osakaCastle])
    const item = placeItems(buildTimetable(t, planTrip(t)).flatMap((d) => d.items))[0]
    expect(item.stayMinutes).toBe(120)
    expect(toMin(item.leaveAt) - toMin(item.arriveAt)).toBe(120)
  })

  it('머무는 시간을 바꾸면 그날 뒤 일정이 바뀐 만큼 밀린다', () => {
    const base = trip([kiyomizu, fushimi, kinkakuji])
    const plan = planTrip(base)
    const before = buildTimetable(base, plan).find((d) => d.items.length > 0 && d.kind === 'full')!
    const firstKey = placeItems(before.items)[0].key
    const changed = {
      ...base,
      places: base.places.map((p) => (p.id === firstKey ? { ...p, stayMinutes: 90 } : p)),
    }
    const after = buildTimetable(changed, plan).find((d) => d.date === before.date)!
    const beforeRest = placeItems(before.items).slice(1)
    const afterRest = placeItems(after.items).slice(1)
    expect(afterRest.length).toBe(beforeRest.length)
    afterRest.forEach((item, i) => {
      expect(toMin(item.arriveAt) - toMin(beforeRest[i].arriveAt)).toBe(30)
    })
  })
})

describe('날짜 배분', () => {
  it('오사카에 묵어도 고른 교토 장소는 같은 날짜에 함께 들어간다', () => {
    const t = trip([dotonbori, kiyomizu, osakaCastle, fushimi, kinkakuji])
    const plan = planTrip(t)
    const kyotoDays = new Set(
      plan.days.filter((d) => d.placeIds.some((id) => ['kiyomizu', 'fushimi-inari', 'kinkakuji'].includes(id))).map((d) => d.date)
    )
    expect(kyotoDays.size).toBe(1)
    const kyotoDay = plan.days.find((d) => kyotoDays.has(d.date))!
    expect([...kyotoDay.placeIds].sort()).toEqual(['fushimi-inari', 'kinkakuji', 'kiyomizu'])
    expect(plan.unplaced).toEqual([])
  })

  it('하루 종일인 날이 없는 짧은 여행에서도 다른 도시 장소를 시간이 남는 날에 넣는다', () => {
    const t = trip([kiyomizu], { arrival: '2027-01-10T10:00', departure: '2027-01-11T18:00' })
    const plan = planTrip(t)
    expect(plan.unplaced).toEqual([])
    expect(plan.days[0].placeIds).toEqual(['kiyomizu'])
  })

  it('하루 마감 안에 들어가지 않는 장소는 넣지 못한 장소로 남는다', () => {
    const parks = ['usj', 'expo', 'zoo'].map((id, i) => place(id, 34.66 + i * 0.001, 135.43, 'theme_park'))
    const t = trip([...parks, dotonbori])
    const plan = planTrip(t)
    // Two full days hold one theme park each (8 hours); the third cannot fit anywhere.
    expect(plan.unplaced).toHaveLength(1)
    const days = buildTimetable(t, plan)
    for (const day of days) {
      for (const item of day.items) expect(item.overCutoff).toBe(false)
    }
  })
})

describe('식사 자리', () => {
  it('정오를 지나는 날에는 점심 자리가 들어간다', () => {
    const t = trip([osakaCastle, kaiyukan, dotonbori], { arrival: '2027-01-10T23:00' })
    const full = buildTimetable(t, planTrip(t)).find((d) => d.kind === 'full')!
    const lunch = full.items.find((i) => i.type === 'meal' && i.meal === 'lunch')
    expect(lunch).toBeDefined()
    expect(toMin(lunch!.arriveAt)).toBeGreaterThanOrEqual(toMin('11:30'))
    expect(toMin(lunch!.arriveAt)).toBeLessThanOrEqual(toMin('13:30'))
    expect(lunch!.stayMinutes).toBe(60)
  })

  it('고른 식당이 그 날짜의 식사 자리에 들어간다', () => {
    const ramen = place('ramen', 34.669, 135.502, 'restaurant', { source: 'osm' })
    const t = trip([dotonbori], { meals: { '2027-01-10': { dinner: ramen } } })
    const first = buildTimetable(t, planTrip(t))[0]
    const dinner = first.items.find((i) => i.type === 'meal' && i.meal === 'dinner')
    expect(dinner && dinner.type === 'meal' && dinner.restaurant?.id).toBe('ramen')
    expect(dinner!.stayMinutes).toBe(90)
  })
})

function delayFixture() {
  const t = trip([kiyomizu, fushimi, kinkakuji])
  const plan = planTrip(t)
  const day = buildTimetable(t, plan).find((d) => placeItems(d.items).length === 3)
  expect(day, '교토 장소 세 곳이 한 날짜에 들어가야 한다').toBeDefined()
  const [first, ...rest] = placeItems(day!.items)
  return { t, plan, day: day!, first, rest }
}

describe('현지에서 늦어졌을 때', () => {
  it('지금 장소에서 30분 늦어지면 뒤 장소 시각이 모두 30분 밀린다', () => {
    const { t, plan, day, first, rest } = delayFixture()
    const after = buildTimetable(t, plan, { [day.date]: { [first.key]: 30 } }).find((d) => d.date === day.date)!
    const afterRest = placeItems(after.items).slice(1)
    afterRest.forEach((item, i) => expect(toMin(item.arriveAt) - toMin(rest[i].arriveAt)).toBe(30))
    expect(toMin(placeItems(after.items)[0].leaveAt) - toMin(first.leaveAt)).toBe(30)
  })

  it('밀린 결과 20:00을 넘기는 장소는 마감 초과로 표시되고 저절로 빠지지 않는다', () => {
    const { t, plan, day, first, rest } = delayFixture()
    const after = buildTimetable(t, plan, { [day.date]: { [first.key]: 420 } }).find((d) => d.date === day.date)!
    const items = placeItems(after.items)
    expect(items).toHaveLength(3)
    expect(items.filter((i) => i.overCutoff).map((i) => i.key)).toEqual(rest.map((i) => i.key))
  })

  it('사용자가 고른 장소만 넣지 못한 장소로 옮겨진다', () => {
    const { plan, day, first, rest } = delayFixture()
    const next = dropPlaces(plan, day.date, [rest[1].key])
    const nextDay = next.days.find((d) => d.date === day.date)!
    expect(nextDay.placeIds).toEqual([first.key, rest[0].key])
    expect(next.unplaced).toEqual([rest[1].key])
  })

  it('마지막 날 식사도 숙소로 돌아와 공항으로 떠날 시간 안에서만 넣는다', () => {
    const castle = { ...osakaCastle, stayMinutes: 200 }
    const t = trip([castle], { arrival: '2027-01-12T08:00', departure: '2027-01-13T17:00' })
    const plan = { days: [{ date: '2027-01-12', placeIds: [] }, { date: '2027-01-13', placeIds: [castle.id] }], unplaced: [] }
    const last = buildTimetable(t, plan).at(-1)!
    expect(placeItems(last.items)).toHaveLength(1)
    for (const item of last.items) {
      const end = item.type === 'meal' ? (item.restaurant ?? item.near) : item.place
      expect(toMin(item.leaveAt) + travelMinutes(end, namba)).toBeLessThanOrEqual(toMin(last.airportLeaveAt!))
    }
  })

  it('마지막 날 공항으로 떠날 시각은 늦어져도 밀리지 않는다', () => {
    const { t, plan } = delayFixture()
    const last = buildTimetable(t, plan, { '2027-01-13': { lunch: 120 } }).at(-1)!
    expect(last.airportLeaveAt).toBe('09:45')
  })
})

describe('방문 전 확인 필요', () => {
  it('영업시간을 모르는 장소는 그 표시를 시간표까지 가져간다', () => {
    const t = trip([{ ...dotonbori, hoursKnown: false }])
    const item = placeItems(buildTimetable(t, planTrip(t))[0].items)[0]
    expect(item.type === 'place' && item.place.hoursKnown).toBe(false)
  })
})
