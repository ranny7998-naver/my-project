'use client'

import { useState } from 'react'

import { deleteTrip } from '@/app/trips/actions'
import { SubmitButton } from '@/components/trips/submit-button'
import { Button } from '@/components/ui/button'

// 여행 하나를 지운다. 되돌릴 수 없으므로 한 번 더 묻는다.
export function TripActions({ tripId, title }: { tripId: string; title: string }) {
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="flex flex-wrap items-center gap-2">
      {confirming ? (
        <>
          <span role="alert" className="text-sm text-muted-foreground">
            정말 삭제할까요? 되돌릴 수 없습니다.
          </span>
          <form action={deleteTrip.bind(null, tripId)}>
            <SubmitButton size="sm" variant="destructive" pendingLabel="삭제 중..." aria-label={`${title} 삭제 확인`}>
              삭제
            </SubmitButton>
          </form>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            취소
          </Button>
        </>
      ) : (
        <Button type="button" size="sm" variant="ghost" aria-label={`${title} 삭제`} onClick={() => setConfirming(true)}>
          삭제
        </Button>
      )}
    </div>
  )
}
