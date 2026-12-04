-- When each player can usually raid.
--
-- A player marks half hour slots in a normal raid week, in Adelaide time, as
-- free or free if needed. Raid leaders, officers and the GM see everyone's
-- slots and use them to pick raid nights. Members only see their own.

create type public.availability_level as enum ('free', 'maybe');

create table public.availability (
  player_id  uuid not null references public.players (id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),
  slot       smallint not null check (slot between 0 and 51),
  level      public.availability_level not null default 'free',
  updated_at timestamptz not null default now(),
  primary key (player_id, weekday, slot)
);

comment on column public.availability.weekday is '0 is Sunday, as in JavaScript.';
comment on column public.availability.slot is
  'Half hours from midnight at the start of the day, Adelaide time. 48 to 51 run past midnight into the next morning, so a late raid stays on the evening it started.';

alter table public.availability enable row level security;

create policy "Players and leaders see availability"
  on public.availability for select
  to authenticated
  using (player_id = auth.uid() or public.is_raid_leader_or_above());

create policy "Players add their own availability"
  on public.availability for insert
  to authenticated
  with check (player_id = auth.uid());

create policy "Players clear their own availability"
  on public.availability for delete
  to authenticated
  using (player_id = auth.uid());

grant select, insert, delete on public.availability to authenticated;

-- Replace the caller's whole week in one go. `slots` is a list like
-- [{"weekday": 4, "slot": 40, "level": "free"}]. Runs as the caller, so the
-- policies above still apply.
create function public.set_availability(slots jsonb)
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
  delete from public.availability where player_id = me;
  insert into public.availability (player_id, weekday, slot, level)
  select me, (s ->> 'weekday')::smallint, (s ->> 'slot')::smallint,
    coalesce(s ->> 'level', 'free')::public.availability_level
  from jsonb_array_elements(coalesce(slots, '[]'::jsonb)) s
  on conflict do nothing;
end;
$$;

grant execute on function public.set_availability(jsonb) to authenticated;
revoke execute on function public.set_availability(jsonb) from anon, public;
