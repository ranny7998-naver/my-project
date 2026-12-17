import { createClient } from '@/lib/supabase/server'

import { TRIP_COLUMNS, toRecord, type TripRecord, type TripRow } from './record'

// Row-level security limits every query to the signed-in user's own trips.

export async function listTrips(): Promise<TripRecord[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('trips')
    .select(TRIP_COLUMNS)
    .order('arrival_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data as TripRow[]).map(toRecord)
}

export async function getTrip(id: string): Promise<TripRecord | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('trips').select(TRIP_COLUMNS).eq('id', id).maybeSingle()
  if (error) return null
  return data ? toRecord(data as TripRow) : null
}
