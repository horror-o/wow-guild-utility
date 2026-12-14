-- Behaviour tests for the players and characters schema.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', '{"provider_id":"111","full_name":"Grim","custom_claims":{"global_name":"Grimtusk"}}'),
  ('00000000-0000-0000-0000-000000000002', '{"provider_id":"222","full_name":"Mira"}'),
  ('00000000-0000-0000-0000-000000000003', '{"provider_id":"333","name":"Pugsley"}');

-- Signing in creates a player row with the Discord display name.
do $$ begin
  assert (select display_name from public.players where discord_id = '111') = 'Grimtusk', 'global_name preferred';
  assert (select display_name from public.players where discord_id = '222') = 'Mira', 'full_name fallback';
  assert (select count(*) from public.players where role = 'member') = 3, 'new players are members';
end $$;

-- Bootstrap the GM the same way the README does.
update public.players set role = 'gm' where discord_id = '111';

set role authenticated;

-- A member adds characters, up to 4.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
insert into public.characters (owner_id, name, class, role) values
  ('00000000-0000-0000-0000-000000000002', 'Mira Dawn', 'Priest', 'healer'),
  ('00000000-0000-0000-0000-000000000002', 'Miralock Dawn', 'Warlock', 'damage'),
  ('00000000-0000-0000-0000-000000000002', 'Miratank Dawn', 'Warrior', 'tank'),
  ('00000000-0000-0000-0000-000000000002', 'Mirashot Dawn', 'Hunter', 'damage');

do $$ begin
  begin
    insert into public.characters (owner_id, name, class, role)
      values ('00000000-0000-0000-0000-000000000002', 'Mirafive Dawn', 'Mage', 'damage');
    raise exception 'FAIL: fifth character was allowed';
  exception when check_violation then null;
  end;
end $$;

-- A member cannot add a character for someone else.
do $$ begin
  begin
    insert into public.characters (owner_id, name, class, role)
      values ('00000000-0000-0000-0000-000000000003', 'Sneaky Shade', 'Rogue', 'damage');
    raise exception 'FAIL: added a character for another player';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Names are unique regardless of case, and must be 2 to 12 letters.
do $$ begin
  begin
    insert into public.characters (owner_id, name, class, role)
      values ('00000000-0000-0000-0000-000000000002', 'MIRA DAWN', 'Priest', 'healer');
    raise exception 'FAIL: duplicate name allowed';
  exception when unique_violation or check_violation then null;
  end;
end $$;

-- Setting a main swaps it in one call.
select public.set_main_character((select id from public.characters where name = 'Mira Dawn'));
select public.set_main_character((select id from public.characters where name = 'Miralock Dawn'));
do $$ begin
  assert (select count(*) from public.characters where owner_id = '00000000-0000-0000-0000-000000000002' and is_main) = 1, 'exactly one main';
  assert (select is_main from public.characters where name = 'Miralock Dawn'), 'new main set';
end $$;

-- A member cannot read officer notes, change their own role, or change roles.
do $$ begin
  assert (select count(*) from public.player_notes) = 0, 'member sees no notes';
  begin
    update public.players set role = 'gm' where id = '00000000-0000-0000-0000-000000000002';
    raise exception 'FAIL: member changed own role';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_player_role('00000000-0000-0000-0000-000000000002', 'officer');
    raise exception 'FAIL: member changed a role';
  exception when raise_exception then null;
  end;
end $$;

-- Names come from Discord, so a member can't rename themselves, and the
-- unused time zone can't be written either.
do $$ begin
  begin
    update public.players set display_name = 'Mira the Wise' where id = '00000000-0000-0000-0000-000000000002';
    raise exception 'FAIL: member renamed themselves';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.players set timezone = 'Australia/Perth' where id = '00000000-0000-0000-0000-000000000002';
    raise exception 'FAIL: member wrote a time zone';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Anyone can read names and ranks, but not Discord ids or pictures.
do $$ begin
  perform id, display_name, role, has_login, created_at from public.players;
  begin
    perform discord_id from public.players;
    raise exception 'FAIL: member read Discord ids';
  exception when insufficient_privilege then null;
  end;
  begin
    perform avatar_url from public.players;
    raise exception 'FAIL: member read pictures';
  exception when insufficient_privilege then null;
  end;
end $$;

-- The GM appoints an officer and a raid leader.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', false);
select public.set_player_role('00000000-0000-0000-0000-000000000002', 'officer');
select public.set_player_role('00000000-0000-0000-0000-000000000003', 'raid_leader');

-- The officer writes a note, and can hand out any role like the GM.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
insert into public.player_notes (player_id, note, updated_by)
  values ('00000000-0000-0000-0000-000000000003', 'Prefers to raid with Mira', '00000000-0000-0000-0000-000000000002');
select public.set_player_role('00000000-0000-0000-0000-000000000003', 'officer');
select public.set_player_role('00000000-0000-0000-0000-000000000003', 'raid_leader');
do $$ begin
  assert (select count(*) from public.player_notes) = 1, 'officer sees notes';
  assert (select role from public.players where id = '00000000-0000-0000-0000-000000000003') = 'raid_leader', 'officer changed roles';
end $$;

-- A raid leader cannot read notes.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', false);
do $$ begin
  assert (select count(*) from public.player_notes) = 0, 'raid leader sees no notes';
end $$;

-- Names need a first name and a surname. Paladins are playable.
do $$ begin
  begin
    insert into public.characters (owner_id, name, class, role)
      values ('00000000-0000-0000-0000-000000000003', 'Thornby', 'Paladin', 'tank');
    raise exception 'FAIL: one-part name allowed';
  exception when check_violation then null;
  end;
end $$;

-- A character lists its main role among its roles, once, even when left out.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', false);
update public.characters set roles = '{damage,damage}' where name = 'Miratank Dawn';
do $$ begin
  assert (select roles from public.characters where name = 'Miratank Dawn') = '{tank,damage}'::public.raid_role[],
    'main role added and duplicates dropped';
  assert (select roles from public.characters where name = 'Mira Dawn') = '{healer}'::public.raid_role[],
    'a character saved without roles plays its main role';
end $$;
update public.characters set role = 'damage' where name = 'Miratank Dawn';
do $$ begin
  assert (select roles from public.characters where name = 'Miratank Dawn') = '{tank,damage}'::public.raid_role[],
    'changing the main role keeps the others';
end $$;
reset role;

-- The public (anon) can see players and characters but not notes.
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from public.characters) = 4, 'anon sees characters';
  assert (select count(*) from public.players) = 3, 'anon sees players';
end $$;
do $$ begin
  begin
    perform count(*) from public.player_notes;
    raise exception 'FAIL: anon read notes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform discord_id from public.players;
    raise exception 'FAIL: anon read Discord ids';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

\echo 'All schema tests passed'
