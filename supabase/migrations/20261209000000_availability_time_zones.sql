-- Availability is entered in each player's own time zone. Every slot keeps
-- the zone it was entered in, and the site converts it for whoever is looking.
-- Slots saved before this were entered in Adelaide time.

alter table public.availability
  add column time_zone text not null default 'Australia/Adelaide'
    check (char_length(time_zone) between 1 and 64);

comment on column public.availability.weekday is '0 is Sunday, as in JavaScript. In time_zone.';
comment on column public.availability.slot is
  'Half hours from midnight at the start of the day, in time_zone. 48 to 51 run past midnight into the next morning, so a late raid stays on the evening it started.';

drop function public.set_availability(jsonb);

-- Replace the caller's whole week in one go. `slots` is a list like
-- [{"weekday": 4, "slot": 40, "level": "free"}] in time zone `zone`.
-- Runs as the caller, so the policies on availability still apply.
create function public.set_availability(slots jsonb, zone text default 'Australia/Adelaide')
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = zone) then
    raise exception 'Unknown time zone %', zone
      using errcode = 'check_violation';
  end if;
  delete from public.availability where player_id = me;
  insert into public.availability (player_id, weekday, slot, level, time_zone)
  select me, (s ->> 'weekday')::smallint, (s ->> 'slot')::smallint,
    coalesce(s ->> 'level', 'free')::public.availability_level, zone
  from jsonb_array_elements(coalesce(slots, '[]'::jsonb)) s
  on conflict do nothing;
end;
$$;

grant execute on function public.set_availability(jsonb, text) to authenticated;
revoke execute on function public.set_availability(jsonb, text) from anon, public;
