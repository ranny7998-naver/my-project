'use client'

import Link from 'next/link'
import { useState } from 'react'

import { deleteTrip } from '@/app/trips/actions'
import { SubmitButton } from '@/components/trips/submit-button'
import { Button, buttonVariants } from '@/components/ui/button'

// 수정 and 삭제 for one trip. Deleting asks once more, since it cannot be undone.
export function TripActions({ tripId, title }: { tripId: string; title: string }) {
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={`/trips/${tripId}/edit`}
        aria-label={`${title} 수정`}
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        수정
      </Link>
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
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={`${title} 삭제`}
          onClick={() => setConfirming(true)}
        >
          삭제
        </Button>
      )}
    </div>
  )
}
