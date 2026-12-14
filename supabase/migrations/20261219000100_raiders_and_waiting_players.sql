-- Raiders, players added before they sign in, and raiders signed up by default.
--
-- Run 20261219000000_raider_rank.sql first.
--
-- Raiders, raid leaders, officers and the GM are the guild's regular raiders.
-- Only they fill in availability, and they are signed up as coming to every
-- raid on their main. If they can't make one, they say so and the GM and
-- officers get a ping. Members, such as weekly pugs, sign up themselves.
--
-- The GM and officers can add a player before that person ever signs in: a
-- character, a rank and, if they know it, the person's Discord username. When
-- someone signs in with that Discord username, or adds a character with that
-- name and no Discord username was given, the two become one player.

-- Raiders ---------------------------------------------------------------------

create function public.is_raider()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() <> 'member', false)
$$;

grant execute on function public.is_raider() to authenticated;

-- Only raiders fill in availability. set_availability writes as the owner, so
-- this checks the row's player rather than the policies.
create function public.check_availability_raider()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.players where id = new.player_id and role <> 'member') then
    raise exception 'Only raiders fill in availability'
      using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

create trigger availability_raiders_only
  before insert on public.availability
  for each row execute function public.check_availability_raider();

-- Pings --------------------------------------------------------------------------

-- Pings now cover more than availability. kind says which:
--   availability: the player changed their availability
--   signup: a raider can't make a raid (answer absent), or can again
--   claim: someone took over a waiting player by adding its character
alter table public.availability_pings
  add column kind text not null default 'availability'
    check (kind in ('availability', 'signup', 'claim')),
  add column raid_id uuid references public.raids (id) on delete cascade,
  add column character_id uuid references public.characters (id) on delete set null,
  add column answer public.signup_answer;

comment on table public.availability_pings is
  'Things the GM and officers should know about. kind is availability, signup or claim.';

-- Players without a login ----------------------------------------------------------

-- A waiting player has no Discord login yet, so players.id can no longer
-- always be a login. Deleting a login still deletes its player.
alter table public.players drop constraint if exists players_id_fkey;

alter table public.players
  add column has_login boolean not null default true;

comment on column public.players.id is
  'The Discord login''s id, or a made up id for a player the officers added before they signed in.';
comment on column public.players.has_login is
  'False for a player the officers added who hasn''t signed in yet.';

create function public.handle_deleted_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.players where id = old.id;
  return old;
end;
$$;

create trigger on_auth_user_deleted
  after delete on auth.users
  for each row execute function public.handle_deleted_user();

-- The Discord username officers expect a waiting player to sign in with. Kept
-- apart from players because players are public.
create table public.waiting_players (
  player_id        uuid primary key references public.players (id) on delete cascade,
  discord_username text unique check (discord_username ~ '^[a-z0-9_.]{2,32}$'),
  added_by         uuid references public.players (id) on delete set null,
  added_at         timestamptz not null default now()
);

alter table public.waiting_players enable row level security;

create policy "Officers see waiting players"
  on public.waiting_players for select
  to authenticated
  using (public.is_officer());

grant select on public.waiting_players to authenticated;

