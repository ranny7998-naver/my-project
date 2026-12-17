-- Trips: one row per 여행, readable and editable only by its owner.
-- Times are Japan local time (Asia/Tokyo) without a zone.

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  arrival_at timestamp not null,
  departure_at timestamp not null,
  hotel jsonb not null,
  travelers jsonb not null default '[]'::jsonb,
  places jsonb not null default '[]'::jsonb,
  meals jsonb not null default '{}'::jsonb,
  plan jsonb not null default '{"days": [], "unplaced": []}'::jsonb,
  delays jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_departure_after_arrival check (departure_at > arrival_at)
);

create index trips_user_id_idx on public.trips (user_id);

alter table public.trips enable row level security;

revoke all on table public.trips from anon, authenticated;
grant select, insert, update, delete on table public.trips to authenticated;

create policy "Users can read their own trips"
  on public.trips for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own trips"
  on public.trips for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own trips"
  on public.trips for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own trips"
  on public.trips for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Keep created_at fixed and let the database move updated_at on every update.
create function private.set_trip_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end;
$$;

revoke execute on function private.set_trip_updated_at() from public, anon, authenticated;

create trigger trips_set_updated_at
  before update on public.trips
  for each row execute function private.set_trip_updated_at();
