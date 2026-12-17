import { ChevronDown, ChevronUp } from 'lucide-react'

import { addDelay, chooseMeal, dropOverCutoff, movePlaceInDay, movePlaceToDate } from '@/app/trips/actions'
import { DayMap, type MapStop } from '@/components/trips/day-map'
import { CHECK_BEFORE_VISIT, DAY_KIND_LABELS, KIND_LABELS, OSM_ATTRIBUTION } from '@/components/trips/labels'
import { DragHandle, SortableRows, type TimetableRow } from '@/components/trips/sortable-rows'
import { SubmitButton } from '@/components/trips/submit-button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { Input } from '@/components/ui/input'
import { directionsUrl } from '@/lib/itinerary/google-maps'
import type { DayTimetable as Day, Endpoint, LatLng, TimetableItem } from '@/lib/itinerary/types'
import { restaurantsNear } from '@/lib/places/recommend'
import { formatDateKo, type TripRecord } from '@/lib/trips/record'

const MEAL_LABELS = { lunch: '점심', dinner: '저녁' } as const

const overLabel = (day: Day) => (day.kind === 'departure' ? `공항 도착 ${day.cutoff}에 늦음` : `하루 마감 ${day.cutoff} 넘김`)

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

function MoveButtons({
  tripId,
  date,
  item,
  canUp,
  canDown,
}: {
  tripId: string
  date: string
  item: Extract<TimetableItem, { type: 'place' }>
  canUp: boolean
  canDown: boolean
}) {
  const name = item.place.name
  return (
    <div className="flex shrink-0 gap-1">
      <DragHandle name={name} />
      <form action={movePlaceInDay.bind(null, tripId, date, item.key, -1)}>
        <SubmitButton size="icon-sm" variant="outline" disabled={!canUp} aria-label={`${name} 한 칸 앞으로`}>
          <ChevronUp />
        </SubmitButton>
      </form>
      <form action={movePlaceInDay.bind(null, tripId, date, item.key, 1)}>
        <SubmitButton size="icon-sm" variant="outline" disabled={!canDown} aria-label={`${name} 한 칸 뒤로`}>
          <ChevronDown />
        </SubmitButton>
      </form>
    </div>
  )
}

// Moves a place to the end of another day.
function MoveToDay({
  tripId,
  date,
  dates,
  item,
}: {
  tripId: string
  date: string
  dates: string[]
  item: Extract<TimetableItem, { type: 'place' }>
}) {
  const others = dates.filter((d) => d !== date)
  if (others.length === 0) return null
  const id = `move-${date}-${item.key}`
  return (
    <form action={movePlaceToDate.bind(null, tripId, item.key)} className="flex items-center gap-2">
      <label htmlFor={id} className="text-sm whitespace-nowrap text-muted-foreground">
        다른 날로
      </label>
      <select
        id={id}
        name="toDate"
        defaultValue={others[0]}
        className="h-8 rounded-2xl border border-transparent bg-input/50 px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
      >
        {others.map((d) => (
          <option key={d} value={d}>
            {formatDateKo(d)}
          </option>
        ))}
      </select>
      <SubmitButton size="sm" variant="outline" pendingLabel="...">
        옮기기
      </SubmitButton>
    </form>
  )
}

const stopOf = (item: TimetableItem) =>
  item.type === 'place' ? item.place : item.type === 'hotel' ? item.hotel : item.restaurant

const titleOf = (item: TimetableItem) =>
  item.type === 'place'
    ? item.place.name
    : item.type === 'hotel'
      ? `숙소 · ${item.hotel.name}`
      : `${MEAL_LABELS[item.meal]}${item.restaurant ? ` · ${item.restaurant.name}` : ''}`

