'use client'

import { useActionState } from 'react'

import { addLinkedPlace, type FormState } from '@/app/trips/actions'
import { SubmitButton } from '@/components/trips/submit-button'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

const initialState: FormState = {}

export function LinkedPlaceForm({ tripId }: { tripId: string }) {
  const [state, formAction] = useActionState(addLinkedPlace.bind(null, tripId), initialState)

  return (
    <form action={formAction}>
      <Field data-invalid={Boolean(state.error) || undefined}>
        <FieldLabel htmlFor="link">직접 찾은 장소 (구글맵 공유 링크)</FieldLabel>
        <div className="flex gap-2">
          <Input
            id="link"
            name="link"
            placeholder="https://maps.app.goo.gl/..."
            aria-invalid={Boolean(state.error) || undefined}
            required
          />
          <SubmitButton pendingLabel="읽는 중...">더하기</SubmitButton>
        </div>
        {state.error ? (
          <FieldError>{state.error}</FieldError>
        ) : (
          <FieldDescription>블로그나 구글맵에서 찾은 장소의 공유 링크를 붙여 넣으세요.</FieldDescription>
        )}
      </Field>
    </form>
  )
}
