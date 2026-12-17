'use client'

import { useActionState } from 'react'

import { addHotelVisit, removeHotelVisit, type FormState } from '@/app/trips/actions'
import { SubmitButton } from '@/components/trips/submit-button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { TripRecord } from '@/lib/trips/record'
import { formatDateKo } from '@/lib/trips/record'

const initialState: FormState = {}

const selectClass =
  'h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50'

function tripDates(arrival: string, departure: string): string[] {
  const dates: string[] = []
  const end = new Date(`${departure.slice(0, 10)}T00:00:00Z`)
  for (let d = new Date(`${arrival.slice(0, 10)}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10))
  }
  return dates
}

// Lets the traveller stop at one of the trip's 숙소 during a day, at a time they choose.
export function HotelVisits({ trip }: { trip: TripRecord }) {
  const [state, formAction] = useActionState(addHotelVisit.bind(null, trip.id), initialState)
  // A same-day round trip has no 숙소 to visit.
  if (trip.stays.length === 0) return null
  const dates = tripDates(trip.arrival, trip.departure)
  const visits = [...trip.hotelVisits].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))

  return (
    <FieldSet>
      <FieldLegend variant="label">숙소에 들르기</FieldLegend>
      <FieldDescription>
        낮에 숙소에 들러 쉬거나 짐을 옮기고 싶을 때, 날짜와 도착할 시각을 정하세요. 그 시각에 맞춰 시간표에 들어갑니다.
      </FieldDescription>
      <form action={formAction}>
        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="visit-stay">숙소</FieldLabel>
              <select id="visit-stay" name="stay" className={selectClass} required>
                {trip.stays.map((s, i) => (
                  <option key={i} value={i}>
                    {s.hotel.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="visit-date">날짜</FieldLabel>
              <select id="visit-date" name="date" className={selectClass} required>
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {formatDateKo(d)}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="visit-at">도착 시각</FieldLabel>
              <Input id="visit-at" name="at" type="time" defaultValue="14:00" required />
            </Field>
            <Field>
              <FieldLabel htmlFor="visit-minutes">머무는 시간(분)</FieldLabel>
              <Input id="visit-minutes" name="stayMinutes" type="number" min={10} max={720} step={5} defaultValue={60} required />
            </Field>
          </div>
          <FieldError>{state.error}</FieldError>
          <SubmitButton className="w-fit" pendingLabel="넣는 중...">
            숙소 들르기 넣기
          </SubmitButton>
        </FieldGroup>
      </form>
      {visits.length > 0 && (
        <ul className="flex flex-col divide-y rounded-xl border">
          {visits.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{v.hotel.name}</p>
                <p className="text-sm text-muted-foreground">
                  {formatDateKo(v.date)} {v.at} 도착 · {v.stayMinutes}분
                </p>
              </div>
              <form action={removeHotelVisit.bind(null, trip.id, v.id)}>
                <SubmitButton size="sm" variant="ghost" aria-label={`${v.hotel.name} ${formatDateKo(v.date)} 들르기 빼기`}>
                  빼기
                </SubmitButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </FieldSet>
  )
}