-- Discord usernames are lower case. Supabase keeps the username in name as
-- "username#0" and in full_name.
create function public.discord_username_of(meta jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(lower(coalesce(
    nullif(split_part(meta ->> 'name', '#', 1), ''),
    meta ->> 'full_name'
  )), '')
$$;

create function public.tidy_discord_username(raw text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(lower(ltrim(btrim(coalesce(raw, '')), '@')), '')
$$;

-- Signups by default -----------------------------------------------------------------

alter table public.raid_signups
  add column by_default boolean not null default false;

comment on column public.raid_signups.by_default is
  'Added by the site because the player is a raider, and not changed by them since.';

-- Signs up raiders who have a character as coming to raids that haven't
-- started, on their main. Skips a raid they are already signed up for, and a
-- raid within 4 hours of one they are already coming to, so someone in two
-- teams on the same night is only signed up for the first raid booked.
create function public.add_default_signups(only_player uuid default null, only_raid uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select id, starts_at from public.raids
    where starts_at > now() and (only_raid is null or id = only_raid)
    order by starts_at
  loop
    insert into public.raid_signups (raid_id, character_id, player_id, answer, by_default)
    select r.id, c.id, p.id, 'coming', true
    from public.players p
    cross join lateral (
      select ch.id from public.characters ch
      where ch.owner_id = p.id
      order by ch.is_main desc, ch.created_at
      limit 1
    ) c
    where p.role <> 'member'
      and (only_player is null or p.id = only_player)
      and not exists (
        select 1 from public.raid_signups s where s.raid_id = r.id and s.player_id = p.id
      )
      and not exists (
        select 1
        from public.raid_signups s
        join public.raids o on o.id = s.raid_id
        where s.player_id = p.id
          and o.id <> r.id
          and s.answer <> 'absent'
          and o.starts_at > r.starts_at - interval '4 hours'
          and o.starts_at < r.starts_at + interval '4 hours'
      )
    order by p.created_at;
  end loop;
end;
$$;

revoke execute on function public.add_default_signups(uuid, uuid) from public, anon, authenticated;

-- A new raid signs up every raider.
create function public.raids_add_default_signups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.add_default_signups(null, new.id);
  return null;
end;
$$;

create trigger raids_default_signups
  after insert on public.raids
  for each row execute function public.raids_add_default_signups();

-- A raider's first character signs them up.
create function public.characters_add_default_signups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.add_default_signups(new.owner_id, null);
  return null;
end;
$$;

create trigger characters_default_signups
  after insert on public.characters
  for each row execute function public.characters_add_default_signups();

-- Becoming a raider signs someone up. Going back to member takes away the
-- signups the site made for them that they haven't touched and that aren't
-- in a team yet.
create function public.players_rank_signups()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'member' and new.role <> 'member' then
    perform public.add_default_signups(new.id, null);
  elsif old.role <> 'member' and new.role = 'member' then
    delete from public.raid_signups s
    using public.raids r
    where r.id = s.raid_id
      and s.player_id = new.id
      and s.by_default
      and s.answer = 'coming'
      and s.placement = 'reserve'
      and r.starts_at > now();
  end if;
  return null;
end;
$$;

create trigger players_rank_signups
  after update of role on public.players
  for each row execute function public.players_rank_signups();

-- An answer the player picked is no longer the default.
create function public.signup_answer_picked()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.answer is distinct from old.answer then
    new.by_default := false;
  end if;
  return new;
end;
$$;

create trigger raid_signups_answer_picked
  before update of answer on public.raid_signups
  for each row execute function public.signup_answer_picked();

-- Ping the GM and officers when a raider says they can't make a raid that
-- hasn't started, or that they can come after all. Only the player's own
-- changes ping, and nothing pings when a signup goes because its raid or
-- character was deleted.
create function public.ping_signup_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.raid_signups;
  was public.signup_answer;
  now_answer public.signup_answer;
begin
  if pg_trigger_depth() > 1 then
    return null;
  end if;
  if tg_op = 'DELETE' then
    s := old;
    was := old.answer;
  elsif tg_op = 'INSERT' then
    s := new;
    now_answer := new.answer;
  else
    s := new;
    was := old.answer;
    now_answer := new.answer;
  end if;

  if auth.uid() is distinct from s.player_id
    or not exists (select 1 from public.players where id = s.player_id and role <> 'member')
    or not exists (select 1 from public.raids where id = s.raid_id and starts_at > now()) then
    return null;
  end if;

  if now_answer = 'absent' and was is distinct from 'absent' then
    insert into public.availability_pings (player_id, kind, raid_id, character_id, answer)
    values (s.player_id, 'signup', s.raid_id, s.character_id, 'absent');
  elsif tg_op = 'DELETE' and was <> 'absent' then
    insert into public.availability_pings (player_id, kind, raid_id, character_id, answer)
    values (s.player_id, 'signup', s.raid_id, s.character_id, 'absent');
  elsif was = 'absent' and now_answer in ('coming', 'maybe') then
    insert into public.availability_pings (player_id, kind, raid_id, character_id, answer)
    values (s.player_id, 'signup', s.raid_id, s.character_id, now_answer);
  end if;
  return null;
end;
$$;

create trigger raid_signups_ping
  after insert or update of answer or delete on public.raid_signups
  for each row execute function public.ping_signup_change();

-- Waiting players --------------------------------------------------------------------

-- Moves everything a waiting player has onto a player with a login, then
-- deletes the waiting player. The player keeps the higher of the two ranks.
create function public.merge_player(waiting uuid, target uuid)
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
  perform public.add_default_signups(target, null);
end;
$$;

revoke execute on function public.merge_player(uuid, uuid) from public, anon, authenticated;

-- The GM and officers add a player before they sign in, with their main.
create function public.add_waiting_player(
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
  if username is not null and exists (
    select 1 from auth.users u where public.discord_username_of(u.raw_user_meta_data) = username
  ) then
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

-- Change the Discord username a waiting player will sign in with.
create function public.set_waiting_discord(player uuid, discord text)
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
  if username is not null and exists (
    select 1 from auth.users u where public.discord_username_of(u.raw_user_meta_data) = username
  ) then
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

-- Remove a waiting player and their characters.
create function public.remove_waiting_player(player uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Only officers can remove waiting players';
  end if;
  delete from public.players where id = player and not has_login;
  if not found then
    raise exception 'Player not found';
  end if;
end;
$$;

-- Take over a waiting player by adding their character. Returns linked, held
-- (the officers gave another Discord username) or none (nobody is waiting
-- with that character). A link without a Discord username pings the officers
-- so they can check it.
create function public.claim_character(character_name text)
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
  if expected is not null and expected is distinct from (
    select public.discord_username_of(u.raw_user_meta_data) from auth.users u where u.id = me
  ) then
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

grant execute on function public.add_waiting_player(text, text, text, public.raid_role, public.raid_role[], text, public.app_role, boolean) to authenticated;
grant execute on function public.set_waiting_discord(uuid, text) to authenticated;
grant execute on function public.remove_waiting_player(uuid) to authenticated;
grant execute on function public.claim_character(text) to authenticated;
revoke execute on function public.add_waiting_player(text, text, text, public.raid_role, public.raid_role[], text, public.app_role, boolean) from anon, public;
revoke execute on function public.set_waiting_discord(uuid, text) from anon, public;
revoke execute on function public.remove_waiting_player(uuid) from anon, public;
revoke execute on function public.claim_character(text) from anon, public;

-- Signing in with a waiting player's Discord username links them straight away.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  username text := public.discord_username_of(meta);
  waiting uuid;
begin
  insert into public.players (id, discord_id, display_name, avatar_url)
  values (
    new.id,
    coalesce(meta ->> 'provider_id', meta ->> 'sub'),
    left(coalesce(
      nullif(meta -> 'custom_claims' ->> 'global_name', ''),
      nullif(meta ->> 'full_name', ''),
      nullif(meta ->> 'name', ''),
      'New player'
    ), 64),
    meta ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  if username is not null then
    select player_id into waiting from public.waiting_players where discord_username = username;
    if waiting is not null then
      -- A failed link must never stop someone signing in.
      begin
        perform public.merge_player(waiting, new.id);
      exception when others then
        raise warning 'Could not link % to their waiting player: %', username, sqlerrm;
      end;
    end if;
  end if;
  return new;
end;
$$;

-- Officers, raid leaders and the GM count as raiders, so sign them up for the
-- raids already booked.
select public.add_default_signups();
