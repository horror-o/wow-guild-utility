-- Only raid leaders and above choose the role someone plays in a raid.
-- set_signup_role already guards changes, but a new signup could carry a role
-- of the player's own choosing. Clear it unless a leader is signing them up.

create function public.clear_new_signup_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_raid_leader_or_above() then
    new.role := null;
  end if;
  return new;
end;
$$;

create trigger raid_signups_new_role
  before insert on public.raid_signups
  for each row execute function public.clear_new_signup_role();
