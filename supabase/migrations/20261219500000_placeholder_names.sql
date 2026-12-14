-- A name on a placeholder, in a raid or a plan, for a pug or anyone else who
-- won't sign up on the site, so leaders can keep track of who is filling the
-- place. Using a plan for a raid carries the names over.

alter table public.raid_placeholders
  add column name text check (name is null or char_length(name) between 1 and 24);

comment on column public.raid_placeholders.name is
  'Who is filling the place, typed by a leader. Empty shows the class.';

alter table public.raid_plan_slots
  add column name text check (name is null or char_length(name) between 1 and 24);

comment on column public.raid_plan_slots.name is
  'For a placeholder: who is filling the place, typed by an officer. Empty shows the class.';

-- Using a plan for a raid, as before, with placeholder names carried over.
create or replace function public.apply_plan_to_raid(plan uuid, raid uuid)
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
           coalesce(s.role, c.role) as role, s.name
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
    insert into public.raid_placeholders (raid_id, class, role, character_id, name)
      values (raid, slot.class, slot.role, slot.character_id, slot.name);
  end loop;
end;
$$;
