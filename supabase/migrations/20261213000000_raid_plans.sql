-- Raid plans: draft teams the GM and officers put together ahead of time.
--
-- A plan has a size and a mix of roles like a raid, but nobody signs up. Each
-- place holds a character from the site or a placeholder of a class, for a gap
-- the guild still has to fill. Plans are private to the GM and officers.

create table public.raid_plans (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(name) between 1 and 40),
  size                int not null default 10 check (size between 5 and 40),
  tanks               int,
  healers             int,
  leader_character_id uuid references public.characters (id) on delete set null,
  notes               text not null default '' check (char_length(notes) <= 2000),
  created_by          uuid references public.players (id) on delete set null default auth.uid(),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint raid_plans_roles_fit check (
    (tanks is null and healers is null)
    or (tanks >= 0 and healers >= 0 and tanks + healers <= size)
  )
);

comment on column public.raid_plans.tanks is 'Tanks wanted, or empty for the usual mix. Damage fills the rest.';
comment on column public.raid_plans.healers is 'Healers wanted, or empty for the usual mix. Damage fills the rest.';

create table public.raid_plan_slots (
  id           uuid primary key default gen_random_uuid(),
  plan_id      uuid not null references public.raid_plans (id) on delete cascade,
  character_id uuid references public.characters (id) on delete cascade,
  class        text references public.wow_classes (name) on update cascade,
  role         public.raid_role,
  created_at   timestamptz not null default now(),
  unique (plan_id, character_id),
  -- A character, or a placeholder with a class and a role.
  constraint raid_plan_slots_kind check (
    (character_id is not null and class is null)
    or (character_id is null and class is not null and role is not null)
  )
);

comment on column public.raid_plan_slots.class is 'For a placeholder: the class wanted.';
comment on column public.raid_plan_slots.role is
  'The role played in the plan. Empty means the character''s own role.';

create index raid_plan_slots_plan_idx on public.raid_plan_slots (plan_id);

-- A plan never holds more people than its size, and changing its size or
-- roles marks it as changed.
create function public.check_raid_plan()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.size < (select count(*) from public.raid_plan_slots where plan_id = new.id) then
    raise exception 'The plan has more people than that'
      using errcode = 'check_violation';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger raid_plans_check
  before update on public.raid_plans
  for each row execute function public.check_raid_plan();

create function public.check_raid_plan_slot()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan_size int;
begin
  if tg_op = 'INSERT' or new.plan_id <> old.plan_id then
    select size into plan_size from public.raid_plans where id = new.plan_id for update;
    if (select count(*) from public.raid_plan_slots where plan_id = new.plan_id) >= plan_size then
      raise exception 'The plan is full'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;

create trigger raid_plan_slots_check
  before insert or update on public.raid_plan_slots
  for each row execute function public.check_raid_plan_slot();

create function public.touch_raid_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.raid_plans set updated_at = now()
    where id = coalesce(new.plan_id, old.plan_id);
  return null;
end;
$$;

create trigger raid_plan_slots_touch
  after insert or update or delete on public.raid_plan_slots
  for each row execute function public.touch_raid_plan();

alter table public.raid_plans enable row level security;
alter table public.raid_plan_slots enable row level security;

create policy "Officers manage plans"
  on public.raid_plans for all
  to authenticated
  using (public.is_officer())
  with check (public.is_officer());

create policy "Officers manage plan places"
  on public.raid_plan_slots for all
  to authenticated
  using (public.is_officer())
  with check (public.is_officer());

grant select, insert, update, delete on public.raid_plans, public.raid_plan_slots to authenticated;
