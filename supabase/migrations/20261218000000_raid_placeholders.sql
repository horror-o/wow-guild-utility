-- Placeholders in live raids, and turning a raid plan into a raid's team.
--
-- A placeholder holds a place in a raid's team for a class and role, such as a
-- Priest healer, until a real player takes it. It can name a character, for
-- someone pencilled in from a plan who hasn't signed up yet. When that
-- character signs up, they take the place on their own. Placeholders count
-- towards the raid size.

create table public.raid_placeholders (
  id           uuid primary key default gen_random_uuid(),
  raid_id      uuid not null references public.raids (id) on delete cascade,
  class        text not null references public.wow_classes (name) on update cascade,
  role         public.raid_role not null,
  character_id uuid references public.characters (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (raid_id, character_id)
);

comment on column public.raid_placeholders.character_id is
  'Someone pencilled in who hasn''t signed up yet. Empty for any player of the class.';

create index raid_placeholders_raid_idx on public.raid_placeholders (raid_id);

-- How many places a raid's team and placeholders take up.
create function public.raid_places_taken(raid uuid, except_signup uuid default null)
returns int
language sql
stable
security definer
set search_path = ''
as $$
  select (select count(*) from public.raid_signups
          where raid_id = raid and placement = 'team' and id is distinct from except_signup)::int
       + (select count(*) from public.raid_placeholders where raid_id = raid)::int
$$;

-- A placeholder needs a free place in the team.
create function public.check_raid_placeholder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.raid_id::text));
  if public.raid_places_taken(new.raid_id) >= (select size from public.raids where id = new.raid_id) then
    raise exception 'The team is full'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger raid_placeholders_check
  before insert on public.raid_placeholders
  for each row execute function public.check_raid_placeholder();

-- The same checks as before, with placeholders counted when the team fills up.
create or replace function public.check_raid_signup()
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
    if public.raid_places_taken(new.raid_id, new.id) >= raid_size then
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

-- Someone pencilled in who signs up takes their place in the team, playing the
-- role they were pencilled in for. If they can't make it, or are already in
-- another team at that time, the place stays open for anyone of the class.
create function public.claim_raid_placeholder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  held public.raid_placeholders;
  own_role public.raid_role;
begin
  select * into held from public.raid_placeholders
    where raid_id = new.raid_id and character_id = new.character_id;
  if not found then
    return null;
  end if;
  if new.answer = 'absent' then
    update public.raid_placeholders set character_id = null where id = held.id;
    return null;
  end if;
  select role into own_role from public.characters where id = new.character_id;
  begin
    delete from public.raid_placeholders where id = held.id;
    update public.raid_signups
      set placement = 'team', role = nullif(held.role, own_role)
      where id = new.id;
  exception when check_violation then
    update public.raid_placeholders set character_id = null where id = held.id;
  end;
  return null;
end;
$$;

create trigger raid_signups_claim_placeholder
  after insert on public.raid_signups
  for each row execute function public.claim_raid_placeholder();

-- Swap a placeholder for someone who signed up, playing the placeholder's role.
create function public.fill_placeholder(placeholder uuid, signup_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  held public.raid_placeholders;
  own_role public.raid_role;
begin
  if not public.is_raid_leader_or_above() then
    raise exception 'Only raid leaders and officers can change the team';
  end if;
  select * into held from public.raid_placeholders where id = placeholder;
  if not found then
    raise exception 'Placeholder not found';
  end if;
  select c.role into own_role
    from public.raid_signups s join public.characters c on c.id = s.character_id
    where s.id = signup_id and s.raid_id = held.raid_id;
  if not found then
    raise exception 'Signup not found';
  end if;
  delete from public.raid_placeholders where id = held.id;
  update public.raid_signups
    set placement = 'team', role = nullif(held.role, own_role)
    where id = signup_id;
end;
$$;

-- Make a raid's team match a plan: its mix of roles, its leader, and its
-- people. Anyone in the plan who has signed up joins the team. Anyone who
-- hasn't, or can't, is pencilled in, and placeholders carry over as they are.
-- The rest of the team goes back to the reserves.
create function public.apply_plan_to_raid(plan uuid, raid uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.raid_plans;
  r public.raids;
  slot record;
  signup public.raid_signups;
begin
  if not public.is_officer() then
    raise exception 'Only officers can use a plan for a raid';
  end if;
  select * into p from public.raid_plans where id = plan;
  select * into r from public.raids where id = raid for update;
  if p.id is null or r.id is null then
    raise exception 'Plan or raid not found';
  end if;
  if p.size <> r.size then
    raise exception 'The plan is for % players and the raid for %', p.size, r.size
      using errcode = 'check_violation';
  end if;

  perform pg_advisory_xact_lock(hashtext(raid::text));
  delete from public.raid_placeholders where raid_id = raid;
  update public.raid_signups set placement = 'reserve'
    where raid_id = raid and placement = 'team';
  update public.raids
    set tanks = p.tanks, healers = p.healers,
        leader_character_id = coalesce(p.leader_character_id, r.leader_character_id)
    where id = raid;

  for slot in
    select s.character_id, coalesce(s.class, c.class) as class, c.role as own_role,
           coalesce(s.role, c.role) as role
    from public.raid_plan_slots s
    left join public.characters c on c.id = s.character_id
    where s.plan_id = plan
    order by s.created_at
  loop
    signup := null;
    if slot.character_id is not null then
      select * into signup from public.raid_signups
        where raid_id = raid and character_id = slot.character_id and answer <> 'absent';
    end if;
    if signup.id is not null then
      begin
        update public.raid_signups
          set placement = 'team', role = nullif(slot.role, slot.own_role)
          where id = signup.id;
        continue;
      exception when check_violation then
        null;
      end;
    end if;
    insert into public.raid_placeholders (raid_id, class, role, character_id)
      values (raid, slot.class, slot.role, slot.character_id);
  end loop;
end;
$$;

alter table public.raid_placeholders enable row level security;

-- Placeholders show on the public raid page like the rest of the team.
create policy "Placeholders are visible to everyone"
  on public.raid_placeholders for select
  to anon, authenticated
  using (true);

create policy "Leaders manage placeholders"
  on public.raid_placeholders for all
  to authenticated
  using (public.is_raid_leader_or_above())
  with check (public.is_raid_leader_or_above());

grant select on public.raid_placeholders to anon, authenticated;
grant insert, update, delete on public.raid_placeholders to authenticated;
grant execute on function public.fill_placeholder(uuid, uuid) to authenticated;
grant execute on function public.apply_plan_to_raid(uuid, uuid) to authenticated;
revoke execute on function public.fill_placeholder(uuid, uuid) from anon, public;
revoke execute on function public.apply_plan_to_raid(uuid, uuid) from anon, public;
revoke execute on function public.raid_places_taken(uuid, uuid) from anon, public;
