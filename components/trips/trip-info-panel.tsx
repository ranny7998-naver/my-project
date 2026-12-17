'use client'

import { useState } from 'react'

import type { FormState } from '@/app/trips/actions'
import { TripForm } from '@/components/trips/trip-form'
import { Button } from '@/components/ui/button'
import type { TripRecord } from '@/lib/trips/record'

type Props = {
  action: (prev: FormState, formData: FormData) => Promise<FormState>
  trip: TripRecord
  // Changes whenever a saved edit changes the trip, so the form shows the saved values.
  formKey: string
}

// The trip info form is tall, so it stays closed until the user wants to edit and closes again after saving.
export function TripInfoPanel({ action, trip, formKey }: Props) {
  const [open, setOpen] = useState(false)
  const [seenKey, setSeenKey] = useState(formKey)

  // A saved edit changed the trip: close the form even if it was remounted before onSaved ran.
  if (seenKey !== formKey) {
    setSeenKey(formKey)
    setOpen(false)
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => setOpen(true)}>
        여행 정보 수정
      </Button>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => setOpen(false)}>
        닫기
      </Button>
      <TripForm key={formKey} action={action} trip={trip} onSaved={() => setOpen(false)} />
    </div>
  )
}
