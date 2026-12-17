'use client'

import { useActionState } from 'react'

import { addHotelVisit, type FormState } from '@/app/trips/actions'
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

// Adds one of the trip's 숙소 to a day like a place, at a time the traveller chooses.
// The added stops are listed with the chosen places (see SelectedPlaces).
export function HotelVisits({ trip }: { trip: TripRecord }) {
  const [state, formAction] = useActionState(addHotelVisit.bind(null, trip.id), initialState)
  // A same-day round trip has no 숙소 to add.
  if (trip.stays.length === 0) return null
  const dates = tripDates(trip.arrival, trip.departure)

  return (
    <FieldSet>
      <FieldLegend variant="label">숙소를 일정에 넣기</FieldLegend>
      <FieldDescription>
        숙소도 장소처럼 고르면 날짜와 순서, 시각을 동선에 맞춰 정해 드립니다. 꼭 그 날짜와 시각에 들러야 한다면 둘 다 정하세요. 넣은 숙소는 오른쪽 고른 장소에서 뺄 수 있습니다.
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
              <select id="visit-date" name="date" className={selectClass}>
                <option value="">자동으로 정하기</option>
                {dates.map((d) => (
                  <option key={d} value={d}>
                    {formatDateKo(d)}
                  </option>
                ))}
              </select>
            </Field>
            <Field>
              <FieldLabel htmlFor="visit-at">도착 시각 (비우면 자동)</FieldLabel>
              <Input id="visit-at" name="at" type="time" />
            </Field>
            <Field>
              <FieldLabel htmlFor="visit-minutes">머무는 시간(분)</FieldLabel>
              <Input id="visit-minutes" name="stayMinutes" type="number" min={10} max={720} step={5} defaultValue={60} required />
            </Field>
          </div>
          <FieldError>{state.error}</FieldError>
          <SubmitButton className="w-fit" pendingLabel="넣는 중...">
            숙소 넣기
          </SubmitButton>
        </FieldGroup>
      </form>
    </FieldSet>
  )
}
