-- Read Discord details from Discord's own login record.
--
-- Supabase keeps two copies of what Discord says about a person. One is the
-- login's profile (auth.users.raw_user_meta_data), which the person can change
-- themselves from the browser. The other is the Discord login record
-- (auth.identities.identity_data), which only Supabase writes, each time they
-- sign in with Discord.
--
-- Until now, linking a player the officers added before sign-in, the "already
-- signed in" check, and the name and picture on the site all read the
-- profile. So someone could change their profile to another person's Discord
-- username and take over the character the officers were keeping for them,
-- or show any name and picture. From here on they all read the login record.

-- The Discord login record for a login, or null if they have none.
create function public.discord_identity(login uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select i.identity_data
  from auth.identities i
  where i.user_id = login and i.provider = 'discord'
  order by i.created_at desc
  limit 1
$$;

-- Whether someone has already signed in with this Discord username.
create function public.discord_username_signed_in(username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.identities i
    where i.provider = 'discord' and public.discord_username_of(i.identity_data) = username
  )
$$;

revoke execute on function public.discord_identity(uuid) from public, anon, authenticated;
revoke execute on function public.discord_username_signed_in(text) from public, anon, authenticated;

-- A new login only makes the player. The Discord login record comes a moment
-- later, and fills in the Discord id, name and picture, and links a waiting
-- player (handle_discord_identity below).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.players (id, display_name, avatar_url)
  values (
    new.id,
    public.discord_display_name(coalesce(new.raw_user_meta_data, '{}'::jsonb)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Each Discord sign-in: keep the player's Discord id, name and picture in
-- step with Discord. The first one also links a waiting player kept for that
-- Discord username.
create function public.handle_discord_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  data jsonb := coalesce(new.identity_data, '{}'::jsonb);
  username text := public.discord_username_of(data);
  waiting uuid;
begin
  -- A failed update or link must never stop someone signing in.
  begin
    update public.players
    set discord_id = coalesce(data ->> 'provider_id', data ->> 'sub', new.provider_id),
        display_name = public.discord_display_name(data),
        avatar_url = data ->> 'avatar_url'
    where id = new.user_id
      and (discord_id is distinct from coalesce(data ->> 'provider_id', data ->> 'sub', new.provider_id)
        or display_name is distinct from public.discord_display_name(data)
        or avatar_url is distinct from data ->> 'avatar_url');
  exception when others then
    raise warning 'Could not update the player for %: %', new.user_id, sqlerrm;
  end;

  if tg_op = 'INSERT' and username is not null then
    select player_id into waiting from public.waiting_players where discord_username = username;
    if waiting is not null then
      begin
        perform public.merge_player(waiting, new.user_id);
      exception when others then
        raise warning 'Could not link % to their waiting player: %', username, sqlerrm;
      end;
    end if;
  end if;
  return new;
end;
$$;

create trigger on_discord_identity_saved
  after insert or update of identity_data on auth.identities
  for each row
  when (new.provider = 'discord')
  execute function public.handle_discord_identity();

-- The profile is no longer read for names and pictures.
drop trigger if exists on_auth_user_updated on auth.users;
drop function if exists public.handle_updated_user();

-- Claiming a character kept for a Discord username checks the username on
-- the caller's Discord login record.
create or replace function public.claim_character(character_name text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  found_character uuid;
  waiting uuid;
  expected text;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;
  select c.id, p.id, w.discord_username into found_character, waiting, expected
  from public.characters c
  join public.players p on p.id = c.owner_id
  left join public.waiting_players w on w.player_id = p.id
  where lower(c.name) = lower(btrim(character_name)) and not p.has_login;
  if waiting is null then
    return 'none';
  end if;
  if expected is not null
    and expected is distinct from public.discord_username_of(public.discord_identity(me)) then
    return 'held';
  end if;
  perform public.merge_player(waiting, me);
  if expected is null then
    insert into public.availability_pings (player_id, kind, character_id)
    values (me, 'claim', found_character);
  end if;
  return 'linked';
end;
$$;

-- The GM and officers add a player before they sign in, as before, with the
-- "already signed in" check reading Discord login records.
create or replace function public.add_waiting_player(
  character_name text,
  character_class text,
  character_spec text,
  character_role public.raid_role,
  character_roles public.raid_role[],
  discord text,
  rank public.app_role,
  character_ready boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  username text := public.tidy_discord_username(discord);
  new_id uuid := gen_random_uuid();
begin
  if not public.is_officer() then
    raise exception 'Only officers can add players';
  end if;
  if username is not null and public.discord_username_signed_in(username) then
    raise exception '% has already signed in', username
      using errcode = 'unique_violation';
  end if;
  if username is not null and exists (select 1 from public.waiting_players where discord_username = username) then
    raise exception '% is already waiting', username
      using errcode = 'unique_violation';
  end if;

  insert into public.players (id, display_name, role, has_login)
  values (new_id, left(coalesce(username, character_name), 64), rank, false);
  insert into public.waiting_players (player_id, discord_username, added_by)
  values (new_id, username, auth.uid());
  insert into public.characters (owner_id, name, class, spec, role, roles, is_main, ready_for_raids)
  values (new_id, character_name, character_class, nullif(btrim(character_spec), ''),
    character_role, coalesce(character_roles, array[character_role]), true, coalesce(character_ready, false));
  return new_id;
end;
$$;

-- Change the Discord username a waiting player will sign in with, as before,
-- with the same check.
create or replace function public.set_waiting_discord(player uuid, discord text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  username text := public.tidy_discord_username(discord);
begin
  if not public.is_officer() then
    raise exception 'Only officers can change waiting players';
  end if;
  if username is not null and public.discord_username_signed_in(username) then
    raise exception '% has already signed in', username
      using errcode = 'unique_violation';
  end if;
  update public.waiting_players set discord_username = username where player_id = player;
  if not found then
    raise exception 'Player not found';
  end if;
  update public.players set display_name = left(coalesce(username, (
    select c.name from public.characters c where c.owner_id = player order by c.is_main desc, c.created_at limit 1
  ), display_name), 64)
  where id = player;
end;
$$;

-- Names come from Discord, so players no longer set their own through the
-- database. The site never offered it.
revoke update (display_name) on public.players from authenticated;

-- Bring every player in step with their Discord login record now, in case
-- anyone changed their profile since the last update.
update public.players p
set display_name = public.discord_display_name(i.identity_data),
    avatar_url = i.identity_data ->> 'avatar_url'
from auth.identities i
where i.user_id = p.id
  and i.provider = 'discord'
  and (p.display_name is distinct from public.discord_display_name(i.identity_data)
    or p.avatar_url is distinct from i.identity_data ->> 'avatar_url');
