-- Behaviour tests for raids, signups and reserves.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000011', '{"provider_id":"1011","full_name":"Officer"}'),
  ('00000000-0000-0000-0000-000000000012', '{"provider_id":"1012","full_name":"Leader"}'),
  ('00000000-0000-0000-0000-000000000013', '{"provider_id":"1013","full_name":"Member"}'),
  ('00000000-0000-0000-0000-000000000014', '{"provider_id":"1014","full_name":"Other"}');

update public.players set role = 'officer' where discord_id = '1011';
update public.players set role = 'raid_leader' where discord_id = '1012';

insert into public.characters (id, owner_id, name, class, role) values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000013', 'Bramble Oak', 'Druid', 'tank'),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000013', 'Bramblet Oak', 'Mage', 'damage'),
  ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000014', 'Hexa Vane', 'Warlock', 'damage'),
  ('00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-000000000012', 'Ledge Stone', 'Warrior', 'tank');

set role authenticated;

-- Only officers schedule raids.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
do $$ begin
  begin
    insert into public.raids (instance, title, starts_at, size) values ('Barrow Deeps', 'Team A', now(), 10);
    raise exception 'FAIL: raid leader added a raid';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
insert into public.raids (id, instance, title, starts_at, size, leader_id) values
  ('00000000-0000-0000-0000-0000000000a1', 'Barrow Deeps', 'Team A', '2026-12-11 09:30+00', 10, '00000000-0000-0000-0000-000000000012'),
  ('00000000-0000-0000-0000-0000000000a2', 'Barrow Deeps', 'Team B', '2026-12-11 11:00+00', 10, null),
  ('00000000-0000-0000-0000-0000000000a3', 'Barrow Deeps', 'Tiny', '2026-12-14 09:00+00', 5, null);

-- Any character can lead, and the person behind it follows. A leader given only
-- as a person, as older pages do, leads on their main.
update public.raids set leader_character_id = '00000000-0000-0000-0000-0000000000c2'
  where id = '00000000-0000-0000-0000-0000000000a2';
do $$ begin
  assert (select leader_character_id from public.raids where id = '00000000-0000-0000-0000-0000000000a1')
    = '00000000-0000-0000-0000-0000000000c4', 'person only leader gets a character';
  assert (select leader_id from public.raids where id = '00000000-0000-0000-0000-0000000000a2')
    = '00000000-0000-0000-0000-000000000013', 'member leads on their character';
end $$;

-- A member signs up their own character. It lands on the reserves even if they ask for the team.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
insert into public.raid_signups (raid_id, character_id, player_id, placement) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000014', 'team');
do $$ begin
  assert (select player_id from public.raid_signups where character_id = '00000000-0000-0000-0000-0000000000c1')
    = '00000000-0000-0000-0000-000000000013', 'player is the character owner';
  assert (select placement from public.raid_signups where character_id = '00000000-0000-0000-0000-0000000000c1')
    = 'reserve', 'members cannot place themselves';
end $$;

-- One character per person per raid.
do $$ begin
  begin
    insert into public.raid_signups (raid_id, character_id, player_id)
      values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000013');
    raise exception 'FAIL: two characters in one raid';
  exception when unique_violation then null;
  end;
end $$;

-- A member cannot sign up someone else's character.
do $$ begin
  begin
    insert into public.raid_signups (raid_id, character_id, player_id)
      values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000013');
    raise exception 'FAIL: signed up another player''s character';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A member can switch character and answer, but not their placement or order.
update public.raid_signups set character_id = '00000000-0000-0000-0000-0000000000c2', answer = 'maybe'
  where raid_id = '00000000-0000-0000-0000-0000000000a1' and player_id = '00000000-0000-0000-0000-000000000013';
do $$ begin
  begin
    update public.raid_signups set placement = 'team' where player_id = '00000000-0000-0000-0000-000000000013';
    raise exception 'FAIL: member changed placement';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.place_signup((select id from public.raid_signups where player_id = '00000000-0000-0000-0000-000000000013' limit 1), 'team');
    raise exception 'FAIL: member placed themselves';
  exception when raise_exception then null;
  end;
