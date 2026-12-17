import { describe, expect, it } from 'vitest'

import { buildTimetable, dropPlaces, movePlace, movePlaceToDay, planTrip, reorderDay, travelMinutes } from '@/lib/itinerary/schedule'
import type { PlaceKind, Plan, Stay, TimetableItem, TripInput, TripPlace } from '@/lib/itinerary/types'

const namba = { name: '난바 호텔', lat: 34.6665, lng: 135.5013 }
const kyotoHotel = { name: '교토 호텔', lat: 35.0037, lng: 135.7588 }

function place(id: string, lat: number, lng: number, kind: PlaceKind = 'other', extra: Partial<TripPlace> = {}): TripPlace {
  return { id, name: id, lat, lng, kind, source: 'wikidata', hoursKnown: true, ...extra }
}

const osakaCastle = place('osaka-castle', 34.6873, 135.5262, 'museum')
const dotonbori = place('dotonbori', 34.6687, 135.5013, 'district')
const kaiyukan = place('kaiyukan', 34.6545, 135.429, 'museum')
const kiyomizu = place('kiyomizu', 34.9949, 135.785, 'temple')
const fushimi = place('fushimi-inari', 34.9671, 135.7727, 'temple')
const kinkakuji = place('kinkakuji', 35.0394, 135.7292, 'temple')

// 2027-01-10 15:00 arrival, 2027-01-13 13:00 departure, one hotel near Namba for
// every night unless stays are given (spec criterion 2).
function trip(places: TripPlace[], extra: Partial<TripInput> = {}): TripInput {
  const arrival = extra.arrival ?? '2027-01-10T15:00'
  const departure = extra.departure ?? '2027-01-13T13:00'
  const stays: Stay[] = extra.stays ?? [{ hotel: namba, checkIn: arrival.slice(0, 10), checkOut: departure.slice(0, 10) }]
  return { places, meals: {}, ...extra, arrival, departure, stays }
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

  it('첫날은 도착 1시간 뒤 공항에서 출발해 공항–오사카 시간 뒤 첫 장소에 닿고 숙소에서 끝난다', () => {
    const t = trip([dotonbori])
    const [first] = buildTimetable(t, planTrip(t))
    expect(first.from.kind).toBe('airport')
    expect(first.departAt).toBe('16:00')
    expect(first.wakeAt).toBeUndefined()
    const items = placeItems(first.items)
    expect(items.map((i) => i.key)).toEqual(['dotonbori'])
    expect(items[0].arriveAt).toBe('17:15')
    expect(first.to).toMatchObject({ kind: 'hotel', name: '난바 호텔' })
    const lastLeave = toMin(first.items.at(-1)!.leaveAt)
    expect(toMin(first.arriveAt)).toBe(lastLeave + first.arriveTravelMinutes)
  })

  it('마지막 날 장소가 없으면 09:45에 숙소를 떠나 11:00에 공항에 도착한다', () => {
    const t = trip([dotonbori, osakaCastle, kaiyukan])
    const last = buildTimetable(t, planTrip(t)).at(-1)!
    expect(placeItems(last.items)).toEqual([])
    expect(last.from).toMatchObject({ kind: 'hotel', name: '난바 호텔' })
    expect(last.to.kind).toBe('airport')
    expect(last.departAt).toBe('09:45')
    expect(last.arriveAt).toBe('11:00')
    expect(last.cutoff).toBe('11:00')
    expect(last.wakeAt).toBe('08:15')
  })

  it('마지막 날 장소가 있으면 숙소에서 출발해 장소를 거쳐 공항 도착 시각 안에 공항에 닿는다', () => {
    const t = trip([dotonbori], { departure: '2027-01-13T17:00' })
    const plan = { days: [...planTrip(t).days.slice(0, 3).map((d) => ({ ...d, placeIds: [] })), { date: '2027-01-13', placeIds: ['dotonbori'] }], unplaced: [] }
    const last = buildTimetable(t, plan).at(-1)!
    expect(placeItems(last.items).map((i) => i.overCutoff)).toEqual([false])
    expect(last.to.kind).toBe('airport')
    expect(toMin(last.arriveAt)).toBeLessThanOrEqual(toMin('15:00'))
    expect(toMin(last.arriveAt)).toBe(toMin(last.items.at(-1)!.leaveAt) + 75)
  })

  it('마지막 날 장소에서 공항까지 가면 공항 도착 시각을 넘길 때 마감 초과로 표시한다', () => {
    const t = trip([dotonbori])
    const plan = { days: [...planTrip(t).days.slice(0, 3).map((d) => ({ ...d, placeIds: [] })), { date: '2027-01-13', placeIds: ['dotonbori'] }], unplaced: [] }
    const last = buildTimetable(t, plan).at(-1)!
    expect(placeItems(last.items).map((i) => i.overCutoff)).toEqual([true])
  })

  it('교토에 묵으면 공항까지 1시간 45분을 잡는다', () => {
    const t = trip([], { stays: [{ hotel: kyotoHotel, checkIn: '2027-01-10', checkOut: '2027-01-13' }] })
    const last = buildTimetable(t, planTrip(t)).at(-1)!
    expect(last.departAt).toBe('09:15')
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
      expect(day.from).toMatchObject({ kind: 'hotel', name: '난바 호텔' })
      expect(day.to).toMatchObject({ kind: 'hotel', name: '난바 호텔' })
      for (const item of day.items) {
        expect(toMin(item.arriveAt)).toBeGreaterThanOrEqual(toMin('09:00'))
        expect(toMin(item.leaveAt)).toBeLessThanOrEqual(toMin('20:00'))
      }
    }
  })
})

