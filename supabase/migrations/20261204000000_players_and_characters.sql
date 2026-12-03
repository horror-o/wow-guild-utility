-- Players, characters and officer notes.
--
-- Every Discord login gets one row in public.players (created by a trigger on
-- auth.users). A player can own up to 4 characters. Officer notes live in their
-- own table so row level security can hide them from everyone except the GM
-- and officers.

-- Roles -----------------------------------------------------------------------

create type public.app_role as enum ('member', 'raid_leader', 'officer', 'gm');
create type public.raid_role as enum ('tank', 'healer', 'damage');

-- Players ---------------------------------------------------------------------

create table public.players (
  id           uuid primary key references auth.users (id) on delete cascade,
  discord_id   text unique,
  display_name text not null check (char_length(display_name) between 1 and 64),
  avatar_url   text,
  role         public.app_role not null default 'member',
  timezone     text not null default 'Australia/Adelaide',
  created_at   timestamptz not null default now()
);

comment on table public.players is 'One row per Discord login.';

-- Role helpers. SECURITY DEFINER so policies on players can call them without
-- recursing into the players policies.
create function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.players where id = auth.uid()
$$;

create function public.is_officer()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('officer', 'gm'), false)
$$;

create function public.is_raid_leader_or_above()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('raid_leader', 'officer', 'gm'), false)
$$;

-- Create a player row when someone signs in with Discord for the first time.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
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
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only the GM and officers change roles, and only the GM hands out officer or GM.
create function public.set_player_role(target uuid, new_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.app_role := public.current_app_role();
  their_role public.app_role;
begin
  select role into their_role from public.players where id = target;
  if their_role is null then
    raise exception 'Player not found';
  end if;
  if me = 'gm' then
    null; -- the GM can set any role
  elsif me = 'officer' then
    if new_role in ('officer', 'gm') or their_role in ('officer', 'gm') then
      raise exception 'Only the GM can change officer or GM roles';
    end if;
  else
    raise exception 'Only officers can change roles';
  end if;
  update public.players set role = new_role where id = target;
end;
$$;

alter table public.players enable row level security;

-- Display names and roles are public: the public page shows raid leaders.
create policy "Players are visible to everyone"
  on public.players for select
  to anon, authenticated
  using (true);

-- Players edit their own name and time zone. Role changes go through
-- set_player_role, so the role column is not granted for update.
create policy "Players update themselves"
  on public.players for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

revoke update on public.players from anon, authenticated;
grant update (display_name, timezone) on public.players to authenticated;

-- Classes ---------------------------------------------------------------------

-- A settings list rather than an enum, so officers can change it if
-- WoW Forever adds or changes classes.
create table public.wow_classes (
  name       text primary key,
  sort_order int not null default 0
);

insert into public.wow_classes (name, sort_order) values
  ('Druid', 1),
  ('Hunter', 2),
  ('Mage', 3),
  ('Priest', 4),
  ('Rogue', 5),
  ('Shaman', 6),
  ('Warlock', 7),
  ('Warrior', 8);

alter table public.wow_classes enable row level security;

create policy "Classes are visible to everyone"
  on public.wow_classes for select
  to anon, authenticated
  using (true);

create policy "Officers manage classes"
  on public.wow_classes for all
  to authenticated
  using (public.is_officer())
  with check (public.is_officer());

-- Characters ------------------------------------------------------------------

create table public.characters (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null references public.players (id) on delete cascade,
  name            text not null check (name ~ '^[[:alpha:]]{2,12}$'),
  class           text not null references public.wow_classes (name) on update cascade,
  spec            text check (spec is null or char_length(spec) <= 32),
  role            public.raid_role not null,
  level           int not null default 60 check (level between 1 and 60),
  is_main         boolean not null default false,
  ready_for_raids boolean not null default false,
  created_at      timestamptz not null default now()
);

comment on column public.characters.owner_id is
  'The Discord login that added the character. Two characters with the same owner are the same person and can never raid at the same time.';

create unique index characters_name_unique on public.characters (lower(name));
create unique index characters_one_main_per_owner on public.characters (owner_id) where is_main;
create index characters_owner_idx on public.characters (owner_id);

-- At most 4 characters per Discord login, to prevent spam.
create function public.enforce_character_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Serialise inserts for the same owner so two at once cannot both slip under the limit.
  perform pg_advisory_xact_lock(hashtext(new.owner_id::text));
  if (select count(*) from public.characters where owner_id = new.owner_id) >= 4 then
    raise exception 'A player can have at most 4 characters'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger characters_limit
  before insert or update of owner_id on public.characters
  for each row execute function public.enforce_character_limit();

alter table public.characters enable row level security;

-- Character names, classes and roles are public: the public page shows teams.
create policy "Characters are visible to everyone"
  on public.characters for select
  to anon, authenticated
  using (true);

create policy "Players add their own characters"
  on public.characters for insert
  to authenticated
  with check (owner_id = auth.uid() or public.is_officer());

create policy "Players edit their own characters"
  on public.characters for update
  to authenticated
  using (owner_id = auth.uid() or public.is_officer())
  with check (owner_id = auth.uid() or public.is_officer());

create policy "Players delete their own characters"
  on public.characters for delete
  to authenticated
  using (owner_id = auth.uid() or public.is_officer());

-- Officer notes ---------------------------------------------------------------

-- Private notes such as "prefers to raid with Sam". Only the GM and officers can
-- read or write them, and they are included in the officer data download.
create table public.player_notes (
  player_id  uuid primary key references public.players (id) on delete cascade,
  note       text not null default '' check (char_length(note) <= 2000),
  updated_by uuid references public.players (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.player_notes enable row level security;

create policy "Officers read notes"
  on public.player_notes for select
  to authenticated
  using (public.is_officer());

create policy "Officers write notes"
  on public.player_notes for insert
  to authenticated
  with check (public.is_officer());

create policy "Officers update notes"
  on public.player_notes for update
  to authenticated
  using (public.is_officer())
  with check (public.is_officer());

create policy "Officers delete notes"
  on public.player_notes for delete
  to authenticated
  using (public.is_officer());

-- Grants ------------------------------------------------------------------------

grant select on public.players, public.wow_classes, public.characters to anon, authenticated;
grant insert, update, delete on public.characters, public.wow_classes to authenticated;
grant select, insert, update, delete on public.player_notes to authenticated;
grant execute on function public.set_player_role(uuid, public.app_role) to authenticated;
revoke execute on function public.set_player_role(uuid, public.app_role) from anon, public;

-- Make one character the main, unsetting the old main in the same transaction.
-- Runs as the caller, so the character policies above still apply.
create function public.set_main_character(character_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  owner uuid;
begin
  select owner_id into owner from public.characters where id = character_id;
  if owner is null then
    raise exception 'Character not found';
  end if;
  update public.characters set is_main = false where owner_id = owner and is_main and id <> character_id;
  update public.characters set is_main = true where id = character_id;
end;
$$;

grant execute on function public.set_main_character(uuid) to authenticated;
revoke execute on function public.set_main_character(uuid) from anon, public;