end $$;

-- Others sign up after; reserves keep signup order.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000014', false);
insert into public.raid_signups (raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000014'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000014');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
insert into public.raid_signups (raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-000000000012');
do $$ begin
  assert (select array_agg(c.name order by s.reserve_order) from public.raid_signups s join public.characters c on c.id = s.character_id
          where s.raid_id = '00000000-0000-0000-0000-0000000000a1') = array['Bramblet Oak', 'Hexa Vane', 'Ledge Stone'], 'signup order';
end $$;

-- The raid leader puts people in the team and reorders the reserves.
select public.place_signup(id, 'team') from public.raid_signups
  where raid_id = '00000000-0000-0000-0000-0000000000a1' and character_id = '00000000-0000-0000-0000-0000000000c3';
select public.set_reserve_order('00000000-0000-0000-0000-0000000000a1', array[
  (select id from public.raid_signups where character_id = '00000000-0000-0000-0000-0000000000c4' and raid_id = '00000000-0000-0000-0000-0000000000a1')]);
do $$ begin
  assert (select placement from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
          and character_id = '00000000-0000-0000-0000-0000000000c3') = 'team', 'placed in team';
  assert (select array_agg(c.name order by s.reserve_order) from public.raid_signups s join public.characters c on c.id = s.character_id
          where s.raid_id = '00000000-0000-0000-0000-0000000000a1' and s.placement = 'reserve') = array['Ledge Stone', 'Bramblet Oak'], 'reordered reserves';
end $$;

-- Nobody is in two teams at the same time, even on another character.
do $$ begin
  begin
    perform public.place_signup((select id from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a2'
      and player_id = '00000000-0000-0000-0000-000000000014'), 'team');
    raise exception 'FAIL: same person in two teams at once';
  exception when check_violation then null;
  end;
end $$;

-- Saying "can't make it" takes you out of the team.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000014', false);
update public.raid_signups set answer = 'absent'
  where raid_id = '00000000-0000-0000-0000-0000000000a1' and player_id = '00000000-0000-0000-0000-000000000014';
do $$ begin
  assert (select placement from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
          and player_id = '00000000-0000-0000-0000-000000000014') = 'reserve', 'absent leaves the team';
end $$;

-- A team never goes over the raid size.
reset role;
insert into auth.users (id, raw_user_meta_data)
  select ('00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'))::uuid, jsonb_build_object('provider_id', 'size' || n, 'full_name', 'P' || n)
  from generate_series(1, 6) n;
insert into public.characters (owner_id, name, class, role)
  select ('00000000-0000-0000-0000-0000000001' || lpad(n::text, 2, '0'))::uuid, 'Size' || chr(96 + n) || ' Test', 'Rogue', 'damage'
  from generate_series(1, 6) n;
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
insert into public.raid_signups (raid_id, character_id, player_id)
  select '00000000-0000-0000-0000-0000000000a3', c.id, c.owner_id from public.characters c where c.name like 'Size%';
do $$
declare s record;
begin
  for s in select id from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a3' order by reserve_order limit 5 loop
    perform public.place_signup(s.id, 'team');
  end loop;
  begin
    perform public.place_signup((select id from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a3'
      and placement = 'reserve' order by reserve_order limit 1), 'team');
    raise exception 'FAIL: team went over the raid size';
  exception when check_violation then null;
  end;
end $$;

-- Raid leaders change the mix of roles for a raid and the role someone plays in it.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select public.set_raid_roles('00000000-0000-0000-0000-0000000000a1', 3, 2);
select public.set_signup_role((select id from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
  and player_id = '00000000-0000-0000-0000-000000000013'), 'healer');
do $$ begin
  assert (select tanks = 3 and healers = 2 from public.raids where id = '00000000-0000-0000-0000-0000000000a1'), 'mix set';
  assert (select role from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
          and player_id = '00000000-0000-0000-0000-000000000013') = 'healer', 'role set';
  begin
    perform public.set_raid_roles('00000000-0000-0000-0000-0000000000a1', 6, 5);
    raise exception 'FAIL: more roles than places' using errcode = 'assert_failure';
  exception when check_violation then null;
  end;
