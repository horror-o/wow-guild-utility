-- Behaviour tests for placeholders in live raids and using a plan for a raid.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000061', '{"provider_id":"1061","full_name":"Ph Officer"}'),
  ('00000000-0000-0000-0000-000000000062', '{"provider_id":"1062","full_name":"Ph Leader"}'),
  ('00000000-0000-0000-0000-000000000063', '{"provider_id":"1063","full_name":"Ph Member"}'),
  ('00000000-0000-0000-0000-000000000064', '{"provider_id":"1064","full_name":"Ph Other"}'),
  ('00000000-0000-0000-0000-000000000065', '{"provider_id":"1065","full_name":"Ph Late"}');

update public.players set role = 'officer' where discord_id = '1061';
update public.players set role = 'raid_leader' where discord_id = '1062';

insert into public.characters (id, owner_id, name, class, role) values
  ('00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-000000000063', 'Moss Root', 'Druid', 'tank'),
  ('00000000-0000-0000-0000-0000000004c2', '00000000-0000-0000-0000-000000000064', 'Pale Wick', 'Priest', 'damage'),
  ('00000000-0000-0000-0000-0000000004c3', '00000000-0000-0000-0000-000000000065', 'Late Lark', 'Mage', 'damage'),
  ('00000000-0000-0000-0000-0000000004c4', '00000000-0000-0000-0000-000000000062', 'Lead Fist', 'Warrior', 'tank');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000061', false);
insert into public.raids (id, instance, title, starts_at, size) values
  ('00000000-0000-0000-0000-0000000004a1', 'Barrow Deeps', 'Ph Raid', '2027-01-07 09:30+00', 5);

-- Members can't add placeholders. Leaders can.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000063', false);
do $$ begin
  begin
    insert into public.raid_placeholders (raid_id, class, role) values ('00000000-0000-0000-0000-0000000004a1', 'Rogue', 'damage');
    raise exception 'FAIL: member added a placeholder';
  exception when insufficient_privilege then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000062', false);
insert into public.raid_placeholders (id, raid_id, class, role) values
  ('00000000-0000-0000-0000-0000000004d1', '00000000-0000-0000-0000-0000000004a1', 'Priest', 'healer'),
  ('00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004a1', 'Rogue', 'damage'),
  ('00000000-0000-0000-0000-0000000004d3', '00000000-0000-0000-0000-0000000004a1', 'Rogue', 'damage'),
  ('00000000-0000-0000-0000-0000000004d4', '00000000-0000-0000-0000-0000000004a1', 'Mage', 'damage');

-- Members sign up as usual.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000064', false);
insert into public.raid_signups (id, raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000004e2', '00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-0000000004c2', '00000000-0000-0000-0000-000000000064');
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000063', false);
insert into public.raid_signups (id, raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000004e1', '00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-0000000004c1', '00000000-0000-0000-0000-000000000063');

-- Placeholders count towards the size.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000062', false);
select public.place_signup('00000000-0000-0000-0000-0000000004e1', 'team');
do $$ begin
  begin
    perform public.place_signup('00000000-0000-0000-0000-0000000004e2', 'team');
    raise exception 'FAIL: team went over with placeholders';
  exception when check_violation then null;
  end;
  begin
    insert into public.raid_placeholders (raid_id, class, role) values ('00000000-0000-0000-0000-0000000004a1', 'Hunter', 'damage');
    raise exception 'FAIL: placeholder over the size';
  exception when check_violation then null;
  end;
end $$;

-- A placeholder is swapped for someone who signed up, playing its role.
select public.fill_placeholder('00000000-0000-0000-0000-0000000004d1', '00000000-0000-0000-0000-0000000004e2');
do $$ begin
  assert (select placement = 'team' and role = 'healer' from public.raid_signups
          where id = '00000000-0000-0000-0000-0000000004e2'), 'priest swapped in as healer';
  assert not exists (select 1 from public.raid_placeholders where id = '00000000-0000-0000-0000-0000000004d1'),
    'placeholder gone';
end $$;

-- Members can't swap.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000063', false);
do $$ begin
  begin
    perform public.fill_placeholder('00000000-0000-0000-0000-0000000004d2', '00000000-0000-0000-0000-0000000004e1');
    raise exception 'FAIL: member swapped a placeholder';
  exception when raise_exception then null;
  end;
end $$;

-- Using a plan for a raid. Only officers, and only a plan of the same size.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000061', false);
insert into public.raid_plans (id, name, size, tanks, healers, leader_character_id) values
  ('00000000-0000-0000-0000-0000000004b1', 'Ph Plan', 5, 1, 1, '00000000-0000-0000-0000-0000000004c4'),
  ('00000000-0000-0000-0000-0000000004b2', 'Ph Big', 10, null, null, null);
insert into public.raid_plan_slots (plan_id, character_id, class, role) values
  ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004c2', null, 'healer'),
  ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004c3', null, null),
  ('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004c4', null, null),
  ('00000000-0000-0000-0000-0000000004b1', null, 'Shaman', 'damage');
update public.raid_plan_slots set name = 'Zapp' where class = 'Shaman'
  and plan_id = '00000000-0000-0000-0000-0000000004b1';

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000062', false);
do $$ begin
  begin
    perform public.apply_plan_to_raid('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1');
    raise exception 'FAIL: raid leader used a plan';
  exception when raise_exception then null;
  end;
end $$;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000061', false);
do $$ begin
  begin
    perform public.apply_plan_to_raid('00000000-0000-0000-0000-0000000004b2', '00000000-0000-0000-0000-0000000004a1');
    raise exception 'FAIL: plan of another size used';
  exception when check_violation then null;
  end;
end $$;

select public.apply_plan_to_raid('00000000-0000-0000-0000-0000000004b1', '00000000-0000-0000-0000-0000000004a1');
do $$ begin
  -- Pale Wick signed up, so joins the team as the plan's healer.
  assert (select placement = 'team' and role = 'healer' from public.raid_signups
          where id = '00000000-0000-0000-0000-0000000004e2'), 'signed up player in team';
  -- Moss Root isn't in the plan, so goes back to the reserves.
  assert (select placement from public.raid_signups where id = '00000000-0000-0000-0000-0000000004e1') = 'reserve',
    'others to reserves';
  -- The old placeholders are gone, and the plan's are there.
  assert (select count(*) from public.raid_placeholders where raid_id = '00000000-0000-0000-0000-0000000004a1') = 3,
    'three placeholders';
  assert exists (select 1 from public.raid_placeholders where character_id = '00000000-0000-0000-0000-0000000004c3'
                 and class = 'Mage' and role = 'damage'), 'late lark pencilled in';
  assert exists (select 1 from public.raid_placeholders where character_id is null and class = 'Shaman'
                 and name = 'Zapp'), 'shaman placeholder, with its name';
  assert (select tanks = 1 and healers = 1 and leader_character_id = '00000000-0000-0000-0000-0000000004c4'
          from public.raids where id = '00000000-0000-0000-0000-0000000004a1'), 'mix and leader copied';
end $$;

-- Someone pencilled in who signs up takes their place.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000065', false);
insert into public.raid_signups (id, raid_id, character_id, player_id) values
  ('00000000-0000-0000-0000-0000000004e3', '00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-0000000004c3', '00000000-0000-0000-0000-000000000065');
do $$ begin
  assert (select placement from public.raid_signups where id = '00000000-0000-0000-0000-0000000004e3') = 'team',
    'pencilled player joined the team';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.raid_placeholders where character_id = '00000000-0000-0000-0000-0000000004c3'),
    'their placeholder is gone';
