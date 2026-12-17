import { removeHotelVisit, removePlace, setStay } from '@/app/trips/actions'
import { CHECK_BEFORE_VISIT, KIND_LABELS } from '@/components/trips/labels'
import { SubmitButton } from '@/components/trips/submit-button'
import { Badge } from '@/components/ui/badge'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { stayMinutesOf } from '@/lib/itinerary/schedule'
import type { HotelVisit, TripPlace } from '@/lib/itinerary/types'
import { formatDateKo, type TripRecord } from '@/lib/trips/record'

function PlaceRow({ tripId, place }: { tripId: string; place: TripPlace }) {
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium">{place.name}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <Badge variant="outline">{place.source === 'hotel' ? '숙소' : place.source === 'google-link' ? '직접 추가' : KIND_LABELS[place.kind]}</Badge>
          {!place.hoursKnown && <Badge variant="secondary">{CHECK_BEFORE_VISIT}</Badge>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <form action={setStay.bind(null, tripId, place.id)} className="flex items-center gap-2">
          <label htmlFor={`stay-${place.id}`} className="text-sm whitespace-nowrap text-muted-foreground">
            머무는 시간(분)
          </label>
          <Input
            id={`stay-${place.id}`}
            name="stayMinutes"
            type="number"
            min={10}
            max={720}
            step={5}
            defaultValue={stayMinutesOf(place)}
            className="w-20"
          />
          <SubmitButton size="sm" variant="outline" pendingLabel="...">
            바꾸기
          </SubmitButton>
        </form>
        <form action={removePlace.bind(null, tripId, place.id)}>
          <SubmitButton size="sm" variant="ghost" aria-label={`${place.name} 빼기`}>
            빼기
          </SubmitButton>
        </form>
      </div>
    </li>
  )
}

// A 숙소 added to a day at a chosen time reads like a place in this list.
function VisitRow({ tripId, visit }: { tripId: string; visit: HotelVisit }) {
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate font-medium">{visit.hotel.name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">숙소</Badge>
          <span className="text-sm text-muted-foreground">
            {formatDateKo(visit.date)} {visit.at} 도착 · {visit.stayMinutes}분
          </span>
        </div>
      </div>
      <form action={removeHotelVisit.bind(null, tripId, visit.id)}>
        <SubmitButton size="sm" variant="ghost" aria-label={`${visit.hotel.name} ${formatDateKo(visit.date)} 빼기`}>
          빼기
        </SubmitButton>
      </form>
    </li>
  )
}

export function SelectedPlaces({ trip }: { trip: TripRecord }) {
  const unplaced = new Set(trip.plan.unplaced)
  const scheduled = trip.places.filter((p) => !unplaced.has(p.id))
  const left = trip.places.filter((p) => unplaced.has(p.id))
  const visits = [...trip.hotelVisits].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))

  if (trip.places.length === 0 && visits.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>아직 고른 장소가 없습니다</EmptyTitle>
          <EmptyDescription>추천 장소에서 고르거나 구글맵 링크로 장소를 더하면 시간표가 만들어집니다.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="chosen-places" className="flex flex-col gap-2">
        <h3 id="chosen-places" className="text-sm font-medium">
          고른 장소 {scheduled.length + visits.length}곳
        </h3>
        <ul className="flex flex-col divide-y rounded-xl border">
          {visits.map((v) => (
            <VisitRow key={v.id} tripId={trip.id} visit={v} />
          ))}
          {scheduled.map((p) => (
            <PlaceRow key={p.id} tripId={trip.id} place={p} />
          ))}
        </ul>
      </section>
      {left.length > 0 && (
        <section aria-labelledby="unplaced-places" className="flex flex-col gap-2">
          <h3 id="unplaced-places" className="text-sm font-medium">
            넣지 못한 장소 {left.length}곳
          </h3>
          <p className="text-sm text-muted-foreground">
            하루 마감 안에 들어가지 않은 장소입니다. 다른 장소를 빼거나 머무는 시간을 줄이면 다시 들어갈 수 있습니다.
          </p>
          <ul className="flex flex-col divide-y rounded-xl border border-dashed">
            {left.map((p) => (
              <PlaceRow key={p.id} tripId={trip.id} place={p} />
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
