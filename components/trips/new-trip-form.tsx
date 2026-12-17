'use client'

import { useActionState } from 'react'

import { createTrip, type FormState } from '@/app/trips/actions'
import { SubmitButton } from '@/components/trips/submit-button'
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

export function NewTripForm() {
  const [state, formAction] = useActionState(createTrip, initialState)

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
                <Input id="arrival" name="arrival" type="datetime-local" required />
              </Field>
              <Field>
                <FieldLabel htmlFor="departure">귀국편 출발 일시</FieldLabel>
                <Input id="departure" name="departure" type="datetime-local" required />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="hotelLink">숙소 (구글맵 공유 링크)</FieldLabel>
              <Input id="hotelLink" name="hotelLink" placeholder="https://maps.app.goo.gl/..." required />
              <FieldDescription>구글맵에서 숙소를 열고 공유 → 링크 복사로 받은 주소를 붙여 넣으세요.</FieldDescription>
            </Field>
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
