-- Shamans don't tank in this guild. Enhancement shamans play damage only.

-- A shaman who tanked now plays damage, and tank comes off their other roles.
update public.characters
set role = case when role = 'tank' then 'damage'::public.raid_role else role end,
    roles = array_remove(roles, 'tank')
where class = 'Shaman' and 'tank' = any (roles);

-- Signups and plans that put a shaman in as a tank go back to their own role.
update public.raid_signups s
set role = null
from public.characters c
where c.id = s.character_id and c.class = 'Shaman' and s.role = 'tank';

update public.raid_plan_slots s
set role = null
from public.characters c
where c.id = s.character_id and c.class = 'Shaman' and s.role = 'tank';

-- Shaman tank placeholders become damage.
update public.raid_plan_slots set role = 'damage' where class = 'Shaman' and role = 'tank';
update public.raid_placeholders set role = 'damage' where class = 'Shaman' and role = 'tank';

alter table public.characters
  add constraint characters_no_shaman_tanks check (class <> 'Shaman' or not ('tank' = any (roles)));
alter table public.raid_placeholders
  add constraint raid_placeholders_no_shaman_tanks check (class <> 'Shaman' or role <> 'tank');
alter table public.raid_plan_slots
  add constraint raid_plan_slots_no_shaman_tanks check (class is distinct from 'Shaman' or role is distinct from 'tank');
