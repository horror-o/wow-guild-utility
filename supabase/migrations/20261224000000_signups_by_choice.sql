-- Raiders sign up for each raid they mean to come to, the same as pugs. The
-- signups the site made for them (20261219000100) stop here. Signups that
-- already exist stay as they are, and raid_signups.by_default is left alone.

-- Linking a waiting player to their login no longer signs them up either.
create or replace function public.merge_player(waiting uuid, target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  w public.players;
begin
  select * into w from public.players where id = waiting and not has_login for update;
  if not found then
    raise exception 'Player not found';
  end if;

  -- Where both are signed up to the same raid, the player's own signup stays.
  delete from public.raid_signups s
  where s.player_id = waiting
    and exists (select 1 from public.raid_signups t where t.raid_id = s.raid_id and t.player_id = target);

  if exists (select 1 from public.characters where owner_id = target and is_main) then
    update public.characters set is_main = false where owner_id = waiting;
  end if;
  update public.characters set owner_id = target where owner_id = waiting;

  -- The signup trigger copies the owner from the character.
  update public.raid_signups set player_id = target where player_id = waiting;
  -- The leader trigger copies the owner from the leading character.
  update public.raids set leader_character_id = leader_character_id where leader_id = waiting;
  update public.availability_pings set player_id = target where player_id = waiting;

  insert into public.player_notes (player_id, note, updated_by, updated_at)
  select target, note, updated_by, updated_at from public.player_notes where player_id = waiting
  on conflict (player_id) do update
    set note = left(btrim(public.player_notes.note || E'\n' || excluded.note), 2000);

  delete from public.players where id = waiting;
  update public.players set role = w.role where id = target and role < w.role;
end;
$$;

drop trigger if exists raids_default_signups on public.raids;
drop trigger if exists characters_default_signups on public.characters;
drop trigger if exists players_rank_signups on public.players;

drop function if exists public.raids_add_default_signups();
drop function if exists public.characters_add_default_signups();
drop function if exists public.players_rank_signups();
drop function if exists public.add_default_signups(uuid, uuid);
