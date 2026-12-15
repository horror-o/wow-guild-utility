-- Behaviour tests for raiders, signups and waiting players.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000051', '{"provider_id":"1051","full_name":"rofficer","name":"rofficer#0"}'),
  ('00000000-0000-0000-0000-000000000052', '{"provider_id":"1052","full_name":"rraider","name":"rraider#0"}'),
  ('00000000-0000-0000-0000-000000000053', '{"provider_id":"1053","full_name":"rpug","name":"rpug#0"}');

update public.players set role = 'officer' where discord_id = '1051';
update public.players set role = 'raider' where discord_id = '1052';

insert into public.characters (owner_id, name, class, role, is_main) values
  ('00000000-0000-0000-0000-000000000051', 'Offi Cer', 'Warrior', 'tank', true),
  ('00000000-0000-0000-0000-000000000052', 'Raid Er', 'Mage', 'damage', true),
  ('00000000-0000-0000-0000-000000000053', 'Pug Ger', 'Rogue', 'damage', true);

create function pg_temp.signup(player text, raid uuid) returns public.raid_signups language sql as $$
  select * from public.raid_signups where player_id = player::uuid and raid_id = raid
$$;

create function pg_temp.signup_pings(player text) returns bigint language sql as $$
  select count(*) from public.availability_pings where player_id = player::uuid and kind = 'signup'
$$;

-- Raiders and members both fill in availability. Members never start a quiet
-- window, so their changes never ping the officers.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000052', false);
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb);
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000053', false);
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb);
select public.set_availability('[{"weekday": 4, "slot": 42}]'::jsonb);
reset role;
do $$ begin
  assert (select count(*) from public.availability where player_id = '00000000-0000-0000-0000-000000000053') = 1,
    'a member saved availability';
  assert exists (select 1 from public.availability_windows where player_id = '00000000-0000-0000-0000-000000000052'),
    'a raider starts a quiet window';
  assert not exists (select 1 from public.availability_windows where player_id = '00000000-0000-0000-0000-000000000053'),
    'a member starts no quiet window';
  assert not exists (select 1 from public.availability_pings
    where player_id = '00000000-0000-0000-0000-000000000053' and kind = 'availability'), 'a member never pings';
end $$;

-- A new raid signs nobody up. Raiders sign up for each raid like everyone else.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000051', false);
set role authenticated;
insert into public.raids (id, instance, title, starts_at, size) values
  ('00000000-0000-0000-0000-0000000000d1', 'Barrow Deeps', 'Team A', now() + interval '3 days', 10),
  ('00000000-0000-0000-0000-0000000000d2', 'Barrow Deeps', 'Team B', now() + interval '3 days 1 hour', 10),
  ('00000000-0000-0000-0000-0000000000d3', 'Barrow Deeps', 'Old', now() - interval '3 days', 10);
reset role;
do $$ begin
  assert not exists (select 1 from public.raid_signups
    where raid_id in ('00000000-0000-0000-0000-0000000000d1', '00000000-0000-0000-0000-0000000000d2')),
    'nobody signed up by the site';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000052', false);
set role authenticated;
insert into public.raid_signups (raid_id, character_id, player_id, answer)
  select '00000000-0000-0000-0000-0000000000d1', id, owner_id, 'coming' from public.characters where name = 'Raid Er';
reset role;
do $$ begin
  assert (pg_temp.signup('00000000-0000-0000-0000-000000000052', '00000000-0000-0000-0000-0000000000d1')).placement = 'reserve',
    'a signup starts in the reserves';
  assert pg_temp.signup_pings('00000000-0000-0000-0000-000000000052') = 0, 'signing up as coming does not ping';
end $$;

-- A raider saying they can't make it pings the officers. Leaders changing it don't.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000052', false);
set role authenticated;
update public.raid_signups set answer = 'absent'
  where player_id = '00000000-0000-0000-0000-000000000052' and raid_id = '00000000-0000-0000-0000-0000000000d1';
reset role;
do $$ begin
  assert pg_temp.signup_pings('00000000-0000-0000-0000-000000000052') = 1, 'absent pings';
  assert exists (select 1 from public.availability_pings where kind = 'signup' and answer = 'absent'
    and raid_id = '00000000-0000-0000-0000-0000000000d1'), 'ping names the raid';
end $$;

set role authenticated;
update public.raid_signups set answer = 'coming'
  where player_id = '00000000-0000-0000-0000-000000000052' and raid_id = '00000000-0000-0000-0000-0000000000d1';
reset role;
do $$ begin
  assert pg_temp.signup_pings('00000000-0000-0000-0000-000000000052') = 2, 'coming back pings';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000051', false);
set role authenticated;
update public.raid_signups set answer = 'maybe'
  where player_id = '00000000-0000-0000-0000-000000000052' and raid_id = '00000000-0000-0000-0000-0000000000d1';
update public.raid_signups set answer = 'absent'
  where player_id = '00000000-0000-0000-0000-000000000052' and raid_id = '00000000-0000-0000-0000-0000000000d1';