end $$;

-- Someone pencilled in who can't make it leaves the place open for the class.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000062', false);
insert into public.raid_signups (raid_id, character_id, player_id, answer) values
  ('00000000-0000-0000-0000-0000000004a1', '00000000-0000-0000-0000-0000000004c4', '00000000-0000-0000-0000-000000000062', 'absent');
reset role;
do $$ begin
  assert exists (select 1 from public.raid_placeholders where class = 'Warrior' and character_id is null
                 and raid_id = '00000000-0000-0000-0000-0000000004a1'), 'place kept for a warrior';
  assert (select placement from public.raid_signups where character_id = '00000000-0000-0000-0000-0000000004c4'
          and raid_id = '00000000-0000-0000-0000-0000000004a1') = 'reserve',
    'absent player stays out';
end $$;

-- Leaders can name a placeholder for a pug. Members can't, and names stay short.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000062', false);
update public.raid_placeholders set name = 'Grimbo'
  where raid_id = '00000000-0000-0000-0000-0000000004a1' and class = 'Shaman';
do $$ begin
  assert (select name from public.raid_placeholders where raid_id = '00000000-0000-0000-0000-0000000004a1'
          and class = 'Shaman') = 'Grimbo', 'leader named a placeholder';
  begin
    update public.raid_placeholders set name = repeat('x', 25) where class = 'Shaman';
    raise exception 'FAIL: name over 24 letters';
  exception when check_violation then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000063', false);
update public.raid_placeholders set name = 'Sneaky' where class = 'Shaman';
reset role;
do $$ begin
  assert (select name from public.raid_placeholders where class = 'Shaman'
          and raid_id = '00000000-0000-0000-0000-0000000004a1') = 'Grimbo', 'member could not rename';
end $$;

-- The public sees placeholders.
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from public.raid_placeholders) > 0, 'anon sees placeholders';
end $$;
reset role;

-- Shamans don't tank, as characters or placeholders.
do $$ begin
  begin
    insert into public.characters (owner_id, name, class, spec, role)
    values ('00000000-0000-0000-0000-000000000065', 'Storm Hide', 'Shaman', 'Enhancement', 'tank');
    raise exception 'FAIL: shaman tank character';
  exception when check_violation then null;
  end;
  begin
    insert into public.characters (owner_id, name, class, spec, role, roles)
    values ('00000000-0000-0000-0000-000000000065', 'Storm Hide', 'Shaman', 'Enhancement', 'damage', '{tank,damage}');
    raise exception 'FAIL: shaman who also tanks';
  exception when check_violation then null;
  end;
  begin
    insert into public.raid_placeholders (raid_id, class, role)
    values ('00000000-0000-0000-0000-0000000004a1', 'Shaman', 'tank');
    raise exception 'FAIL: shaman tank placeholder';
  exception when check_violation then null;
  end;
end $$;

\echo 'All placeholder tests passed'
