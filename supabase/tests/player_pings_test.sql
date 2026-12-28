-- Behaviour tests for the pings players get about raids.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', '{"provider_id":"1191","full_name":"Player Ping Officer"}'),
  ('00000000-0000-0000-0000-0000000000f2', '{"provider_id":"1192","full_name":"Player Ping Raider"}'),
  ('00000000-0000-0000-0000-0000000000f3', '{"provider_id":"1193","full_name":"Player Ping Member"}');

update public.players set role = 'officer' where discord_id = '1191';
update public.players set role = 'raider' where discord_id = '1192';

insert into public.players (id, display_name, role, has_login) values
  ('00000000-0000-0000-0000-0000000000f4', 'Player Ping Waiting', 'raider', false);

insert into public.characters (id, owner_id, name, class, role) values
  ('00000000-0000-0000-0000-0000000009c1', '00000000-0000-0000-0000-0000000000f1', 'Pinged Officer', 'Mage', 'damage'),
  ('00000000-0000-0000-0000-0000000009c2', '00000000-0000-0000-0000-0000000000f2', 'Pinged Raider', 'Mage', 'damage'),
  ('00000000-0000-0000-0000-0000000009c3', '00000000-0000-0000-0000-0000000000f3', 'Pinged Member', 'Mage', 'damage'),
  ('00000000-0000-0000-0000-0000000009c4', '00000000-0000-0000-0000-0000000000f4', 'Pinged Waiting', 'Mage', 'damage');

