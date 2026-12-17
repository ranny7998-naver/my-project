import { describe, expect, it, vi } from 'vitest'

import { resolveGoogleMapsLink } from '@/lib/itinerary/resolve-link'

const PLACE_URL =
  'https://www.google.com/maps/place/%E6%B5%B7%E9%81%8A%E9%A4%A8/@34.6545,135.4290,17z/data=!3d34.654499!4d135.428978'

function redirect(location: string) {
  return { status: 302, headers: new Headers({ location }) }
}

describe('resolveGoogleMapsLink', () => {
  it('짧은 공유 링크를 따라가 장소를 읽는다', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(redirect(PLACE_URL))
    const place = await resolveGoogleMapsLink('해유관 https://maps.app.goo.gl/AbCdEf123', fetchImpl)
    expect(place).toEqual({ name: '海遊館', lat: 34.654499, lng: 135.428978 })
    expect(fetchImpl).toHaveBeenCalledWith('https://maps.app.goo.gl/AbCdEf123', expect.objectContaining({ redirect: 'manual' }))
  })

  it('전체 링크는 네트워크 없이 바로 읽는다', async () => {
    const fetchImpl = vi.fn()
    expect(await resolveGoogleMapsLink(PLACE_URL, fetchImpl)).toEqual({ name: '海遊館', lat: 34.654499, lng: 135.428978 })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('구글 밖으로 넘어가는 리디렉션은 따라가지 않는다', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(redirect('http://169.254.169.254/latest/meta-data'))
      .mockResolvedValueOnce(redirect(PLACE_URL))
    expect(await resolveGoogleMapsLink('https://maps.app.goo.gl/AbCdEf123', fetchImpl)).toBeNull()
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('구글맵 링크가 아니면 요청하지 않고 읽지 못한다', async () => {
    const fetchImpl = vi.fn()
    expect(await resolveGoogleMapsLink('https://example.com/abc', fetchImpl)).toBeNull()
    expect(await resolveGoogleMapsLink('', fetchImpl)).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
