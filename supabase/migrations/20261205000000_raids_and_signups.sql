-- Raids, signups and reserves.
--
-- Officers schedule raids. Players sign up one of their characters and say if
-- they are coming. Raid leaders, officers and the GM then put people in the
-- team; everyone else signed up is a reserve, kept in signup order until a
-- leader reorders them.

-- Instances -------------------------------------------------------------------

-- A settings list rather than an enum, like wow_classes.
create table public.raid_instances (
  name       text primary key,
  size       int not null check (size between 5 and 40),
  sort_order int not null default 0
);

insert into public.raid_instances (name, size, sort_order) values
  ('Barrow Deeps', 10, 1),
  ('Hyjal Summit', 20, 2),
  ('Onyxia''s Lair', 40, 3);

alter table public.raid_instances enable row level security;

create policy "Instances are visible to everyone"
  on public.raid_instances for select
  to anon, authenticated
  using (true);

create policy "Officers manage instances"
  on public.raid_instances for all
  to authenticated
  using (public.is_officer())
  with check (public.is_officer());

-- Raids -----------------------------------------------------------------------

create table public.raids (
  id         uuid primary key default gen_random_uuid(),
  instance   text not null references public.raid_instances (name) on update cascade,
  title      text not null check (char_length(title) between 1 and 40),
  starts_at  timestamptz not null,
  size       int not null check (size between 5 and 40),
  leader_id  uuid references public.players (id) on delete set null,
  created_by uuid references public.players (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);

comment on column public.raids.title is 'Usually the team, such as Team A.';
comment on column public.raids.starts_at is 'Stored in UTC. The site shows it in Adelaide time.';

create index raids_starts_at_idx on public.raids (starts_at);

alter table public.raids enable row level security;

-- Raid times and teams are public, for pugs and members who are not signed in.
create policy "Raids are visible to everyone"
  on public.raids for select
  to anon, authenticated
  using (true);

create policy "Officers add raids"
  on public.raids for insert
  to authenticated
  with check (public.is_officer());

create policy "Officers edit raids"
  on public.raids for update
  to authenticated
  using (public.is_officer())
  with check (public.is_officer());

create policy "Officers delete raids"
  on public.raids for delete
  to authenticated
  using (public.is_officer());

-- Signups ---------------------------------------------------------------------

create type public.signup_answer as enum ('coming', 'maybe', 'absent');
create type public.signup_placement as enum ('team', 'reserve');

create table public.raid_signups (
  id            uuid primary key default gen_random_uuid(),
  raid_id       uuid not null references public.raids (id) on delete cascade,
  character_id  uuid not null references public.characters (id) on delete cascade,
  player_id     uuid not null references public.players (id) on delete cascade,
  answer        public.signup_answer not null default 'coming',
  placement     public.signup_placement not null default 'reserve',
  reserve_order int not null default 0,
  created_at    timestamptz not null default now(),
  -- One character per person per raid.
  unique (raid_id, player_id)
);

comment on column public.raid_signups.player_id is
  'Copied from the character''s owner by a trigger, so one person can only sign up once per raid.';
comment on column public.raid_signups.reserve_order is
  'Signup order to begin with. Leaders can change it.';

create index raid_signups_raid_idx on public.raid_signups (raid_id);
create index raid_signups_player_idx on public.raid_signups (player_id);

-- Keeps signups honest whoever writes them:
--  * the person is always the character's owner,
--  * new signups join the end of the reserves,
--  * someone who can't make it leaves the team,
--  * the team never goes over the raid size,
--  * nobody is in two teams whose raids start within 4 hours of each other.
create function public.check_raid_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raid_start timestamptz;
  raid_size int;
begin
  select owner_id into new.player_id from public.characters where id = new.character_id;
  if new.player_id is null then
    raise exception 'Character not found';
  end if;

  select starts_at, size into raid_start, raid_size from public.raids where id = new.raid_id;

  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtext(new.raid_id::text));
    new.created_at := now();
    new.reserve_order := coalesce(
      (select max(reserve_order) from public.raid_signups where raid_id = new.raid_id), 0) + 1;
    if not public.is_raid_leader_or_above() then
      new.placement := 'reserve';
    end if;
  end if;

  if new.answer = 'absent' then
    new.placement := 'reserve';
  end if;

  if new.placement = 'team' and (tg_op = 'INSERT' or old.placement <> 'team') then
    perform pg_advisory_xact_lock(hashtext(new.raid_id::text));
    if (select count(*) from public.raid_signups
        where raid_id = new.raid_id and placement = 'team' and id <> new.id) >= raid_size then
      raise exception 'The team is full'
        using errcode = 'check_violation';
    end if;
  end if;

  if new.placement = 'team' and exists (
    select 1
    from public.raid_signups s
    join public.raids r on r.id = s.raid_id
    where s.player_id = new.player_id
      and s.placement = 'team'
      and s.raid_id <> new.raid_id
      and r.starts_at > raid_start - interval '4 hours'
      and r.starts_at < raid_start + interval '4 hours'
  ) then
    raise exception 'Already in a team for a raid at that time'
      using errcode = 'check_violation';
  end if;

  return new;
