-- A character can be played in more than one role, such as a druid who tanks
-- and heals. role stays the main role, and roles holds every role the player
-- is happy to play on the character, the main role included.

alter table public.characters
  add column roles public.raid_role[] not null default '{}';

comment on column public.characters.roles is 'Every role the player is happy to play on the character, the main role included.';

-- The main role is always one of the roles, and each role is listed once.
create function public.tidy_character_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.roles := array(
    select r from unnest(array_append(coalesce(new.roles, '{}'), new.role)) as r
    where r is not null
    group by r
    order by r
  );
  return new;
end;
$$;

create trigger characters_tidy_roles
  before insert or update of role, roles on public.characters
  for each row execute function public.tidy_character_roles();

update public.characters set roles = array[role];

alter table public.characters
  add constraint characters_main_role_listed check (role = any (roles));
