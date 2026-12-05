-- Some players' availability alternates over two weeks. They fill in a
-- Week A and a Week B instead of one usual week. Week A is the raid week
-- starting Thursday 10 December 2026, and every second week after it.
-- Everyone else keeps one week that repeats.

alter table public.availability
  add column cycle_week smallint not null default 0 check (cycle_week between 0 and 2);

comment on column public.availability.cycle_week is
  '0 is every week. 1 is Week A, the raid week from Thursday 10 December 2026 and every second week after. 2 is Week B.';

alter table public.availability drop constraint availability_pkey;
alter table public.availability add primary key (player_id, cycle_week, weekday, slot);

drop function public.set_availability(jsonb, text);

-- Replace the caller's availability in one go. `slots` is a list like
-- [{"weekday": 4, "slot": 40, "level": "free"}] in time zone `zone`. With no
-- `week_b`, `slots` is every week. With `week_b`, `slots` is Week A and
-- `week_b` is Week B.
--
-- Pings the officers if the availability changed and the caller's quiet
-- window is over. One usual week counts as the same in Week A and Week B, so
-- splitting it into two matching weeks is not a change. Runs as the owner so
-- it can write the windows and pings, and only ever touches the caller's rows.
create function public.set_availability(
  slots jsonb,
  zone text default 'Australia/Adelaide',
  week_b jsonb default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  before jsonb;
  after jsonb;
  started timestamptz;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = zone) then
    raise exception 'Unknown time zone %', zone
      using errcode = 'check_violation';
  end if;

  select coalesce(jsonb_agg(jsonb_build_array(w, a.weekday, a.slot, a.level, a.time_zone)
      order by w, a.weekday, a.slot), '[]')
    into before
    from public.availability a,
      unnest(case when a.cycle_week = 0 then array[1, 2] else array[a.cycle_week] end) w
    where a.player_id = me;

  delete from public.availability where player_id = me;
  insert into public.availability (player_id, cycle_week, weekday, slot, level, time_zone)
  select me, case when week_b is null then 0 else 1 end,
    (s ->> 'weekday')::smallint, (s ->> 'slot')::smallint,
    coalesce(s ->> 'level', 'free')::public.availability_level, zone
  from jsonb_array_elements(coalesce(slots, '[]'::jsonb)) s
  union all
  select me, 2, (s ->> 'weekday')::smallint, (s ->> 'slot')::smallint,
    coalesce(s ->> 'level', 'free')::public.availability_level, zone
  from jsonb_array_elements(coalesce(week_b, '[]'::jsonb)) s
  on conflict do nothing;

  select coalesce(jsonb_agg(jsonb_build_array(w, a.weekday, a.slot, a.level, a.time_zone)
      order by w, a.weekday, a.slot), '[]')
    into after
    from public.availability a,
      unnest(case when a.cycle_week = 0 then array[1, 2] else array[a.cycle_week] end) w
    where a.player_id = me;

  if before = after then
    return;
  end if;

  select started_at into started from public.availability_windows where player_id = me for update;
  if not found then
    -- The first save with anything in it.
    if after <> '[]'::jsonb then
      insert into public.availability_windows (player_id) values (me) on conflict do nothing;
    end if;
  elsif now() - started >= interval '48 hours' then
    insert into public.availability_pings (player_id) values (me);
    update public.availability_windows set started_at = now() where player_id = me;
  end if;
end;
$$;

grant execute on function public.set_availability(jsonb, text, jsonb) to authenticated;
revoke execute on function public.set_availability(jsonb, text, jsonb) from anon, public;
