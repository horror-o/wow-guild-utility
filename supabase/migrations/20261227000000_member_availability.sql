-- Members fill in availability too. Guildies still levelling to 60, and pugs,
-- can save their usual week the same way raiders do. Best times only counts
-- raiders and up, and the officer download marks member weeks as extra. A
-- member who is made a raider counts straight away, as the rows are theirs.
--
-- Members' changes don't ping the officers. For members, saving availability
-- keeps their characters on the roster, the same as a raid signup.

drop trigger availability_raiders_only on public.availability;
drop function public.check_availability_raider();

-- Same as before, except the quiet window and pings are for raiders only.
create or replace function public.set_availability(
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

  if not public.is_raider() then
    return;
  end if;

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

-- Same as before, except a member's last availability save counts as activity.
create or replace function public.character_activity()
returns table (character_id uuid, last_active timestamptz, hidden_from timestamptz, delete_from timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    a.last_active,
    a.last_active + w.allowed,
    a.last_active + w.allowed + interval '6 months'
  from public.characters c
  join public.players p on p.id = c.owner_id
  cross join lateral (
    select max(av.updated_at) as saved
    from public.availability av
    where av.player_id = c.owner_id and p.role = 'member'
  ) v
  cross join lateral (
    select greatest(c.created_at, max(r.starts_at), max(s.created_at), v.saved) as last_active
    from public.raid_signups s
    join public.raids r on r.id = s.raid_id
    where s.character_id = c.id
  ) a
  cross join lateral (
    select case when p.role = 'member' then interval '6 weeks' else interval '16 weeks' end as allowed
  ) w
$$;
