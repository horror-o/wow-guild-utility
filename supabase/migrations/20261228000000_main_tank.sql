-- Raid leaders pick a raid's main tank. Every other tank in the team is an off tank.

alter table public.raids
  add column main_tank_id uuid references public.raid_signups (id) on delete set null;

comment on column public.raids.main_tank_id is 'The signup of the main tank, or empty when nobody is picked yet.';

-- Pick the main tank for a raid. Empty clears it.
create function public.set_main_tank(raid uuid, signup_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_raid_leader_or_above() then
    raise exception 'Only raid leaders and officers can pick the main tank';
  end if;
  if signup_id is not null and not exists (
    select 1 from public.raid_signups s where s.id = signup_id and s.raid_id = raid
  ) then
    raise exception 'Signup not found';
  end if;
  update public.raids set main_tank_id = signup_id where id = raid;
  if not found then
    raise exception 'Raid not found';
  end if;
end;
$$;

grant execute on function public.set_main_tank(uuid, uuid) to authenticated;
revoke execute on function public.set_main_tank(uuid, uuid) from anon, public;