end $$;

-- Members can't change roles, even on their own signup. A new character plays its own role.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
do $$ begin
  begin
    perform public.set_raid_roles('00000000-0000-0000-0000-0000000000a1', 1, 1);
    raise exception 'FAIL: member changed the mix' using errcode = 'assert_failure';
  exception when raise_exception then null;
  end;
  begin
    perform public.set_signup_role((select id from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
      and player_id = '00000000-0000-0000-0000-000000000013'), 'tank');
    raise exception 'FAIL: member changed a role' using errcode = 'assert_failure';
  exception when raise_exception then null;
  end;
  begin
    update public.raid_signups set role = 'tank' where player_id = '00000000-0000-0000-0000-000000000013';
    raise exception 'FAIL: member wrote a role' using errcode = 'assert_failure';
  exception when insufficient_privilege then null;
  end;
end $$;
update public.raid_signups
  set character_id = case when character_id = '00000000-0000-0000-0000-0000000000c1'
    then '00000000-0000-0000-0000-0000000000c2'::uuid else '00000000-0000-0000-0000-0000000000c1'::uuid end
  where raid_id = '00000000-0000-0000-0000-0000000000a1' and player_id = '00000000-0000-0000-0000-000000000013';
do $$ begin
  assert (select role is null from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
          and player_id = '00000000-0000-0000-0000-000000000013'), 'new character plays its own role';
end $$;

-- Both empty is the usual mix again.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select public.set_raid_roles('00000000-0000-0000-0000-0000000000a1', null, null);
do $$ begin
  assert (select tanks is null and healers is null from public.raids where id = '00000000-0000-0000-0000-0000000000a1'), 'usual mix';
end $$;

-- Raid leaders pick the main tank, only from the raid's own signups. Members can't.
select public.set_main_tank('00000000-0000-0000-0000-0000000000a1', (select id from public.raid_signups
  where raid_id = '00000000-0000-0000-0000-0000000000a1' and player_id = '00000000-0000-0000-0000-000000000014'));
do $$ begin
  assert (select main_tank_id from public.raids where id = '00000000-0000-0000-0000-0000000000a1') = (select id
    from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
    and player_id = '00000000-0000-0000-0000-000000000014'), 'main tank set';
  begin
    perform public.set_main_tank('00000000-0000-0000-0000-0000000000a2', (select id from public.raid_signups
      where raid_id = '00000000-0000-0000-0000-0000000000a1' limit 1));
    raise exception 'FAIL: main tank from another raid' using errcode = 'assert_failure';
  exception when raise_exception then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
do $$ begin
  begin
    perform public.set_main_tank('00000000-0000-0000-0000-0000000000a1', null);
    raise exception 'FAIL: member picked the main tank' using errcode = 'assert_failure';
  exception when raise_exception then null;
  end;
end $$;
-- Their signup going clears it.
reset role;
delete from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000a1'
  and player_id = '00000000-0000-0000-0000-000000000014';
do $$ begin
  assert (select main_tank_id is null from public.raids where id = '00000000-0000-0000-0000-0000000000a1'), 'main tank gone';
end $$;

-- A raid whose leading character is deleted has no leader.
reset role;
insert into public.characters (id, owner_id, name, class, role) values
  ('00000000-0000-0000-0000-0000000000c5', '00000000-0000-0000-0000-000000000014', 'Spare Lead', 'Priest', 'healer');
update public.raids set leader_character_id = '00000000-0000-0000-0000-0000000000c5'
  where id = '00000000-0000-0000-0000-0000000000a3';
do $$ begin
  assert (select leader_id from public.raids where id = '00000000-0000-0000-0000-0000000000a3')
    = '00000000-0000-0000-0000-000000000014', 'leader set';
end $$;
delete from public.characters where id = '00000000-0000-0000-0000-0000000000c5';
do $$ begin
  assert (select leader_character_id is null and leader_id is null from public.raids
          where id = '00000000-0000-0000-0000-0000000000a3'), 'deleted leader cleared';
end $$;

