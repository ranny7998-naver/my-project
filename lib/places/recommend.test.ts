import { afterEach, describe, expect, it, vi } from 'vitest'

import { recommendSights, restaurantsNear } from '@/lib/places/recommend'

const namba = { lat: 34.6665, lng: 135.5013 }

afterEach(() => vi.unstubAllGlobals())

describe('recommendSights', () => {
  it('교토 주요 명소 상위에 기요미즈데라, 로쿠온지, 후시미 이나리 신사가 있다', () => {
    const top = recommendSights('kyoto', [namba]).slice(0, 5).map((p) => p.originalName)
    expect(top).toEqual(expect.arrayContaining(['清水寺', '鹿苑寺', '伏見稲荷大社']))
  })

  it('오사카 주요 명소에 오사카성, 유니버설 스튜디오 재팬, 도톤보리, 가이유칸이 있다', () => {
    const names = recommendSights('osaka', [namba]).map((p) => p.name)
    for (const name of ['오사카성', '유니버설 스튜디오 재팬', '도톤보리', '해유관']) {
      expect(names).toContain(name)
    }
  })

  it('숙소 주변은 숙소에서 3km 안의 장소만 인기순으로 보여 준다', () => {
    const nearby = recommendSights('nearby', [namba])
    expect(nearby.length).toBeGreaterThan(0)
    expect(nearby.map((p) => p.name)).toContain('도톤보리')
    expect(nearby.map((p) => p.name)).not.toContain('유니버설 스튜디오 재팬')
    for (const p of nearby) expect(p.distanceKm).toBeLessThanOrEqual(3)
  })

  it('숙소가 여러 곳이면 주요 명소의 거리는 가장 가까운 숙소 기준이다', () => {
    const kyotoHotel = { lat: 35.0037, lng: 135.7588 }
    const fromOsaka = recommendSights('kyoto', [namba]).find((p) => p.originalName === '清水寺')!
    const fromBoth = recommendSights('kyoto', [namba, kyotoHotel]).find((p) => p.originalName === '清水寺')!
    expect(fromOsaka.distanceKm).toBeGreaterThan(30)
    expect(fromBoth.distanceKm).toBeLessThan(5)
  })

  it('외부 장소 API에 접속하지 않고 받아 둔 데이터로 추천한다', () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error('offline')))
    vi.stubGlobal('fetch', fetchSpy)
    expect(recommendSights('kyoto', [namba]).length).toBeGreaterThan(0)
    expect(restaurantsNear(namba).length).toBeGreaterThan(0)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('Wikidata 관광지는 영업시간을 모르므로 방문 전 확인 필요로 표시된다', () => {
    const list = recommendSights('osaka', [namba])
    expect(list.length).toBeGreaterThan(0)
    expect(list.every((p) => p.hoursKnown === false)).toBe(true)
  })
})

describe('restaurantsNear', () => {
  it('가까운 식당부터 보여 준다', () => {
    const list = restaurantsNear(namba, 5)
    expect(list).toHaveLength(5)
    expect(list.every((p) => p.kind === 'restaurant')).toBe(true)
    const distances = list.map((p) => p.distanceKm!)
    expect(distances).toEqual([...distances].sort((a, b) => a - b))
    expect(distances[4]).toBeLessThan(1)
  })
})