describe('날짜별 숙소', () => {
  const twoStays: Stay[] = [
    { hotel: namba, checkIn: '2027-01-10', checkOut: '2027-01-12' },
    { hotel: kyotoHotel, checkIn: '2027-01-12', checkOut: '2027-01-13' },
  ]

  it('매일 전날 밤 숙소에서 출발해 그날 밤 숙소로 돌아오고, 옮기는 날은 새 숙소로 돌아온다', () => {
    const t = trip([], { stays: twoStays })
    const days = buildTimetable(t, planTrip(t))
    expect(days.map((d) => [d.from.name, d.to.name])).toEqual([
      ['간사이공항', '난바 호텔'],
      ['난바 호텔', '난바 호텔'],
      ['난바 호텔', '교토 호텔'],
      ['교토 호텔', '간사이공항'],
    ])
    expect(days.at(-1)!.departAt).toBe('09:15')
  })

  it('교토 숙소가 있으면 교토 장소는 교토 숙소에 묵는 날에 들어간다', () => {
    const t = trip([osakaCastle, kiyomizu, fushimi], { stays: twoStays })
    const plan = planTrip(t)
    expect(plan.unplaced).toEqual([])
    const kyotoDay = plan.days.find((d) => d.placeIds.includes('kiyomizu'))!
    expect(kyotoDay.date).toBe('2027-01-12')
    expect(kyotoDay.placeIds).toContain('fushimi-inari')
  })
})

