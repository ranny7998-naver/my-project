import Link from 'next/link'
import { redirect } from 'next/navigation'

import { createTrip } from '@/app/trips/actions'
import { TripActions } from '@/components/trips/trip-actions'
import { TripForm } from '@/components/trips/trip-form'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { createClient } from '@/lib/supabase/server'
import { describeStays, describeTravelers, formatDateTimeKo } from '@/lib/trips/record'
import { listTrips } from '@/lib/trips/repo'

export default async function TripsPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/auth/login?next=/trips')

  const trips = await listTrips()

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <h1 className="font-heading text-2xl font-semibold">내 여행</h1>
      {trips.length > 0 && (
        <section aria-labelledby="trip-list" className="flex flex-col gap-3">
          <h2 id="trip-list" className="text-sm font-medium text-muted-foreground">
            만든 여행
          </h2>
          <ul className="flex flex-col gap-3">
            {trips.map((trip) => (
              <li key={trip.id} className="flex flex-col gap-2">
                <Link href={`/trips/${trip.id}`} className="block rounded-xl focus-visible:outline-2">
                  <Card className="transition-colors hover:bg-muted/50">
                    <CardHeader>
                      <CardTitle>{describeStays(trip.stays)}</CardTitle>
                      <CardDescription>
                        {formatDateTimeKo(trip.arrival)} 도착 · {formatDateTimeKo(trip.departure)} 출발 ·{' '}
                        {describeTravelers(trip.travelers)}
                      </CardDescription>
                    </CardHeader>
                  </Card>
                </Link>
                <TripActions tripId={trip.id} title={describeStays(trip.stays)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <TripForm action={createTrip} />
    </main>
  )
}