create function pg_temp.be(who text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-0000000000' || who, false)
$$;

-- A player's pings, oldest first: kind, the signup before, the signup now, and * for not seen yet.
create function pg_temp.pings(who text) returns text language sql security definer as $$
  select coalesce(string_agg(
    concat_ws(' ', kind || case when seen_at is null then '*' else '' end,
      case when kind = 'signup' then
        coalesce(was_answer || '/' || was_placement, 'none') || ' > ' || coalesce(answer || '/' || placement, 'none')
      end), ', ' order by changed_at, kind), '')
  from public.player_pings where player_id = ('00000000-0000-0000-0000-0000000000' || who)::uuid
$$;

create function pg_temp.signup(who text) returns uuid language sql security definer as $$
  select id from public.raid_signups
  where raid_id = '00000000-0000-0000-0000-0000000009a1' and player_id = ('00000000-0000-0000-0000-0000000000' || who)::uuid
$$;

create function pg_temp.expect(got text, want text, rule text) returns void language plpgsql as $$
begin
  if got is distinct from want then
    raise exception 'FAIL: %. Wanted "%", got "%"', rule, want, got;
  end if;
end;
$$;

-- Earlier test files booked raids of their own.
delete from public.player_pings;

-- New raids -------------------------------------------------------------------------
set role authenticated;
select pg_temp.be('f1');
insert into public.raids (id, instance, title, starts_at, size) values
  ('00000000-0000-0000-0000-0000000009a1', 'Barrow Deeps', 'Ping test', now() + interval '3 days', 10),
  ('00000000-0000-0000-0000-0000000009a2', 'Barrow Deeps', 'Long gone', now() - interval '3 days', 10);
select pg_temp.expect(pg_temp.pings('f2'), 'raid*', 'a new raid pings raiders, a past one does not');
select pg_temp.expect(pg_temp.pings('f3'), 'raid*', 'a new raid pings members');
select pg_temp.expect(pg_temp.pings('f1'), '', 'booking a raid does not ping yourself');
select pg_temp.expect(pg_temp.pings('f4'), '', 'players who never signed in get no pings');

-- Signing up yourself --------------------------------------------------------------------
select pg_temp.be('f2');
insert into public.raid_signups (raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009c2', '00000000-0000-0000-0000-0000000000f2');
select pg_temp.expect(pg_temp.pings('f2'), 'raid', 'signing up marks the raid ping as seen and adds none');

-- A leader changes the team ----------------------------------------------------------------
select pg_temp.be('f1');
select public.place_signup(pg_temp.signup('f2'), 'team');
select pg_temp.expect(pg_temp.pings('f2'), 'raid, signup* coming/reserve > coming/team', 'joining the team pings');

update public.raid_signups set answer = 'maybe' where id = pg_temp.signup('f2');
select pg_temp.expect(pg_temp.pings('f2'), 'raid, signup* coming/reserve > maybe/team', 'an unseen ping keeps up');

update public.raid_signups set answer = 'coming' where id = pg_temp.signup('f2');
select public.place_signup(pg_temp.signup('f2'), 'reserve');
select pg_temp.expect(pg_temp.pings('f2'), 'raid', 'an unseen ping goes when nothing changed in the end');

select public.place_signup(pg_temp.signup('f2'), 'team');
select pg_temp.be('f2');
update public.player_pings set seen_at = now() where seen_at is null;
select pg_temp.be('f1');
update public.raid_signups set answer = 'absent' where id = pg_temp.signup('f2');
reset role;
do $$ begin
  assert (select count(*) from public.player_pings where player_id = '00000000-0000-0000-0000-0000000000f2'
    and kind = 'signup' and seen_at is not null and placement = 'team') = 1, 'a seen ping stays as it was';
  assert (select count(*) from public.player_pings where player_id = '00000000-0000-0000-0000-0000000000f2'
    and seen_at is null and was_placement = 'team' and answer = 'absent' and placement = 'reserve') = 1,
    'a change after they looked is a new ping';
end $$;
set role authenticated;

-- Changing the role or the order isn't a change of status.
delete from public.raid_signups where id = pg_temp.signup('f2');
reset role;
delete from public.player_pings;
set role authenticated;
insert into public.raid_signups (raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009c1', '00000000-0000-0000-0000-0000000000f1'),
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009c2', '00000000-0000-0000-0000-0000000000f2'),
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009c3', '00000000-0000-0000-0000-0000000000f3'),
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009c4', '00000000-0000-0000-0000-0000000000f4');
select pg_temp.expect(pg_temp.pings('f2'), 'signup* none > coming/reserve', 'being signed up by a leader pings');
select pg_temp.expect(pg_temp.pings('f1'), '', 'signing yourself up does not');
select pg_temp.expect(pg_temp.pings('f4'), '', 'nor for someone who never signed in');
select pg_temp.be('f2');
update public.player_pings set seen_at = now();
select pg_temp.be('f3');
update public.player_pings set seen_at = now();
select pg_temp.be('f1');
select public.set_signup_role(pg_temp.signup('f2'), 'healer');
select public.set_reserve_order('00000000-0000-0000-0000-0000000009a1', array[pg_temp.signup('f3'), pg_temp.signup('f2')]);
select pg_temp.expect(pg_temp.pings('f2'), 'signup none > coming/reserve', 'role and order changes are quiet');

-- Using a plan ---------------------------------------------------------------------------------
select public.place_signup(pg_temp.signup('f2'), 'team');
select pg_temp.be('f2');
update public.player_pings set seen_at = now();
select pg_temp.be('f1');
insert into public.raid_plans (id, name, size) values ('00000000-0000-0000-0000-0000000009b1', 'Ping plan', 10);
insert into public.raid_plan_slots (plan_id, character_id) values
  ('00000000-0000-0000-0000-0000000009b1', '00000000-0000-0000-0000-0000000009c2'),
  ('00000000-0000-0000-0000-0000000009b1', '00000000-0000-0000-0000-0000000009c3');
select public.apply_plan_to_raid('00000000-0000-0000-0000-0000000009b1', '00000000-0000-0000-0000-0000000009a1');
select pg_temp.expect(pg_temp.pings('f2'),
  'signup none > coming/reserve, signup coming/reserve > coming/team', 'a plan that keeps someone is quiet');
select pg_temp.expect(pg_temp.pings('f3'),
  'signup none > coming/reserve, signup* coming/reserve > coming/team', 'a plan that adds someone pings');

-- The same again with the first ping not looked at yet.
select public.apply_plan_to_raid('00000000-0000-0000-0000-0000000009b1', '00000000-0000-0000-0000-0000000009a1');
select pg_temp.expect(pg_temp.pings('f3'),
  'signup none > coming/reserve, signup* coming/reserve > coming/team', 'using a plan twice keeps the one ping');

-- Who can see and change pings --------------------------------------------------------------------
do $$ begin
  assert not exists (select 1 from public.player_pings where player_id <> auth.uid()), 'officers see only their own';
end $$;
select pg_temp.be('f3');
update public.player_pings set seen_at = now();
select pg_temp.expect((select count(*)::text from public.player_pings), '2', 'players see their own pings');
do $$ begin
  begin
    insert into public.player_pings (player_id, kind, instance) values (auth.uid(), 'cancelled', 'Fake');
    raise exception 'FAIL: player wrote a ping';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.player_pings set answer = 'absent';
    raise exception 'FAIL: player changed a ping';
  exception when insufficient_privilege then null;
  end;
end $$;
set role anon;
do $$ begin
  begin
    perform count(*) from public.player_pings;
    raise exception 'FAIL: visitor read pings';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Cancelling ------------------------------------------------------------------------------------------
set role authenticated;
select pg_temp.be('f3');
update public.raid_signups set answer = 'absent' where id = pg_temp.signup('f3');
select pg_temp.be('f1');
delete from public.raids where id = '00000000-0000-0000-0000-0000000009a1';
select pg_temp.expect(pg_temp.pings('f2'), 'cancelled*', 'a cancelled raid pings those signed up and clears the rest');
select pg_temp.expect(pg_temp.pings('f3'), '', 'but not those who could not make it');
select pg_temp.expect(pg_temp.pings('f1'), '', 'nor whoever cancelled it');
delete from public.raids where id = '00000000-0000-0000-0000-0000000009a2';
select pg_temp.expect(pg_temp.pings('f2'), 'cancelled*', 'removing an old raid is quiet');

-- Deleting a player with a signup still works.
insert into public.raids (id, instance, title, starts_at, size) values
  ('00000000-0000-0000-0000-0000000009a1', 'Barrow Deeps', 'Ping test', now() + interval '3 days', 10);
insert into public.raid_signups (raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-0000000009c2', '00000000-0000-0000-0000-0000000000f2');
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000f2';
do $$ begin
  assert not exists (select 1 from public.players where discord_id = '1192'), 'player deleted';
end $$;
delete from public.raids where id = '00000000-0000-0000-0000-0000000009a1';

\echo 'All player ping tests passed'
