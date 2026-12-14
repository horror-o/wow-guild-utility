-- Behaviour tests for availability.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000021', '{"provider_id":"1021","full_name":"Avail Officer"}'),
  ('00000000-0000-0000-0000-000000000022', '{"provider_id":"1022","full_name":"Avail Leader"}'),
  ('00000000-0000-0000-0000-000000000023', '{"provider_id":"1023","full_name":"Avail Member"}'),
  ('00000000-0000-0000-0000-000000000024', '{"provider_id":"1024","full_name":"Avail Other"}');

update public.players set role = 'officer' where discord_id = '1021';
update public.players set role = 'raid_leader' where discord_id = '1022';
-- Only raiders fill in availability.
update public.players set role = 'raider' where discord_id in ('1023', '1024');

set role authenticated;

-- A member saves their week. Repeated slots are kept once.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000023', false);
select public.set_availability('[
  {"weekday": 4, "slot": 40, "level": "free"},
  {"weekday": 4, "slot": 41, "level": "maybe"},
  {"weekday": 4, "slot": 41, "level": "free"},
  {"weekday": 5, "slot": 49}
]'::jsonb);
do $$ begin
  assert (select count(*) from public.availability) = 3, 'member sees their 3 slots';
  assert (select level from public.availability where weekday = 5 and slot = 49) = 'free', 'level defaults to free';
end $$;

do $$ begin
  assert (select bool_and(time_zone = 'Australia/Adelaide') from public.availability), 'zone defaults to Adelaide';
end $$;

-- Saving again replaces the whole week, and keeps the zone it was entered in.
select public.set_availability('[{"weekday": 0, "slot": 30, "level": "maybe"}]'::jsonb, 'America/Los_Angeles');
do $$ begin
  assert (select count(*) from public.availability) = 1, 'old slots are gone';
  assert (select time_zone from public.availability) = 'America/Los_Angeles', 'zone is kept';
end $$;

-- Made up zones are refused, and the week is left as it was.
do $$ begin
  begin
    perform public.set_availability('[{"weekday": 1, "slot": 40}]'::jsonb, 'Azeroth/Orgrimmar');
    raise exception 'FAIL: unknown zone saved';
  exception when check_violation then null;
  end;
  assert (select count(*) from public.availability) = 1, 'week untouched after a bad zone';
end $$;

-- Slots outside the week are refused.
do $$ begin
  begin
    perform public.set_availability('[{"weekday": 7, "slot": 40}]'::jsonb);
    raise exception 'FAIL: weekday 7 saved';
  exception when check_violation then null;
  end;
  begin
    perform public.set_availability('[{"weekday": 1, "slot": 52}]'::jsonb);
    raise exception 'FAIL: slot 52 saved';
  exception when check_violation then null;
  end;
end $$;

-- Nobody writes someone else's slots.
do $$ begin
  begin
    insert into public.availability (player_id, weekday, slot)
      values ('00000000-0000-0000-0000-000000000024', 1, 40);
    raise exception 'FAIL: member wrote another player''s slot';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Another member can't see it, and can't clear it.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000024', false);
select public.set_availability('[{"weekday": 2, "slot": 40}]'::jsonb);
do $$ begin
  assert (select count(*) from public.availability) = 1, 'members only see their own slots';
end $$;
delete from public.availability where player_id = '00000000-0000-0000-0000-000000000023';

-- Raid leaders and officers see everyone.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000022', false);
do $$ begin
  assert (select count(*) from public.availability) = 2, 'raid leader sees every slot';
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000021', false);
do $$ begin
  assert (select count(*) from public.availability
    where player_id = '00000000-0000-0000-0000-000000000023') = 1, 'member slot survived the other member''s delete';
end $$;

-- Officers can't change anyone else's week either.
delete from public.availability where player_id = '00000000-0000-0000-0000-000000000023';
do $$ begin
  assert (select count(*) from public.availability) = 2, 'officer delete only touches their own rows';
end $$;

-- Two weeks: the first list is Week A, week_b is Week B.
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb, 'Australia/Adelaide',
  '[{"weekday": 4, "slot": 40}, {"weekday": 5, "slot": 41, "level": "maybe"}]'::jsonb);
do $$ begin
  assert (select count(*) from public.availability
    where player_id = '00000000-0000-0000-0000-000000000021' and cycle_week = 1) = 1, 'one slot in Week A';
  assert (select count(*) from public.availability
    where player_id = '00000000-0000-0000-0000-000000000021' and cycle_week = 2) = 2, 'two slots in Week B';
  assert not exists (select 1 from public.availability
    where player_id = '00000000-0000-0000-0000-000000000021' and cycle_week = 0), 'no every week slots left';
end $$;

-- Back to one week.
select public.set_availability('[{"weekday": 4, "slot": 40}]'::jsonb, 'Australia/Adelaide');
do $$ begin
  assert (select array_agg(distinct cycle_week) from public.availability
    where player_id = '00000000-0000-0000-0000-000000000021') = array[0::smallint], 'one week again';
end $$;

-- Signed out visitors see nothing and can't save.
reset role;
set role anon;
do $$ begin
  begin
    perform count(*) from public.availability;
    raise exception 'FAIL: anon read availability';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_availability('[]'::jsonb, 'Australia/Adelaide');
    raise exception 'FAIL: anon saved availability';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

\echo 'All availability tests passed'
