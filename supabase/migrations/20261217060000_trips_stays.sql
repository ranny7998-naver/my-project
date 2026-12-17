-- A trip can now have several hotels, one per 숙소 기간 (check-in to check-out date).
-- Existing trips keep their single hotel as one stay covering the whole trip.

alter table public.trips add column stays jsonb;

update public.trips
set stays = jsonb_build_array(
  jsonb_build_object(
    'hotel', hotel,
    'checkIn', to_char(arrival_at, 'YYYY-MM-DD'),
    'checkOut', to_char(departure_at, 'YYYY-MM-DD')
  )
);

alter table public.trips
  alter column stays set not null,
  add constraint trips_stays_not_empty check (jsonb_typeof(stays) = 'array' and jsonb_array_length(stays) > 0),
  drop column hotel;