// The inside of one timetable row; the row's <li> belongs to SortableRows.
function ItemRow({
  trip,
  day,
  item,
  from,
  canMoveUp,
  canMoveDown,
}: {
  trip: TripRecord
  day: Day
  item: TimetableItem
  from: LatLng
  canMoveUp: boolean
  canMoveDown: boolean
}) {
  const isPlace = item.type === 'place'
  const target = stopOf(item)
  const title = titleOf(item)
  const hoursUnknown = item.type !== 'hotel' && target && 'hoursKnown' in target ? !target.hoursKnown : false
  const dates = trip.plan.days.map((d) => d.date)

  return (
    <>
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
            {item.type === 'hotel' && <Badge variant="outline">숙소</Badge>}
            {isPlace && <Badge variant="outline">{item.place.source === 'hotel' ? '숙소' : item.place.source === 'google-link' ? '직접 추가' : KIND_LABELS[item.place.kind]}</Badge>}
            {hoursUnknown && <Badge variant="secondary">{CHECK_BEFORE_VISIT}</Badge>}
            {item.overCutoff && <Badge variant="destructive">{overLabel(day)}</Badge>}
          </div>
        </div>
        {item.type === 'place' && (
          <MoveButtons tripId={trip.id} date={day.date} item={item} canUp={canMoveUp} canDown={canMoveDown} />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 sm:pl-27">
        {target && <DirectionsLink from={from} to={target} name={target.name} />}
        <DelayForm tripId={trip.id} date={day.date} item={item} />
        {item.type === 'place' && <MoveToDay tripId={trip.id} date={day.date} dates={dates} item={item} />}
      </div>
      {item.type === 'meal' && (
        <div className="sm:pl-27">
          <MealPicker tripId={trip.id} date={day.date} item={item} />
        </div>
      )}
    </>
  )
}

function OverCutoffAlert({ trip, day }: { trip: TripRecord; day: Day }) {
  const over = day.items.filter((i): i is Extract<TimetableItem, { type: 'place' }> => i.type === 'place' && i.overCutoff)
  if (over.length === 0) return null
  return (
    <Alert variant="destructive">
      <AlertTitle>
        {day.kind === 'departure' ? `공항 도착 ${day.cutoff}에 늦는 장소가 있습니다` : `하루 마감 ${day.cutoff}을 넘기는 장소가 있습니다`}
      </AlertTitle>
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

const sameSpot = (a: LatLng, b: LatLng) => a.lat === b.lat && a.lng === b.lng
const endpointLabel = (p: Endpoint) => (p.kind === 'airport' ? '공' : '숙')

function EndpointRow({
  time,
  title,
  detail,
  late,
  directions,
}: {
  time: string
  title: string
  detail?: string
  late?: string
  directions?: { from: LatLng; to: Endpoint }
}) {
  return (
    <li className="flex flex-col gap-3 py-4" aria-label={`${time} ${title}`}>
      <div className="flex items-start gap-3">
        <span className="w-24 shrink-0 font-mono text-sm tabular-nums">{time}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="font-medium">{title}</p>
          {detail && <p className="text-sm text-muted-foreground">{detail}</p>}
          {late && (
            <div>
              <Badge variant="destructive">{late}</Badge>
            </div>
          )}
        </div>
      </div>
      {directions && (
        <div className="sm:pl-27">
          <DirectionsLink from={directions.from} to={directions.to} name={directions.to.name} />
        </div>
      )}
    </li>
  )
}

export function DayTimetable({ trip, day }: { trip: TripRecord; day: Day }) {
  // Each item's directions start where the previous stop ended (출발지 first).
  const route = day.items.reduce<{ from: LatLng[]; stops: MapStop[]; order: number }>(
    (acc, item) => {
      const here = acc.stops.at(-1)!
      const target = stopOf(item)
      const order = item.type === 'place' ? acc.order + 1 : acc.order
      return {
        from: [...acc.from, { lat: here.lat, lng: here.lng }],
        stops: target
          ? [
              ...acc.stops,
              {
                lat: target.lat,
                lng: target.lng,
                label: item.type === 'place' ? String(order) : item.type === 'hotel' ? '숙' : '식',
                name: target.name,
                tone: item.type === 'place' ? 'place' : item.type === 'hotel' ? 'hotel' : 'meal',
              },
            ]
          : acc.stops,
        order,
      }
    },
    { from: [], stops: [{ lat: day.from.lat, lng: day.from.lng, label: endpointLabel(day.from), name: day.from.name, tone: 'hotel' }], order: 0 }
  )
  const lastStop = route.stops.at(-1)!
  // Only places can be reordered; meals and 숙소 stops are slotted by the clock.
  const placeKeys = day.items.filter((i) => i.type === 'place').map((i) => i.key)
  const rows: TimetableRow[] = day.items.map((item, i) => ({
    key: item.key,
    label: `${item.arriveAt} ${titleOf(item)}`,
    over: item.overCutoff,
    sortable: item.type === 'place',
    content: (
      <ItemRow
        trip={trip}
        day={day}
        item={item}
        from={route.from[i]}
        canMoveUp={placeKeys.indexOf(item.key) > 0}
        canMoveDown={placeKeys.indexOf(item.key) >= 0 && placeKeys.indexOf(item.key) < placeKeys.length - 1}
      />
    ),
  }))
  // A day that stays at one hotel with nothing planned has no route to show.
  const idle = rows.length === 0 && sameSpot(day.from, day.to)
  const path = [...route.stops, { lat: day.to.lat, lng: day.to.lng }]
  const stops = sameSpot(lastStop, day.to) || sameSpot(route.stops[0], day.to)
    ? route.stops
    : [...route.stops, { lat: day.to.lat, lng: day.to.lng, label: endpointLabel(day.to), name: day.to.name, tone: 'hotel' as const }]

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span className="font-medium">{DAY_KIND_LABELS[day.kind]}</span>
          {day.wakeAt && <span>기상 {day.wakeAt}</span>}
          <span>
            {day.from.name} 출발 {day.departAt}
          </span>
          {day.kind === 'departure' ? <span>공항 도착 {day.cutoff}까지</span> : <span>하루 마감 {day.cutoff}</span>}
        </div>
        <OverCutoffAlert trip={trip} day={day} />
        {idle ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>이날은 일정이 없습니다</EmptyTitle>
              <EmptyDescription>장소를 더 고르면 이날에도 일정이 들어갑니다.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <SortableRows
            tripId={trip.id}
            date={day.date}
            rows={rows}
            start={<EndpointRow time={day.departAt} title={`${day.from.name} 출발`} />}
            end={
              <EndpointRow
                time={day.arriveAt}
                title={`${day.to.name} 도착`}
                detail={day.arriveTravelMinutes > 0 ? `이동 약 ${day.arriveTravelMinutes}분` : undefined}
                late={day.kind === 'departure' && day.arriveAt > day.cutoff ? overLabel(day) : undefined}
                directions={{ from: lastStop, to: day.to }}
              />
            }
          />
        )}
      </div>
      <DayMap stops={stops} path={path} />
    </div>
  )
}
