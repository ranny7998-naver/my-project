import { addDelay, chooseMeal, dropOverCutoff } from '@/app/trips/actions'
import { DayMap, type MapStop } from '@/components/trips/day-map'
import { CHECK_BEFORE_VISIT, DAY_KIND_LABELS, KIND_LABELS, OSM_ATTRIBUTION } from '@/components/trips/labels'
import { SubmitButton } from '@/components/trips/submit-button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { directionsUrl } from '@/lib/itinerary/google-maps'
import type { DayTimetable as Day, LatLng, TimetableItem } from '@/lib/itinerary/types'
import { restaurantsNear } from '@/lib/places/recommend'
import type { TripRecord } from '@/lib/trips/record'

const MEAL_LABELS = { lunch: '점심', dinner: '저녁' } as const

function DirectionsLink({ from, to, name }: { from: LatLng; to: LatLng; name: string }) {
  return (
    <a
      href={directionsUrl(from, to)}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({ size: 'sm' })}
      aria-label={`${name}까지 구글맵으로 길찾기`}
    >
      구글맵으로 길찾기
    </a>
  )
}

function DelayForm({ tripId, date, item }: { tripId: string; date: string; item: TimetableItem }) {
  const id = `delay-${date}-${item.key}`
  return (
    <form action={addDelay.bind(null, tripId, date, item.key)} className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm whitespace-nowrap text-muted-foreground">
        늦어진 시간(분)
      </label>
      <Input id={id} name="minutes" type="number" min={1} max={600} defaultValue={30} className="w-20" />
      <SubmitButton size="sm" variant="outline" pendingLabel="...">
        반영
      </SubmitButton>
    </form>
  )
}

function MealPicker({ tripId, date, item }: { tripId: string; date: string; item: Extract<TimetableItem, { type: 'meal' }> }) {
  if (item.restaurant) {
    return (
      <form action={chooseMeal.bind(null, tripId, date, item.meal, null)}>
        <SubmitButton size="sm" variant="ghost">
          다른 식당 고르기
        </SubmitButton>
      </form>
    )
  }
  const options = restaurantsNear(item.near, 5)
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">이 시각 근처 식당</p>
      <ul className="flex flex-col divide-y rounded-lg border">
        {options.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{r.name}</p>
              <p className="text-xs text-muted-foreground">
                {Math.round(r.distanceKm! * 1000)}m{!r.hoursKnown && ` · ${CHECK_BEFORE_VISIT}`}
              </p>
            </div>
            <form action={chooseMeal.bind(null, tripId, date, item.meal, r.id)}>
              <SubmitButton size="xs" variant="outline" aria-label={`${r.name} 고르기`}>
                고르기
              </SubmitButton>
            </form>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">식당 정보 {OSM_ATTRIBUTION}</p>
    </div>
  )
}