end;
$$;

create trigger raid_signups_check
  before insert or update on public.raid_signups
  for each row execute function public.check_raid_signup();

alter table public.raid_signups enable row level security;

-- Who is coming is public: the public page shows the teams.
create policy "Signups are visible to everyone"
  on public.raid_signups for select
  to anon, authenticated
  using (true);

-- The trigger sets player_id from the character, so this only passes for your
-- own characters unless you are a raid leader or above.
create policy "Players sign up their own characters"
  on public.raid_signups for insert
  to authenticated
  with check (player_id = auth.uid() or public.is_raid_leader_or_above());

create policy "Players change their own signups"
  on public.raid_signups for update
  to authenticated
  using (player_id = auth.uid() or public.is_raid_leader_or_above())
  with check (player_id = auth.uid() or public.is_raid_leader_or_above());

create policy "Players withdraw their own signups"
  on public.raid_signups for delete
  to authenticated
  using (player_id = auth.uid() or public.is_raid_leader_or_above());

-- Players may only change which character and their answer. Placement and
-- reserve order go through the functions below.
revoke update on public.raid_signups from anon, authenticated;
grant update (character_id, answer) on public.raid_signups to authenticated;

-- Put someone in the team or back on the reserves.
create function public.place_signup(signup_id uuid, new_placement public.signup_placement)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_raid_leader_or_above() then
    raise exception 'Only raid leaders and officers can change the team';
  end if;
  update public.raid_signups set placement = new_placement where id = signup_id;
  if not found then
    raise exception 'Signup not found';
  end if;
end;
$$;

-- Reorder a raid's reserves. Signups left out keep their place after the ones given.
create function public.set_reserve_order(raid uuid, ordered uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_raid_leader_or_above() then
    raise exception 'Only raid leaders and officers can reorder reserves';
  end if;
  update public.raid_signups s
  set reserve_order = o.position
  from unnest(ordered) with ordinality as o (id, position)
  where s.id = o.id and s.raid_id = raid;

  update public.raid_signups s
  set reserve_order = cardinality(ordered) + r.n
  from (
    select id, row_number() over (order by reserve_order, created_at) as n
    from public.raid_signups
    where raid_id = raid and not (id = any (ordered))
  ) r
  where s.id = r.id;
end;
$$;

-- Grants ------------------------------------------------------------------------

grant select on public.raid_instances, public.raids, public.raid_signups to anon, authenticated;
grant insert, update, delete on public.raid_instances, public.raids to authenticated;
grant insert, delete on public.raid_signups to authenticated;
grant execute on function public.place_signup(uuid, public.signup_placement) to authenticated;
grant execute on function public.set_reserve_order(uuid, uuid[]) to authenticated;
revoke execute on function public.place_signup(uuid, public.signup_placement) from anon, public;
revoke execute on function public.set_reserve_order(uuid, uuid[]) from anon, public;
