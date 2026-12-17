import { addSight } from '@/app/trips/actions'
import { KIND_LABELS } from '@/components/trips/labels'
import { SubmitButton } from '@/components/trips/submit-button'
import { Badge } from '@/components/ui/badge'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { recommendSights, type Area } from '@/lib/places/recommend'
import { KANSAI_AIRPORT } from '@/lib/itinerary/schedule'
import type { LatLng } from '@/lib/itinerary/types'
import type { TripRecord } from '@/lib/trips/record'

type Range = { value: string; label: string; area: Area; hotels: LatLng[]; from: string }

// One "{숙소} 주변" range per hotel, then the two city ranges measured from the nearest hotel.
function rangesOf(trip: TripRecord): Range[] {
  const hotels = trip.stays.map((s) => s.hotel)
  // A same-day round trip has no hotel, so distances are measured from the airport.
  if (hotels.length === 0) {
    return [
      { value: 'osaka', label: '오사카 주요 명소', area: 'osaka', hotels: [KANSAI_AIRPORT], from: '공항' },
      { value: 'kyoto', label: '교토 주요 명소', area: 'kyoto', hotels: [KANSAI_AIRPORT], from: '공항' },
    ]
  }
  return [
    ...hotels.map((h, i) => ({ value: `stay-${i}`, label: `${h.name} 주변`, area: 'nearby' as const, hotels: [h], from: '숙소' })),
    { value: 'osaka', label: '오사카 주요 명소', area: 'osaka', hotels, from: '가까운 숙소' },
    { value: 'kyoto', label: '교토 주요 명소', area: 'kyoto', hotels, from: '가까운 숙소' },
  ]
}

export function PlacePicker({ trip }: { trip: TripRecord }) {
  const chosen = new Set(trip.places.map((p) => p.id))
  const ranges = rangesOf(trip)

  return (
    <Tabs defaultValue={ranges[0].value}>
      <TabsList className="max-w-full flex-wrap justify-start group-data-horizontal/tabs:h-auto">
        {ranges.map((a) => (
          <TabsTrigger key={a.value} value={a.value} className="h-7 flex-none px-3">
            {a.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {ranges.map((area) => {
        const places = recommendSights(area.area, area.hotels)
        return (
          <TabsContent key={area.value} value={area.value}>
            {places.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>추천할 장소가 없습니다</EmptyTitle>
                  <EmptyDescription>
                    {area.area === 'nearby'
                      ? '숙소 3km 안에 받아 둔 명소가 없습니다. 오사카나 교토 주요 명소에서 골라 보세요.'
                      : '추천 장소를 불러오지 못했습니다.'}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <ul className="flex max-h-[28rem] flex-col divide-y overflow-y-auto rounded-xl border">
                {places.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        {p.name !== p.originalName && `${p.originalName} · `}
                        {KIND_LABELS[p.kind]} · {area.from}에서 {p.distanceKm!.toFixed(1)}km
                      </p>
                    </div>
                    {chosen.has(p.id) ? (
                      <Badge variant="secondary">고름</Badge>
                    ) : (
                      <form action={addSight.bind(null, trip.id, p.id)}>
                        <SubmitButton size="sm" variant="outline" pendingLabel="넣는 중..." aria-label={`${p.name} 고르기`}>
                          고르기
                        </SubmitButton>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        )
      })}
    </Tabs>
  )
}
