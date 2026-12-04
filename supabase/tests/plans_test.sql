-- Behaviour tests for raid plans.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000031', '{"provider_id":"1031","full_name":"Plan Officer"}'),
  ('00000000-0000-0000-0000-000000000032', '{"provider_id":"1032","full_name":"Plan Leader"}'),
  ('00000000-0000-0000-0000-000000000033', '{"provider_id":"1033","full_name":"Plan Member"}');

update public.players set role = 'officer' where discord_id = '1031';
update public.players set role = 'raid_leader' where discord_id = '1032';

insert into public.characters (id, owner_id, name, class, role) values
  ('00000000-0000-0000-0000-0000000003c1', '00000000-0000-0000-0000-000000000033', 'Thorn Ash', 'Druid', 'tank'),
  ('00000000-0000-0000-0000-0000000003c2', '00000000-0000-0000-0000-000000000032', 'Grim Ward', 'Warrior', 'tank'),
  ('00000000-0000-0000-0000-0000000003c3', '00000000-0000-0000-0000-000000000032', 'Quick Fox', 'Rogue', 'damage');

set role authenticated;

-- Members and raid leaders can't see or make plans.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000032', false);
do $$ begin
  begin
    insert into public.raid_plans (name) values ('Sneaky');
    raise exception 'FAIL: raid leader made a plan';
  exception when insufficient_privilege then null;
  end;
end $$;

-- Officers make plans with characters and placeholders.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000031', false);
insert into public.raid_plans (id, name, size) values
  ('00000000-0000-0000-0000-0000000003a1', 'Team B', 5);
insert into public.raid_plan_slots (plan_id, character_id) values
  ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-0000000003c1'),
  ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-0000000003c2');
insert into public.raid_plan_slots (plan_id, class, role) values
  ('00000000-0000-0000-0000-0000000003a1', 'Priest', 'healer'),
  ('00000000-0000-0000-0000-0000000003a1', 'Mage', 'damage');
do $$ begin
  assert (select created_by from public.raid_plans where id = '00000000-0000-0000-0000-0000000003a1')
    = '00000000-0000-0000-0000-000000000031', 'maker recorded';
  assert (select count(*) from public.raid_plan_slots) = 4, 'four places';
end $$;

-- A placeholder needs a class and a role, and a place can't be both.
do $$ begin
  begin
    insert into public.raid_plan_slots (plan_id, class) values ('00000000-0000-0000-0000-0000000003a1', 'Rogue');
    raise exception 'FAIL: placeholder without a role';
  exception when check_violation then null;
  end;
  begin
    insert into public.raid_plan_slots (plan_id, character_id, class)
      values ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-0000000003c1', 'Rogue');
    raise exception 'FAIL: place with a character and a class';
  exception when check_violation then null;
  end;
end $$;

-- The same character can't be in a plan twice.
do $$ begin
  begin
    insert into public.raid_plan_slots (plan_id, character_id)
      values ('00000000-0000-0000-0000-0000000003a1', '00000000-0000-0000-0000-0000000003c1');
    raise exception 'FAIL: character in a plan twice';
  exception when unique_violation then null;
  end;
end $$;

-- A plan never goes over its size, and can't shrink below its people.
insert into public.raid_plan_slots (plan_id, class, role) values ('00000000-0000-0000-0000-0000000003a1', 'Rogue', 'damage');
do $$ begin
  begin
    insert into public.raid_plan_slots (plan_id, class, role) values ('00000000-0000-0000-0000-0000000003a1', 'Rogue', 'damage');
    raise exception 'FAIL: plan went over its size';
  exception when check_violation then null;
  end;
  begin
    update public.raid_plans set size = 4 where id = '00000000-0000-0000-0000-0000000003a1';
    raise exception 'FAIL: plan shrank below its people';
  exception when check_violation then null;
  end;
end $$;
update public.raid_plans set size = 10 where id = '00000000-0000-0000-0000-0000000003a1';

-- A placeholder can be swapped for a character in place.
update public.raid_plan_slots set class = null, role = null, character_id = '00000000-0000-0000-0000-0000000003c3'
  where plan_id = '00000000-0000-0000-0000-0000000003a1' and class = 'Rogue';
do $$ begin
  assert (select count(*) from public.raid_plan_slots where character_id = '00000000-0000-0000-0000-0000000003c3') = 1,
    'placeholder swapped';
end $$;

update public.raid_plan_slots set role = 'damage'
  where character_id = '00000000-0000-0000-0000-0000000003c1';
do $$ begin
  assert (select role from public.raid_plan_slots where character_id = '00000000-0000-0000-0000-0000000003c1')
    = 'damage', 'role switched';
end $$;

-- The mix of roles has to fit the size.
do $$ begin
  begin
    update public.raid_plans set tanks = 6, healers = 6 where id = '00000000-0000-0000-0000-0000000003a1';
    raise exception 'FAIL: roles over the size';
  exception when check_violation then null;
  end;
end $$;

-- Deleting a character takes them out of plans and clears the leader.
update public.raid_plans set leader_character_id = '00000000-0000-0000-0000-0000000003c1'
  where id = '00000000-0000-0000-0000-0000000003a1';
reset role;
delete from public.characters where id = '00000000-0000-0000-0000-0000000003c1';
do $$ begin
  assert (select leader_character_id is null from public.raid_plans where id = '00000000-0000-0000-0000-0000000003a1'),
    'leader cleared';
  assert (select count(*) from public.raid_plan_slots where plan_id = '00000000-0000-0000-0000-0000000003a1') = 4,
    'character left the plan';
end $$;

-- Members and the public see nothing.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000033', false);
do $$ begin
  assert (select count(*) from public.raid_plans) = 0, 'member sees no plans';
  assert (select count(*) from public.raid_plan_slots) = 0, 'member sees no places';
end $$;
reset role;
set role anon;
do $$ begin
  begin
    perform 1 from public.raid_plans;
    raise exception 'FAIL: anon read plans';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Deleting a plan takes its places with it.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000031', false);
delete from public.raid_plans where id = '00000000-0000-0000-0000-0000000003a1';
do $$ begin
  assert (select count(*) from public.raid_plan_slots) = 0, 'places deleted with the plan';
end $$;
reset role;

\echo 'All plan tests passed'