-- The public sees raids and signups but cannot sign up.
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from public.raids) = 3, 'anon sees raids';
  assert (select count(*) from public.raid_signups) > 0, 'anon sees signups';
  begin
    insert into public.raid_signups (raid_id, character_id, player_id)
      values ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-000000000014');
    raise exception 'FAIL: anon signed up';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Raid notes are for raid leaders and above.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
insert into public.raid_notes (raid_id, note) values ('00000000-0000-0000-0000-0000000000a1', 'Maybe');
insert into public.raid_notes (raid_id, note) values ('00000000-0000-0000-0000-0000000000a1', 'Tentative')
  on conflict (raid_id) do update set note = excluded.note;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
do $$ begin
  assert (select note from public.raid_notes) = 'Tentative', 'officer reads the raid leader''s note';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
update public.raid_notes set note = 'Changed';
delete from public.raid_notes;
do $$ begin
  assert (select count(*) from public.raid_notes) = 0, 'member sees no raid notes';
  begin
    insert into public.raid_notes (raid_id, note) values ('00000000-0000-0000-0000-0000000000a2', 'Hello');
    raise exception 'FAIL: member wrote a raid note';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select note from public.raid_notes) = 'Tentative', 'member cannot change or delete a raid note';
end $$;
update public.players set role = 'raider' where discord_id = '1013';
set role authenticated;
do $$ begin
  assert (select count(*) from public.raid_notes) = 0, 'raider sees no raid notes';
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  begin
    perform count(*) from public.raid_notes;
    raise exception 'FAIL: anon read raid notes';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.raids where id = '00000000-0000-0000-0000-0000000000a1';
do $$ begin
  assert (select count(*) from public.raid_notes) = 0, 'a cancelled raid takes its note with it';
end $$;

-- Raid leaders write the raid's public notes, and everyone reads them.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
select public.set_raid_notes('00000000-0000-0000-0000-0000000000a2', 'Bring potions');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
do $$ begin
  begin
    perform public.set_raid_notes('00000000-0000-0000-0000-0000000000a2', 'Hello');
    raise exception 'FAIL: a raider changed the raid notes';
  exception when raise_exception then
    if sqlerrm like 'FAIL%' then raise; end if;
  end;
end $$;
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select notes from public.raids where id = '00000000-0000-0000-0000-0000000000a2') = 'Bring potions', 'anon reads raid notes';
  begin
    perform public.set_raid_notes('00000000-0000-0000-0000-0000000000a2', 'Hello');
    raise exception 'FAIL: anon changed the raid notes';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Notes on a signup are for the same people as the leaders' notes on a raid. The player they are about can't read them.
insert into public.raids (id, instance, title, starts_at, size) values
  ('00000000-0000-0000-0000-0000000000a4', 'Barrow Deeps', 'Notes', '2027-01-20 09:00+00', 10);
insert into public.raid_signups (id, raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000013');
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000012', false);
insert into public.raid_signup_notes (signup_id, note) values ('00000000-0000-0000-0000-0000000000e4', 'Late')
  on conflict (signup_id) do update set note = excluded.note;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000011', false);
do $$ begin
  assert (select note from public.raid_signup_notes) = 'Late', 'officer reads the raid leader''s signup note';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000013', false);
update public.raid_signup_notes set note = 'Changed';
delete from public.raid_signup_notes;
do $$ begin
  assert (select count(*) from public.raid_signup_notes) = 0, 'a player sees no note on their signup';
  begin
    insert into public.raid_signup_notes (signup_id, note) values ('00000000-0000-0000-0000-0000000000e4', 'Hello')
      on conflict (signup_id) do update set note = excluded.note;
    raise exception 'FAIL: a player wrote a signup note';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select note from public.raid_signup_notes) = 'Late', 'a player cannot change or delete a signup note';
end $$;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  begin
    perform count(*) from public.raid_signup_notes;
    raise exception 'FAIL: anon read signup notes';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
delete from public.raid_signups where id = '00000000-0000-0000-0000-0000000000e4';
do $$ begin
  assert (select count(*) from public.raid_signup_notes) = 0, 'withdrawing takes the note with it';
end $$;

\echo 'All raid tests passed'
