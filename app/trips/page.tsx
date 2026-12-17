import { redirect } from 'next/navigation'

import { createTrip } from '@/app/trips/actions'
import { TripForm } from '@/components/trips/trip-form'
import { TripList } from '@/components/trips/trip-list'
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
        <TripList
          trips={trips.map((trip) => ({
            id: trip.id,
            title: describeStays(trip.stays),
            description: `${formatDateTimeKo(trip.arrival)} 도착 · ${formatDateTimeKo(trip.departure)} 출발 · ${describeTravelers(trip.travelers)}`,
          }))}
        />
      )}
      <TripForm action={createTrip} />
    </main>
  )
}
