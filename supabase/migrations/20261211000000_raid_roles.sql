-- Raid leaders can change the mix of roles for one raid, such as an extra
-- healer, and the role someone plays in it, such as a druid tanking instead of
-- doing damage. Empty means the usual mix for the raid size and the
-- character's own role.

alter table public.raids
  add column tanks int,
  add column healers int,
  add constraint raids_roles_fit check (
    (tanks is null and healers is null)
    or (tanks >= 0 and healers >= 0 and tanks + healers <= size)
  );

comment on column public.raids.tanks is 'Tanks wanted, or empty for the usual mix. Damage fills the rest.';
comment on column public.raids.healers is 'Healers wanted, or empty for the usual mix. Damage fills the rest.';

alter table public.raid_signups
  add column role public.raid_role;

comment on column public.raid_signups.role is 'The role played in this raid, or empty for the character''s own role.';

-- A new character on a signup plays its own role.
create function public.reset_signup_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.character_id is distinct from old.character_id then
    new.role := null;
  end if;
  return new;
end;
$$;

create trigger raid_signups_reset_role
  before update on public.raid_signups
  for each row execute function public.reset_signup_role();

-- Set the tanks and healers a raid wants. Both empty goes back to the usual mix.
create function public.set_raid_roles(raid uuid, new_tanks int, new_healers int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_raid_leader_or_above() then
    raise exception 'Only raid leaders and officers can change the roles';
  end if;
  update public.raids set tanks = new_tanks, healers = new_healers where id = raid;
  if not found then
    raise exception 'Raid not found';
  end if;
end;
$$;

-- Set the role someone plays in one raid. Empty goes back to their character's role.
create function public.set_signup_role(signup_id uuid, new_role public.raid_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_raid_leader_or_above() then
    raise exception 'Only raid leaders and officers can change roles';
  end if;
  update public.raid_signups set role = new_role where id = signup_id;
  if not found then
    raise exception 'Signup not found';
  end if;
end;
$$;