describe('도착지와 하루 마감', () => {
  it('하루의 마지막 줄은 그날 밤 숙소 도착이고 마지막 장소에서 숙소까지 이동 시간을 더한다', () => {
    const t = trip([osakaCastle])
    const day = buildTimetable(t, planTrip(t)).find((d) => placeItems(d.items).length > 0)!
    expect(day.to.kind).toBe('hotel')
    expect(day.arriveTravelMinutes).toBe(travelMinutes(day.items.at(-1)!.type === 'place' ? osakaCastle : namba, namba))
  })

  it('마지막 일정이 20:00 전에 끝나면 숙소 도착이 20:00을 넘어도 마감 초과가 아니다', () => {
    const base = trip([kiyomizu])
    const plan = { days: [{ date: '2027-01-10', placeIds: [] }, { date: '2027-01-11', placeIds: ['kiyomizu'] }, { date: '2027-01-12', placeIds: [] }, { date: '2027-01-13', placeIds: [] }], unplaced: [] }
    const arrive = toMin(placeItems(buildTimetable(base, plan)[1].items)[0].arriveAt)
    const t = trip([{ ...kiyomizu, stayMinutes: toMin('19:30') - arrive }])
    const day = buildTimetable(t, plan)[1]
    const [item] = placeItems(day.items)
    expect(item.leaveAt).toBe('19:30')
    expect(item.overCutoff).toBe(false)
    expect(toMin(day.arriveAt)).toBeGreaterThan(toMin('20:00'))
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

  it('마지막 날 식사도 공항 도착 시각 안에 공항에 닿을 수 있을 때만 넣는다', () => {
    const castle = { ...osakaCastle, stayMinutes: 220 }
    const t = trip([castle], { arrival: '2027-01-12T08:00', departure: '2027-01-13T17:00' })
    const plan = { days: [{ date: '2027-01-12', placeIds: [] }, { date: '2027-01-13', placeIds: [castle.id] }], unplaced: [] }
    const last = buildTimetable(t, plan).at(-1)!
    expect(placeItems(last.items).map((i) => i.overCutoff)).toEqual([false])
    expect(toMin(last.arriveAt)).toBeLessThanOrEqual(toMin('15:00'))
  })

  it('마지막 날 공항 도착 시각은 늦어져도 밀리지 않는다', () => {
    const { t, plan } = delayFixture()
    const last = buildTimetable(t, plan, { '2027-01-13': { lunch: 120 } }).at(-1)!
    expect(last.cutoff).toBe('11:00')
    expect(last.departAt).toBe('09:45')
  })
})

describe('방문 전 확인 필요', () => {
  it('영업시간을 모르는 장소는 그 표시를 시간표까지 가져간다', () => {
    const t = trip([{ ...dotonbori, hoursKnown: false }])
    const item = placeItems(buildTimetable(t, planTrip(t))[0].items)[0]
    expect(item.type === 'place' && item.place.hoursKnown).toBe(false)
  })
})

describe('테마파크가 있는 날', () => {
  const themePark = place('usj', 34.6654, 135.4323, 'theme_park')

  it('테마파크는 파크 안에서 먹는다고 보고 점심 자리를 만들지 않는다', () => {
    const input = trip([themePark])
    const days = buildTimetable(input, { days: [{ date: '2027-01-11', placeIds: ['usj'] }], unplaced: [] })
    const day = days.find((d) => d.date === '2027-01-11')!
    expect(day.items.filter((i) => i.type === 'meal' && i.meal === 'lunch')).toHaveLength(0)
  })

  it('테마파크가 없는 날의 점심 자리는 그대로 들어간다', () => {
    const input = trip([osakaCastle, dotonbori, kaiyukan])
    const days = buildTimetable(input, planTrip(input))
    const lunches = days.flatMap((d) => d.items.filter((i) => i.type === 'meal' && i.meal === 'lunch'))
    expect(lunches.length).toBeGreaterThan(0)
  })
})

describe('당일 귀국 여행', () => {
  const sameDay = (places: TripPlace[] = []) =>
    trip(places, { arrival: '2027-01-10T08:00', departure: '2027-01-10T21:00', stays: [] })

  it('하루짜리 시간표가 공항에서 출발해 공항으로 끝나고 기상 시각이 없다', () => {
    const input = sameDay([osakaCastle])
    const days = buildTimetable(input, planTrip(input))
    expect(days).toHaveLength(1)
    expect(days[0].from).toMatchObject({ kind: 'airport' })
    expect(days[0].to).toMatchObject({ kind: 'airport' })
    expect(days[0].wakeAt).toBeUndefined()
    expect(days[0].departAt).toBe('09:00')
  })

  it('고른 장소가 하루 안에 들어간다', () => {
    const input = sameDay([osakaCastle])
    const days = buildTimetable(input, planTrip(input))
    expect(placeItems(days[0].items)).toHaveLength(1)
    expect(placeItems(days[0].items)[0].overCutoff).toBe(false)
  })

  it('장소가 없으면 일정 없이 시작 시각만 남는다', () => {
    const input = sameDay()
    const days = buildTimetable(input, planTrip(input))
    expect(days[0].items).toHaveLength(0)
    expect(days[0].departAt).toBe('09:00')
  })
})

describe('하루 시간 설정', () => {
  it('기상·출발·하루 마감을 바꾸면 중간 날짜 시간표가 그 시각을 따른다', () => {
    const t = trip([dotonbori], { settings: { wake: '08:00', start: '10:00', end: '18:00' } })
    const day = buildTimetable(t, planTrip(t))[1]
    expect(day.wakeAt).toBe('08:00')
    expect(day.departAt).toBe('10:00')
    expect(day.cutoff).toBe('18:00')
  })

  it('하루 마감을 앞당기면 더는 들어가지 않는 장소가 넣지 못한 장소로 남는다', () => {
    const places = [osakaCastle, dotonbori, kaiyukan, kiyomizu, fushimi, kinkakuji]
    const loose = planTrip(trip(places))
    const tight = planTrip(trip(places, { settings: { wake: '07:30', start: '09:00', end: '12:00' } }))
    expect(tight.unplaced.length).toBeGreaterThan(loose.unplaced.length)
  })
})

describe('숙소 들르기', () => {
  const visit = { id: 'hotel:1', date: '2027-01-11', hotel: namba, at: '14:00', stayMinutes: 60 }

  it('정한 시각에 숙소에 도착하고 그 앞뒤 장소 사이에 들어간다', () => {
    const t = trip([dotonbori, osakaCastle], { hotelVisits: [visit] })
    const items = buildTimetable(t, planTrip(t))[1].items
    const hotel = items.find((i) => i.type === 'hotel')
    expect(hotel?.arriveAt).toBe('14:00')
    expect(hotel?.leaveAt).toBe('15:00')
    const times = items.map((i) => toMin(i.arriveAt))
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })

  it('장소가 없는 날에도 숙소 들르기는 시간표에 남는다', () => {
    const t = trip([], { hotelVisits: [visit] })
    const items = buildTimetable(t, planTrip(t))[1].items
    expect(items.map((i) => i.type)).toEqual(['hotel'])
  })
})

describe('장소 순서 바꾸기', () => {
  const plan = { days: [{ date: '2027-01-11', placeIds: ['a', 'b', 'c'] }, { date: '2027-01-12', placeIds: ['d'] }], unplaced: ['e'] }

  it('한 칸 위로 올리면 앞 장소와 자리가 바뀐다', () => {
    expect(movePlace(plan, '2027-01-11', 'b', -1).days[0].placeIds).toEqual(['b', 'a', 'c'])
  })

  it('한 칸 아래로 내리면 뒤 장소와 자리가 바뀐다', () => {
    expect(movePlace(plan, '2027-01-11', 'b', 1).days[0].placeIds).toEqual(['a', 'c', 'b'])
  })

  it('다른 날짜와 넣지 못한 장소는 그대로 둔다', () => {
    const next = movePlace(plan, '2027-01-11', 'b', 1)
    expect(next.days[1]).toBe(plan.days[1])
    expect(next.unplaced).toEqual(['e'])
  })

  it('첫 장소를 위로, 마지막 장소를 아래로 옮기거나 없는 장소를 옮기면 바뀌지 않는다', () => {
    expect(movePlace(plan, '2027-01-11', 'a', -1)).toBe(plan)
    expect(movePlace(plan, '2027-01-11', 'c', 1)).toBe(plan)
    expect(movePlace(plan, '2027-01-11', 'x', 1)).toBe(plan)
    expect(movePlace(plan, '2027-02-01', 'a', 1)).toBe(plan)
  })

  it('순서를 바꾸면 시간표의 방문 순서도 따라 바뀐다', () => {
    const t = trip([dotonbori, osakaCastle], { arrival: '2027-01-11T09:00', departure: '2027-01-12T20:00' })
    const before: Plan = { days: [{ date: '2027-01-11', placeIds: [dotonbori.id, osakaCastle.id] }, { date: '2027-01-12', placeIds: [] }], unplaced: [] }
    const after = movePlace(before, '2027-01-11', osakaCastle.id, -1)
    const keys = (p: Plan) => placeItems(buildTimetable(t, p)[0].items).map((i) => i.key)
    expect(keys(before)).toEqual([dotonbori.id, osakaCastle.id])
    expect(keys(after)).toEqual([osakaCastle.id, dotonbori.id])
  })
})

describe('드래그로 순서 바꾸기와 다른 날짜로 옮기기', () => {
  const plan: Plan = { days: [{ date: '2027-01-11', placeIds: ['a', 'b', 'c'] }, { date: '2027-01-12', placeIds: ['d'] }], unplaced: ['e'] }

  it('하루의 방문 순서를 통째로 바꾼다', () => {
    const next = reorderDay(plan, '2027-01-11', ['c', 'a', 'b'])
    expect(next.days[0].placeIds).toEqual(['c', 'a', 'b'])
    expect(next.days[1]).toBe(plan.days[1])
  })

  it('장소가 빠졌거나 늘었거나 겹친 순서, 같은 순서는 받아들이지 않는다', () => {
    expect(reorderDay(plan, '2027-01-11', ['a', 'b'])).toBe(plan)
    expect(reorderDay(plan, '2027-01-11', ['a', 'b', 'x'])).toBe(plan)
    expect(reorderDay(plan, '2027-01-11', ['a', 'a', 'b'])).toBe(plan)
    expect(reorderDay(plan, '2027-01-11', ['a', 'b', 'c'])).toBe(plan)
    expect(reorderDay(plan, '2027-02-01', ['a'])).toBe(plan)
  })

  it('다른 날짜로 옮기면 원래 날에서 빠지고 그 날 맨 뒤에 들어간다', () => {
    const next = movePlaceToDay(plan, 'b', '2027-01-12')
    expect(next.days.map((d) => d.placeIds)).toEqual([['a', 'c'], ['d', 'b']])
    expect(next.unplaced).toEqual(['e'])
  })

  it('넣지 못한 장소도 날짜로 옮기면 그 날에 들어가고 목록에서 빠진다', () => {
    const next = movePlaceToDay(plan, 'e', '2027-01-12')
    expect(next.days[1].placeIds).toEqual(['d', 'e'])
    expect(next.unplaced).toEqual([])
  })

  it('같은 날이나 없는 날짜, 없는 장소로는 바뀌지 않는다', () => {
    expect(movePlaceToDay(plan, 'a', '2027-01-11')).toBe(plan)
    expect(movePlaceToDay(plan, 'a', '2027-02-01')).toBe(plan)
    expect(movePlaceToDay(plan, 'x', '2027-01-12')).toBe(plan)
  })
})
