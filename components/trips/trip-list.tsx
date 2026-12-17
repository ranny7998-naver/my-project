'use client'

import Link from 'next/link'
import { useState } from 'react'

import { deleteTrips } from '@/app/trips/actions'
import { SubmitButton } from '@/components/trips/submit-button'
import { Button } from '@/components/ui/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export type TripListItem = { id: string; title: string; description: string }

// 만든 여행 목록. 카드를 누르면 여행으로 들어가고, "선택" 모드에서는 여러 여행을 골라 한 번에 지운다.
export function TripList({ trips }: { trips: TripListItem[] }) {
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [confirming, setConfirming] = useState(false)

  // A trip that is gone after a delete must not stay selected.
  const picked = trips.filter((t) => selected.has(t.id))
  const allPicked = trips.length > 0 && picked.length === trips.length

  const leave = () => {
    setSelecting(false)
    setConfirming(false)
    setSelected(new Set())
  }
  const toggle = (id: string) => {
    setConfirming(false)
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const toggleAll = () => {
    setConfirming(false)
    setSelected(allPicked ? new Set() : new Set(trips.map((t) => t.id)))
  }
  const remove = async (formData: FormData) => {
    await deleteTrips(formData)
    leave()
  }

  return (
    <section aria-labelledby="trip-list" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="trip-list" className="text-sm font-medium text-muted-foreground">
          만든 여행
        </h2>
        {selecting ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={toggleAll}>
              {allPicked ? '전체 해제' : '전체 선택'}
            </Button>
            {confirming ? (
              <form action={remove} className="flex flex-wrap items-center gap-2">
                <span role="alert" className="text-sm text-muted-foreground">
                  {picked.length}개를 지울까요? 되돌릴 수 없습니다.
                </span>
                {picked.map((t) => (
                  <input key={t.id} type="hidden" name="tripId" value={t.id} />
                ))}
                <SubmitButton size="sm" variant="destructive" pendingLabel="삭제 중...">
                  삭제
                </SubmitButton>
                <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(false)}>
                  취소
                </Button>
              </form>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={picked.length === 0}
                onClick={() => setConfirming(true)}
              >
                {picked.length}개 삭제
              </Button>
            )}
            <Button type="button" size="sm" variant="ghost" onClick={leave}>
              완료
            </Button>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => setSelecting(true)}>
            선택
          </Button>
        )}
      </div>
      <ul className="flex flex-col gap-3">
        {trips.map((trip) => {
          const card = (
            <Card className={selecting && selected.has(trip.id) ? 'bg-muted/50 ring-2 ring-primary' : 'transition-colors hover:bg-muted/50'}>
              <CardHeader>
                <CardTitle>{trip.title}</CardTitle>
                <CardDescription>{trip.description}</CardDescription>
              </CardHeader>
            </Card>
          )
          return (
            <li key={trip.id}>
              {selecting ? (
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0 accent-primary"
                    checked={selected.has(trip.id)}
                    onChange={() => toggle(trip.id)}
                    aria-label={`${trip.title} 선택`}
                  />
                  <div className="min-w-0 flex-1">{card}</div>
                </label>
              ) : (
                <Link href={`/trips/${trip.id}`} className="block rounded-xl focus-visible:outline-2">
                  {card}
                </Link>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
