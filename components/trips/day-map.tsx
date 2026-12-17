'use client'

import 'leaflet/dist/leaflet.css'

import { useEffect, useRef } from 'react'

export type MapStop = { lat: number; lng: number; label: string; name: string; tone: 'hotel' | 'place' | 'meal' }

// Draws the day's 동선: numbered stops, and a straight line along the path from
// 출발지 to 도착지 on OpenStreetMap tiles. Leaflet touches `window`, so it loads in the effect.
export function DayMap({ stops, path }: { stops: MapStop[]; path: { lat: number; lng: number }[] }) {
  const container = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let disposed = false
    let map: import('leaflet').Map | undefined
    import('leaflet').then((L) => {
      if (disposed || !container.current) return
      map = L.map(container.current, { scrollWheelZoom: false })
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자',
      }).addTo(map)
      const points = stops.map((s) => L.latLng(s.lat, s.lng))
      L.polyline(path.map((p) => L.latLng(p.lat, p.lng)), { className: 'day-map-route', weight: 3, opacity: 0.8 }).addTo(map)
      for (const s of stops) {
        L.marker([s.lat, s.lng], {
          title: s.name,
          icon: L.divIcon({
            className: '',
            html: `<span data-tone="${s.tone}" class="day-map-pin">${s.label}</span>`,
            iconSize: [28, 28],
            iconAnchor: [14, 14],
          }),
        })
          // Place names come from outside data; pass a text node so Leaflet never parses them as HTML.
          .bindTooltip(document.createTextNode(s.name) as unknown as HTMLElement)
          .addTo(map)
      }
      if (points.length === 1) map.setView(points[0], 15)
      else map.fitBounds(L.latLngBounds(points), { padding: [24, 24] })
    })
    return () => {
      disposed = true
      map?.remove()
    }
  }, [stops, path])

  return (
    <div
      ref={container}
      role="region"
      aria-label="이날 동선 지도"
      className="isolate h-72 w-full overflow-hidden rounded-xl border lg:h-[28rem]"
    />
  )
}
