-- The raid leader is a character, so anyone with a character on the site can
-- lead: usually an officer, but a member can take a Team B raid or cover an
-- absence. leader_id stays as the person behind that character and is kept in
-- step by a trigger, so nobody has to set it.

alter table public.raids
  add column leader_character_id uuid references public.characters (id) on delete set null;

comment on column public.raids.leader_character_id is 'The character leading the raid. Any character on the site.';
comment on column public.raids.leader_id is 'The person who owns leader_character_id. Set by the database.';

-- Raids that already have a leader get that person's main, or their first character.
update public.raids r
set leader_character_id = (
  select c.id from public.characters c
  where c.owner_id = r.leader_id
  order by c.is_main desc, c.created_at
  limit 1
)
where r.leader_id is not null;

create function public.set_raid_leader()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  person_only boolean;
begin
  -- A page from before this change sends only the person. Use their main character.
  if tg_op = 'INSERT' then
    person_only := new.leader_character_id is null and new.leader_id is not null;
  else
    person_only := new.leader_id is distinct from old.leader_id
      and new.leader_character_id is not distinct from old.leader_character_id;
  end if;
  if person_only then
    new.leader_character_id := (
      select c.id from public.characters c
      where c.owner_id = new.leader_id
      order by c.is_main desc, c.created_at
      limit 1
    );
  end if;

  new.leader_id := (select c.owner_id from public.characters c where c.id = new.leader_character_id);
  return new;
end;
$$;

create trigger raids_set_leader
  before insert or update on public.raids
  for each row execute function public.set_raid_leader();
