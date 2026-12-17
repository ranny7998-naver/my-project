import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { updateTrip } from '@/app/trips/actions'
import { DayTimetable } from '@/components/trips/day-timetable'
import { DAY_KIND_LABELS } from '@/components/trips/labels'
import { HotelVisits } from '@/components/trips/hotel-visits'
import { LinkedPlaceForm } from '@/components/trips/linked-place-form'
import { PlacePicker } from '@/components/trips/place-picker'
import { SelectedPlaces } from '@/components/trips/selected-places'
import { TripActions } from '@/components/trips/trip-actions'
import { TripInfoPanel } from '@/components/trips/trip-info-panel'
import { buttonVariants } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { buildTimetable } from '@/lib/itinerary/schedule'
import { createClient } from '@/lib/supabase/server'
import { describeStays, describeTravelers, formatDateKo, formatDateTimeKo, toInput } from '@/lib/trips/record'
import { getTrip } from '@/lib/trips/repo'

export default async function TripPage({ params }: PageProps<'/trips/[id]'>) {
  const { id } = await params
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect(`/auth/login?next=/trips/${id}`)

  const trip = await getTrip(id)
  if (!trip) notFound()

  const days = buildTimetable(toInput(trip), trip.plan, trip.delays)
  // A saved edit changes these, which remounts the form so it shows the saved values.
  const formKey = JSON.stringify([trip.arrival, trip.departure, trip.stays, trip.travelers, trip.settings])

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-10 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <Link href="/trips" className={buttonVariants({ variant: 'link', size: 'sm', className: 'w-fit px-0' })}>
          ← 내 여행
        </Link>
        <h1 className="font-heading text-2xl font-semibold">{describeStays(trip.stays)}</h1>
        <TripActions tripId={trip.id} title={describeStays(trip.stays)} />
        <p className="text-sm text-muted-foreground">
          {formatDateTimeKo(trip.arrival)} 도착 · {formatDateTimeKo(trip.departure)} 출발 · {describeTravelers(trip.travelers)}
        </p>
      </header>

      <section aria-labelledby="trip-info" className="flex flex-col gap-4">
        <h2 id="trip-info" className="sr-only">
          여행 정보
        </h2>
        <TripInfoPanel action={updateTrip.bind(null, trip.id)} trip={trip} formKey={formKey} />
      </section>

      <section aria-labelledby="timetable" className="flex flex-col gap-4">
        <h2 id="timetable" className="font-heading text-xl font-semibold">
          날짜별 시간표
        </h2>
        <Tabs defaultValue={days[0]?.date}>
          <TabsList className="max-w-full flex-wrap justify-start group-data-horizontal/tabs:h-auto">
            {days.map((d) => (
              <TabsTrigger key={d.date} value={d.date} className="h-7 flex-none px-3">
                {formatDateKo(d.date)} {DAY_KIND_LABELS[d.kind]}
              </TabsTrigger>
            ))}
          </TabsList>
          {days.map((d) => (
            <TabsContent key={d.date} value={d.date} className="pt-4">
              <DayTimetable trip={trip} day={d} />
            </TabsContent>
          ))}
        </Tabs>
      </section>

      <section aria-labelledby="places" className="grid gap-8 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <h2 id="places" className="font-heading text-xl font-semibold">
            장소 고르기
          </h2>
          <PlacePicker trip={trip} />
          <LinkedPlaceForm tripId={trip.id} />
          <HotelVisits trip={trip} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <h2 className="font-heading text-xl font-semibold">고른 장소</h2>
          <SelectedPlaces trip={trip} />
        </div>
      </section>
    </main>
  )
}
