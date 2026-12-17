'use client'

import { useActionState, useState } from 'react'

import { createTrip, type FormState } from '@/app/trips/actions'
import { SubmitButton } from '@/components/trips/submit-button'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { AGE_GROUPS } from '@/lib/trips/record'

const initialState: FormState = {}

type StayRow = { id: number; link: string; checkIn: string; checkOut: string }

export function NewTripForm() {
  const [state, formAction] = useActionState(createTrip, initialState)
  const [arrival, setArrival] = useState('')
  const [departure, setDeparture] = useState('')
  const [rows, setRows] = useState<StayRow[]>([{ id: 0, link: '', checkIn: '', checkOut: '' }])

  // Arriving and leaving on the same date means no night to sleep, so no 숙소.
  const sameDay = arrival !== '' && arrival.slice(0, 10) === departure.slice(0, 10)

  const update = (id: number, patch: Partial<StayRow>) =>
    setRows((current) => current.map((r) => (r.id === id ? { ...r, ...patch } : r)))

  // Fill blank stay dates from the flight dates so a one-hotel trip needs no extra typing.
  const changeArrival = (value: string) => {
    setArrival(value)
    setRows((current) => current.map((r, i) => (i === 0 && !r.checkIn ? { ...r, checkIn: value.slice(0, 10) } : r)))
  }
  const changeDeparture = (value: string) => {
    setDeparture(value)
    setRows((current) =>
      current.map((r, i) => (i === current.length - 1 && !r.checkOut ? { ...r, checkOut: value.slice(0, 10) } : r))
    )
  }
  const addRow = () =>
    setRows((current) => [
      ...current,
      {
        id: Math.max(...current.map((r) => r.id)) + 1,
        link: '',
        checkIn: current.at(-1)?.checkOut ?? '',
        checkOut: departure.slice(0, 10),
      },
    ])

  return (
    <Card>
      <CardHeader>
        <CardTitle>새 여행 만들기</CardTitle>
        <CardDescription>간사이공항 도착·출발 일시와 숙소를 넣으면 날짜별 시간표를 만들어 드립니다.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction}>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="arrival">간사이공항 도착 일시</FieldLabel>
                <Input
                  id="arrival"
                  name="arrival"
                  type="datetime-local"
                  required
                  value={arrival}
                  onChange={(e) => changeArrival(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="departure">귀국편 출발 일시</FieldLabel>
                <Input
                  id="departure"
                  name="departure"
                  type="datetime-local"
                  required
                  value={departure}
                  onChange={(e) => changeDeparture(e.target.value)}
                />
              </Field>
            </div>
            {sameDay ? (
              <FieldDescription>
                도착과 귀국이 같은 날이라 숙소는 넣지 않습니다. 하루 일정은 공항에서 시작해 공항에서 끝납니다.
              </FieldDescription>
            ) : (
            <FieldSet>
              <FieldLegend variant="label">숙소</FieldLegend>
              <FieldDescription>
                구글맵에서 숙소를 열고 공유 → 링크 복사로 받은 주소를 붙여 넣으세요. 숙소를 옮기면 숙소마다 한 줄씩 넣습니다.
              </FieldDescription>
              <ol className="flex flex-col gap-4">
                {rows.map((row, i) => (
                  <li key={row.id} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
                    <Field>
                      <FieldLabel htmlFor={`stay-link-${row.id}`}>{i + 1}번째 숙소 (구글맵 공유 링크)</FieldLabel>
                      <Input
                        id={`stay-link-${row.id}`}
                        name="stayLink"
                        placeholder="https://maps.app.goo.gl/..."
                        required
                        value={row.link}
                        onChange={(e) => update(row.id, { link: e.target.value })}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={`stay-in-${row.id}`}>체크인</FieldLabel>
                      <Input
                        id={`stay-in-${row.id}`}
                        name="stayCheckIn"
                        type="date"
                        required
                        value={row.checkIn}
                        onChange={(e) => update(row.id, { checkIn: e.target.value })}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={`stay-out-${row.id}`}>체크아웃</FieldLabel>
                      <Input
                        id={`stay-out-${row.id}`}
                        name="stayCheckOut"
                        type="date"
                        required
                        value={row.checkOut}
                        onChange={(e) => update(row.id, { checkOut: e.target.value })}
                      />
                    </Field>
                    {rows.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setRows((current) => current.filter((r) => r.id !== row.id))}
                        aria-label={`${i + 1}번째 숙소 빼기`}
                      >
                        빼기
                      </Button>
                    )}
                  </li>
                ))}
              </ol>
              <Button type="button" variant="outline" size="sm" className="w-fit" onClick={addRow} disabled={rows.length >= 10}>
                숙소 더하기
              </Button>
            </FieldSet>
            )}
            <FieldSet>
              <FieldLegend variant="label">인원과 나이대</FieldLegend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {AGE_GROUPS.map(({ value, label }) => (
                  <Field key={value}>
                    <FieldLabel htmlFor={`travelers-${value}`}>{label}</FieldLabel>
                    <Input
                      id={`travelers-${value}`}
                      name={`travelers-${value}`}
                      type="number"
                      min={0}
                      max={20}
                      defaultValue={value === 'adult' ? 2 : 0}
                    />
                  </Field>
                ))}
              </div>
            </FieldSet>
            <FieldError>{state.error}</FieldError>
            <SubmitButton pendingLabel="만드는 중...">여행 만들기</SubmitButton>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  )
}
