-- Each trip sets its own 기상, 출발 and 하루 마감 times, and can plan stops at a 숙소 during the day.
-- Existing trips keep the times that were fixed before (07:30, 09:00, 20:00) and have no 숙소 stops.

alter table public.trips
  add column day_settings jsonb not null default '{"wake": "07:30", "start": "09:00", "end": "20:00"}'::jsonb,
  add column hotel_visits jsonb not null default '[]'::jsonb;