reset role;
do $$ begin
  assert pg_temp.signup_pings('00000000-0000-0000-0000-000000000052') = 2, 'only the player''s own changes ping';
end $$;

-- A pug's answers never ping.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000053', false);
set role authenticated;
insert into public.raid_signups (raid_id, character_id, player_id, answer)
  select '00000000-0000-0000-0000-0000000000d1', id, owner_id, 'coming' from public.characters where name = 'Pug Ger';
update public.raid_signups set answer = 'absent'
  where player_id = '00000000-0000-0000-0000-000000000053' and raid_id = '00000000-0000-0000-0000-0000000000d1';
reset role;
do $$ begin
  assert pg_temp.signup_pings('00000000-0000-0000-0000-000000000053') = 0, 'pugs do not ping';
end $$;

-- Changing rank signs nobody up and takes nothing away.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000051', false);
set role authenticated;
select public.set_player_role('00000000-0000-0000-0000-000000000053', 'raider');
select public.set_player_role('00000000-0000-0000-0000-000000000053', 'member');
reset role;
do $$ begin
  assert (pg_temp.signup('00000000-0000-0000-0000-000000000053', '00000000-0000-0000-0000-0000000000d2')).id is null,
    'no signup from becoming a raider';
  assert (pg_temp.signup('00000000-0000-0000-0000-000000000053', '00000000-0000-0000-0000-0000000000d1')).answer = 'absent',
    'their own signup stays';
end $$;

-- Can't make it takes someone out of the team, and coming back keeps their place in the reserves.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000051', false);
set role authenticated;
insert into public.raid_signups (raid_id, character_id, player_id, answer)
  select '00000000-0000-0000-0000-0000000000d2', id, owner_id, 'coming' from public.characters where name = 'Raid Er';
insert into public.raid_signups (raid_id, character_id, player_id, answer)
  select '00000000-0000-0000-0000-0000000000d2', id, owner_id, 'coming' from public.characters where name = 'Offi Cer';
select public.place_signup(
  (select id from public.raid_signups where raid_id = '00000000-0000-0000-0000-0000000000d2'
    and player_id = '00000000-0000-0000-0000-000000000052'), 'team');
reset role;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000052', false);
set role authenticated;
update public.raid_signups set answer = 'absent'
  where player_id = '00000000-0000-0000-0000-000000000052' and raid_id = '00000000-0000-0000-0000-0000000000d2';
reset role;
do $$ begin
  assert (pg_temp.signup('00000000-0000-0000-0000-000000000052', '00000000-0000-0000-0000-0000000000d2')).placement = 'reserve',
    'off the team';
end $$;
set role authenticated;
update public.raid_signups set answer = 'coming'
  where player_id = '00000000-0000-0000-0000-000000000052' and raid_id = '00000000-0000-0000-0000-0000000000d2';
reset role;
do $$ begin
  assert (pg_temp.signup('00000000-0000-0000-0000-000000000052', '00000000-0000-0000-0000-0000000000d2')).reserve_order
    < (pg_temp.signup('00000000-0000-0000-0000-000000000051', '00000000-0000-0000-0000-0000000000d2')).reserve_order,
    'keeps their place ahead of later signups';
end $$;

-- Raiders can withdraw a signup made by mistake.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000052', false);
set role authenticated;
delete from public.raid_signups
  where player_id = '00000000-0000-0000-0000-000000000052' and raid_id = '00000000-0000-0000-0000-0000000000d2';
reset role;
do $$ begin
  assert (pg_temp.signup('00000000-0000-0000-0000-000000000052', '00000000-0000-0000-0000-0000000000d2')).id is null,
    'withdrawn';
end $$;

-- Only officers add waiting players.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000052', false);
set role authenticated;
do $$ begin
  perform public.add_waiting_player('Wait Ing', 'Priest', '', 'healer', null, null, 'raider');
  raise exception 'a raider added a waiting player';
exception when raise_exception then
  if sqlerrm not like 'Only officers%' then raise; end if;
end $$;
reset role;

-- An officer adds two waiting raiders: one with a Discord username, one without.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000051', false);
set role authenticated;
select public.add_waiting_player('Heal Bot', 'Priest', 'Holy', 'healer', '{healer,damage}', '@HealBot_1', 'raider');
select public.add_waiting_player('Tank Mule', 'Warrior', 'Protection', 'tank', null, null, 'raider');
do $$ begin
  perform public.add_waiting_player('Some One', 'Mage', '', 'damage', null, 'rraider', 'raider');
  raise exception 'added a waiting player for someone already signed in';
exception when unique_violation then null;
end $$;
reset role;
do $$
declare
  heal uuid := (select owner_id from public.characters where name = 'Heal Bot');
begin
  assert (select not has_login and role = 'raider' and display_name = 'healbot_1' from public.players where id = heal),
    'waiting raider added';
  assert (select discord_username from public.waiting_players where player_id = heal) = 'healbot_1',
    'username tidied';
  assert not exists (select 1 from public.raid_signups where player_id = heal), 'nobody signed up by the site';
