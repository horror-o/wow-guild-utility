-- Behaviour tests for availability pings.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000041', '{"provider_id":"1041","full_name":"Ping Officer"}'),
  ('00000000-0000-0000-0000-000000000042', '{"provider_id":"1042","full_name":"Ping Leader"}'),
  ('00000000-0000-0000-0000-000000000043', '{"provider_id":"1043","full_name":"Ping Member"}');

update public.players set role = 'officer' where discord_id = '1041';
update public.players set role = 'raid_leader' where discord_id = '1042';
-- Only raiders' availability changes ping.
update public.players set role = 'raider' where discord_id = '1043';

create function pg_temp.pings() returns bigint language sql as $$
  select count(*) from public.availability_pings where player_id = '00000000-0000-0000-0000-000000000043'
$$;

-- Moves the member's window back, as if hours had passed.
create function pg_temp.wait(h int) returns void language sql as $$
  update public.availability_windows set started_at = started_at - make_interval(hours => h)
  where player_id = '00000000-0000-0000-0000-000000000043'
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000043', false);

-- Saving an empty week before ever filling one in starts nothing.
select public.set_availability('[]'::jsonb);
reset role;
do $$ begin
  assert not exists (select 1 from public.availability_windows
    where player_id = '00000000-0000-0000-0000-000000000043'), 'empty save starts no window';
end $$;
set role authenticated;

-- The first save never pings, and changes in the next 48 hours stay quiet.
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb);
select public.set_availability('[{"weekday": 4, "slot": 40}, {"weekday": 4, "slot": 41}]'::jsonb);
reset role;
select pg_temp.wait(47);
set role authenticated;
select public.set_availability('[{"weekday": 4, "slot": 41}]'::jsonb);
reset role;
do $$ begin
  assert pg_temp.pings() = 0, 'no pings inside the first 48 hours';
end $$;

-- 48 hours after the first save, a change pings and starts a new window.
select pg_temp.wait(1);
set role authenticated;
select public.set_availability('[{"weekday": 5, "slot": 41}]'::jsonb);
select public.set_availability('[{"weekday": 5, "slot": 42}]'::jsonb);
reset role;
do $$ begin
  assert pg_temp.pings() = 1, 'one ping after 48 hours, then quiet again';
end $$;

-- Saving the same week again is not a change.
select pg_temp.wait(50);
set role authenticated;
select public.set_availability('[{"weekday": 5, "slot": 42}]'::jsonb);
reset role;
do $$ begin
  assert pg_temp.pings() = 1, 'no ping for an unchanged week';
end $$;

-- Clearing the whole week is a change.
set role authenticated;
select public.set_availability('[]'::jsonb);
reset role;
do $$ begin
  assert pg_temp.pings() = 2, 'clearing the week pings';
end $$;

-- Splitting the week into two matching weeks is not a change.
select pg_temp.wait(50);
set role authenticated;
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb);
reset role;
select pg_temp.wait(50);
set role authenticated;
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb, 'Australia/Adelaide',
  '[{"weekday": 4, "slot": 40}]'::jsonb);
reset role;
do $$ begin
  assert pg_temp.pings() = 3, 'two matching weeks are the same as one';
end $$;

-- Changing only Week B is a change.
set role authenticated;
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb, 'Australia/Adelaide',
  '[{"weekday": 5, "slot": 40}]'::jsonb);
reset role;
do $$ begin
  assert pg_temp.pings() = 4, 'a Week B change pings';
end $$;

-- And going back to one week drops Week B, which is a change too.
select pg_temp.wait(50);
set role authenticated;
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb);
reset role;
do $$ begin
  assert pg_temp.pings() = 5, 'dropping a different Week B pings';
end $$;

-- Only the GM and officers see pings, and nobody writes them by hand.
set role authenticated;
do $$ begin
  assert (select count(*) from public.availability_pings) = 0, 'members see no pings';
  begin
    insert into public.availability_pings (player_id) values ('00000000-0000-0000-0000-000000000043');
    raise exception 'FAIL: member wrote a ping';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.availability_windows;
    raise exception 'FAIL: member read the windows';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000042', false);
do $$ begin
  assert (select count(*) from public.availability_pings) = 0, 'raid leaders see no pings';
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000041', false);
do $$ begin
  assert (select count(*) from public.availability_pings) = 5, 'officers see every ping';
  begin
    delete from public.availability_pings;
    raise exception 'FAIL: officer deleted pings';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Saving still only touches the caller's own week.
select public.set_availability('[{"weekday": 1, "slot": 40}]'::jsonb);
do $$ begin
  assert (select count(*) from public.availability
    where player_id = '00000000-0000-0000-0000-000000000043') = 1, 'member week untouched by officer save';
  assert (select count(*) from public.availability
    where player_id = '00000000-0000-0000-0000-000000000041') = 1, 'officer saved their own week';
end $$;

reset role;

\echo 'All ping tests passed'
