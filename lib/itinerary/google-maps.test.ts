import { describe, expect, it } from 'vitest'

import { directionsUrl, isGoogleMapsHost, parseGoogleMapsUrl } from '@/lib/itinerary/google-maps'

describe('parseGoogleMapsUrl', () => {
  it('장소 링크에서 이름과 핀 좌표를 읽는다', () => {
    const url =
      'https://www.google.com/maps/place/%E4%B8%80%E8%98%AD+%E9%81%93%E9%A0%93%E5%A0%80%E5%BA%97/@34.6689,135.5003,17z/data=!3m1!4b1!4m6!3m5!1s0x6000e7136a9f2b1d:0x1!8m2!3d34.6688606!4d135.5025491!16s%2Fg%2F1tf1'
    expect(parseGoogleMapsUrl(url)).toEqual({ name: '一蘭 道頓堀店', lat: 34.6688606, lng: 135.5025491 })
  })

  it('핀 좌표가 없으면 지도 중심 좌표를 쓴다', () => {
    const url = 'https://www.google.com/maps/place/Kiyomizu-dera/@34.9948561,135.7850463,17z'
    expect(parseGoogleMapsUrl(url)).toEqual({ name: 'Kiyomizu-dera', lat: 34.9948561, lng: 135.7850463 })
  })

  it('검색어와 좌표가 담긴 q 링크도 읽는다', () => {
    const url = 'https://maps.google.com/?q=%E9%87%91%E9%96%A3%E5%AF%BA&ll=35.0394,135.7292'
    expect(parseGoogleMapsUrl(url)).toEqual({ name: '金閣寺', lat: 35.0394, lng: 135.7292 })
  })

  it('구글맵이 아닌 링크나 좌표가 없는 링크는 읽지 못한다', () => {
    expect(parseGoogleMapsUrl('https://example.com/maps/place/x/@34.1,135.1,17z')).toBeNull()
    expect(parseGoogleMapsUrl('https://www.google.com/maps/place/Somewhere')).toBeNull()
    expect(parseGoogleMapsUrl('not a url')).toBeNull()
  })

  it('이름의 퍼센트 인코딩이 깨져 있어도 예외 없이 좌표를 읽는다', () => {
    const parsed = parseGoogleMapsUrl('https://www.google.com/maps/place/%E0%A4%A/@35.0,135.7,17z')
    expect(parsed).toMatchObject({ lat: 35.0, lng: 135.7 })
  })
})

describe('isGoogleMapsHost', () => {
  it('구글 도메인만 받고 google.로 시작하는 다른 도메인은 받지 않는다', () => {
    for (const host of ['google.com', 'www.google.com', 'maps.google.com', 'www.google.co.jp', 'www.google.co.kr', 'maps.app.goo.gl']) {
      expect(isGoogleMapsHost(host)).toBe(true)
    }
    for (const host of ['google.attacker.com', 'www.google.evil.co.jp', 'google.localhost', 'google.internal.corp']) {
      expect(isGoogleMapsHost(host)).toBe(false)
    }
  })
})

describe('directionsUrl', () => {
  it('이전 장소에서 다음 장소까지 대중교통 길안내 링크를 만든다', () => {
    const url = new URL(directionsUrl({ lat: 34.6665, lng: 135.5013 }, { lat: 34.6873, lng: 135.5262 }))
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/')
    expect(url.searchParams.get('api')).toBe('1')
    expect(url.searchParams.get('origin')).toBe('34.6665,135.5013')
    expect(url.searchParams.get('destination')).toBe('34.6873,135.5262')
    expect(url.searchParams.get('travelmode')).toBe('transit')
  })
})