function ItemRow({ trip, day, item, from }: { trip: TripRecord; day: Day; item: TimetableItem; from: LatLng }) {
  const isPlace = item.type === 'place'
  const target = isPlace ? item.place : item.restaurant
  const title = isPlace ? item.place.name : `${MEAL_LABELS[item.meal]}${item.restaurant ? ` · ${item.restaurant.name}` : ''}`
  const hoursUnknown = target ? !target.hoursKnown : false

  return (
    <li
      className="flex flex-col gap-3 py-4 data-[over=true]:opacity-60"
      data-over={item.overCutoff || undefined}
      aria-label={`${item.arriveAt} ${title}`}
    >
      <div className="flex items-start gap-3">
        <span className="w-24 shrink-0 font-mono text-sm tabular-nums">
          {item.arriveAt}–{item.leaveAt}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">
            {item.travelMinutes > 0 && `이동 약 ${item.travelMinutes}분 · `}머무는 시간 {item.stayMinutes}분
          </p>
          <div className="flex flex-wrap gap-1.5">
            {isPlace && <Badge variant="outline">{item.place.source === 'google-link' ? '직접 추가' : KIND_LABELS[item.place.kind]}</Badge>}
            {hoursUnknown && <Badge variant="secondary">{CHECK_BEFORE_VISIT}</Badge>}
            {item.overCutoff && <Badge variant="destructive">하루 마감 {day.cutoff} 넘김</Badge>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:pl-27">
        {target && <DirectionsLink from={from} to={target} name={target.name} />}
        <DelayForm tripId={trip.id} date={day.date} item={item} />
      </div>
      {item.type === 'meal' && (
        <div className="sm:pl-27">
          <MealPicker tripId={trip.id} date={day.date} item={item} />
        </div>
      )}
    </li>
  )
}

function OverCutoffAlert({ trip, day }: { trip: TripRecord; day: Day }) {
  const over = day.items.filter((i): i is Extract<TimetableItem, { type: 'place' }> => i.type === 'place' && i.overCutoff)
  if (over.length === 0) return null
  return (
    <Alert variant="destructive">
      <AlertTitle>하루 마감 {day.cutoff}을 넘기는 장소가 있습니다</AlertTitle>
      <AlertDescription>
        <form action={dropOverCutoff.bind(null, trip.id, day.date)} className="mt-2 flex flex-col gap-2">
          <p>뺄 장소를 고르세요. 고른 장소는 넣지 못한 장소로 옮겨집니다.</p>
          {over.map((i) => (
            <label key={i.key} className="flex items-center gap-2">
              <input type="checkbox" name="placeId" value={i.key} className="size-4 accent-current" />
              {i.place.name} ({i.arriveAt}–{i.leaveAt})
            </label>
          ))}
          <SubmitButton size="sm" variant="destructive" className="w-fit" pendingLabel="빼는 중...">
            고른 장소 빼기
          </SubmitButton>
        </form>
      </AlertDescription>
    </Alert>
  )
}

export function DayTimetable({ trip, day }: { trip: TripRecord; day: Day }) {
  // Each item's directions start where the previous stop ended (the hotel first).
  const route = day.items.reduce<{ from: LatLng[]; stops: MapStop[]; order: number }>(
    (acc, item) => {
      const here = acc.stops.at(-1)!
      const target = item.type === 'place' ? item.place : item.restaurant
      const order = item.type === 'place' ? acc.order + 1 : acc.order
      return {
        from: [...acc.from, { lat: here.lat, lng: here.lng }],
        stops: target
          ? [
              ...acc.stops,
              {
                lat: target.lat,
                lng: target.lng,
                label: item.type === 'place' ? String(order) : '식',
                name: target.name,
                tone: item.type === 'place' ? 'place' : 'meal',
              },
            ]
          : acc.stops,
        order,
      }
    },
    { from: [], stops: [{ ...trip.hotel, label: '숙', name: trip.hotel.name, tone: 'hotel' }], order: 0 }
  )
  const rows = day.items.map((item, i) => (
    <ItemRow key={item.key} trip={trip} day={day} item={item} from={route.from[i]} />
  ))
  const stops = route.stops

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="font-medium">{DAY_KIND_LABELS[day.kind]}</span>
          {day.wakeAt && <span>기상 {day.wakeAt}</span>}
          <span>{day.kind === 'arrival' ? `숙소 출발 ${day.departAt}` : `출발 ${day.departAt}`}</span>
          {day.airportLeaveAt ? <span>공항으로 출발 {day.airportLeaveAt}</span> : <span>하루 마감 {day.cutoff}</span>}
        </div>
        <OverCutoffAlert trip={trip} day={day} />
        {rows.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>이날은 일정이 없습니다</EmptyTitle>
              <EmptyDescription>
                {day.kind === 'departure'
                  ? `${day.airportLeaveAt}에 공항으로 출발합니다.`
                  : '장소를 더 고르면 이날에도 일정이 들어갑니다.'}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ol className="flex flex-col divide-y">{rows}</ol>
        )}
      </div>
      <DayMap stops={stops} />
    </div>
  )
}