end $$;

-- Officers can sign up a player who has not signed in yet.
set role authenticated;
insert into public.raid_signups (raid_id, character_id, player_id, answer)
  select '00000000-0000-0000-0000-0000000000d1', id, owner_id, 'coming' from public.characters where name = 'Heal Bot';
reset role;

-- Members can't see who is waiting for which Discord login.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000052', false);
set role authenticated;
do $$ begin
  assert (select count(*) from public.waiting_players) = 0, 'raiders cannot read waiting players';
end $$;
reset role;

-- Signing in with the expected Discord username links straight away.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000054', '{"provider_id":"1054","full_name":"healbot_1","name":"healbot_1#0","custom_claims":{"global_name":"Healy"}}');
do $$
declare
  me uuid := '00000000-0000-0000-0000-000000000054';
begin
  assert not exists (select 1 from public.characters c join public.players p on p.id = c.owner_id
    where c.name = 'Heal Bot' and not p.has_login), 'waiting player gone';
  assert (select owner_id from public.characters where name = 'Heal Bot') = me, 'character moved';
  assert (select role from public.players where id = me) = 'raider', 'rank carried over';
  assert (select display_name from public.players where id = me) = 'Healy', 'keeps their Discord name';
  assert (select player_id from public.raid_signups s join public.characters c on c.id = s.character_id
    where c.name = 'Heal Bot' and s.raid_id = '00000000-0000-0000-0000-0000000000d1') = me, 'signup moved';
  assert (select count(*) from public.availability_pings where kind = 'claim') = 0, 'a Discord match does not ping';
end $$;

-- Without a Discord username, adding the character's name links it and pings.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000055', '{"provider_id":"1055","full_name":"tankmule","name":"tankmule#0"}');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000055', false);
set role authenticated;
do $$ begin
  assert public.claim_character('nobody here') = 'none', 'nothing to claim';
  assert public.claim_character(' tank mule ') = 'linked', 'claimed by name';
  assert public.claim_character('Tank Mule') = 'none', 'only once';
end $$;
reset role;
do $$ begin
  assert (select owner_id from public.characters where name = 'Tank Mule') = '00000000-0000-0000-0000-000000000055', 'moved';
  assert (select is_main from public.characters where name = 'Tank Mule'), 'still their main';
  assert (select role from public.players where id = '00000000-0000-0000-0000-000000000055') = 'raider', 'now a raider';
  assert (select count(*) from public.availability_pings where kind = 'claim'
    and player_id = '00000000-0000-0000-0000-000000000055') = 1, 'claim by name pings';
end $$;

-- A character held for another Discord username can't be claimed by name.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000051', false);
set role authenticated;
select public.add_waiting_player('Held Back', 'Hunter', '', 'damage', null, 'someoneelse', 'raider');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000053', false);
do $$ begin
  assert public.claim_character('Held Back') = 'held', 'held for someone else';
end $$;

-- Changing your own profile to that Discord username doesn't help. Only the
-- Discord login record counts.
reset role;
update auth.users set raw_user_meta_data = raw_user_meta_data || '{"name":"someoneelse#0","full_name":"someoneelse"}'
  where id = '00000000-0000-0000-0000-000000000053';
set role authenticated;
do $$ begin
  assert public.claim_character('Held Back') = 'held', 'a changed profile does not claim';
end $$;
reset role;

-- A login with no Discord login record, such as an email sign-up, never links.
alter table auth.users disable trigger zz_stub_discord_identity;
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000056', '{"provider_id":"1056","full_name":"someoneelse","name":"someoneelse#0"}');
alter table auth.users enable trigger zz_stub_discord_identity;
do $$ begin
  assert (select p.has_login = false from public.characters c join public.players p on p.id = c.owner_id
    where c.name = 'Held Back'), 'still waiting';
  assert (select discord_id from public.players where id = '00000000-0000-0000-0000-000000000056') is null,
    'no Discord id without a Discord login record';
end $$;
delete from auth.users where id = '00000000-0000-0000-0000-000000000056';
set role authenticated;

-- Officers remove waiting players, but never players with a login.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000051', false);
select public.remove_waiting_player((select owner_id from public.characters where name = 'Held Back'));
do $$ begin
  perform public.remove_waiting_player('00000000-0000-0000-0000-000000000053');
  raise exception 'removed a player with a login';
exception when raise_exception then
  if sqlerrm <> 'Player not found' then raise; end if;
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.characters where name = 'Held Back'), 'waiting player removed';
end $$;

-- Deleting a login still deletes its player.
delete from auth.users where id = '00000000-0000-0000-0000-000000000055';
do $$ begin
  assert not exists (select 1 from public.players where id = '00000000-0000-0000-0000-000000000055'), 'player deleted with login';
end $$;

\o
\echo All raider tests passed
