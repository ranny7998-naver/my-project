import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'

import { updateTrip } from '@/app/trips/actions'
import { TripForm } from '@/components/trips/trip-form'
import { buttonVariants } from '@/components/ui/button'
import { createClient } from '@/lib/supabase/server'
import { getTrip } from '@/lib/trips/repo'

export default async function EditTripPage({ params }: PageProps<'/trips/[id]/edit'>) {
  const { id } = await params
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect(`/auth/login?next=/trips/${id}/edit`)

  const trip = await getTrip(id)
  if (!trip) notFound()

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <Link href={`/trips/${id}`} className={buttonVariants({ variant: 'link', size: 'sm', className: 'w-fit px-0' })}>
        ← 여행으로 돌아가기
      </Link>
      <TripForm action={updateTrip.bind(null, id)} trip={trip} />
    </main>
  )
}
