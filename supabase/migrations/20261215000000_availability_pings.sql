-- Pings for officers when a player changes their availability.
--
-- A player's first save never pings. After that, a change pings the GM and
-- officers if it comes 48 hours or more after the save that started the
-- player's current window: their first save, or the last change that pinged.
-- Changes inside the window are quiet. Each ping starts a new window.

create table public.availability_windows (
  player_id  uuid primary key references public.players (id) on delete cascade,
  started_at timestamptz not null default now()
);

comment on table public.availability_windows is
  'When each player''s quiet 48 hours began. Only set_availability writes here.';

alter table public.availability_windows enable row level security;

create table public.availability_pings (
  id         uuid primary key default gen_random_uuid(),
  player_id  uuid not null references public.players (id) on delete cascade,
  changed_at timestamptz not null default now()
);

create index availability_pings_changed_at_idx on public.availability_pings (changed_at desc);

alter table public.availability_pings enable row level security;

create policy "Officers see availability pings"
  on public.availability_pings for select
  to authenticated
  using (public.is_officer());

grant select on public.availability_pings to authenticated;

-- Anyone who already saved a week has had their first save. Their window
-- starts at that save, so a change in the next 48 hours stays quiet.
insert into public.availability_windows (player_id, started_at)
select player_id, max(updated_at)
from public.availability
group by player_id;

-- Replace the caller's whole week in one go, and ping the officers if the
-- week changed and the caller's quiet window is over. Runs as the owner so it
-- can write the windows and pings, and only ever touches the caller's rows.
create or replace function public.set_availability(slots jsonb, zone text default 'Australia/Adelaide')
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

  select coalesce(jsonb_agg(jsonb_build_array(weekday, slot, level, time_zone) order by weekday, slot), '[]')
    into before
    from public.availability where player_id = me;

  delete from public.availability where player_id = me;
  insert into public.availability (player_id, weekday, slot, level, time_zone)
  select me, (s ->> 'weekday')::smallint, (s ->> 'slot')::smallint,
    coalesce(s ->> 'level', 'free')::public.availability_level, zone
  from jsonb_array_elements(coalesce(slots, '[]'::jsonb)) s
  on conflict do nothing;

  select coalesce(jsonb_agg(jsonb_build_array(weekday, slot, level, time_zone) order by weekday, slot), '[]')
    into after
    from public.availability where player_id = me;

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

grant execute on function public.set_availability(jsonb, text) to authenticated;
revoke execute on function public.set_availability(jsonb, text) from anon, public;
