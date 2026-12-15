-- Characters drop off the roster after 6 weeks without a raid (16 for raiders
-- and up) and are deleted 6 months after that. A member saving their week
-- counts as activity.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000081', '{"provider_id":"1081","full_name":"Active Officer"}'),
  ('00000000-0000-0000-0000-000000000082', '{"provider_id":"1082","full_name":"Quiet Raider"}'),
  ('00000000-0000-0000-0000-000000000083', '{"provider_id":"1083","full_name":"Quiet Pug"}');

update public.players set role = 'officer' where discord_id = '1081';
update public.players set role = 'raider' where discord_id = '1082';

insert into public.characters (id, owner_id, name, class, role, is_main, created_at) values
  ('00000000-0000-0000-0000-0000000008c1', '00000000-0000-0000-0000-000000000082', 'Raid New', 'Mage', 'damage', true, now()),
  ('00000000-0000-0000-0000-0000000008c2', '00000000-0000-0000-0000-000000000082', 'Raid Twelve', 'Mage', 'damage', false, now() - interval '12 weeks'),
  ('00000000-0000-0000-0000-0000000008c3', '00000000-0000-0000-0000-000000000082', 'Raid Twenty', 'Mage', 'damage', false, now() - interval '20 weeks'),
  ('00000000-0000-0000-0000-0000000008c4', '00000000-0000-0000-0000-000000000083', 'Pug Five', 'Rogue', 'damage', false, now() - interval '5 weeks'),
  ('00000000-0000-0000-0000-0000000008c5', '00000000-0000-0000-0000-000000000083', 'Pug Seven', 'Rogue', 'damage', false, now() - interval '7 weeks'),
  ('00000000-0000-0000-0000-0000000008c6', '00000000-0000-0000-0000-000000000083', 'Pug Old', 'Rogue', 'damage', true, now() - interval '40 weeks'),
  ('00000000-0000-0000-0000-0000000008c7', '00000000-0000-0000-0000-000000000083', 'Pug Back', 'Rogue', 'damage', false, now() - interval '40 weeks');

-- Pug Back raided 3 weeks ago, so it is still active.
insert into public.raids (id, instance, title, starts_at, size) values
  ('00000000-0000-0000-0000-0000000008a1', 'Barrow Deeps', 'Activity', now() + interval '1 day', 10);
insert into public.raid_signups (raid_id, character_id, player_id)
  values ('00000000-0000-0000-0000-0000000008a1', '00000000-0000-0000-0000-0000000008c7', '00000000-0000-0000-0000-000000000083');
update public.raids set starts_at = now() - interval '3 weeks' where id = '00000000-0000-0000-0000-0000000008a1';
update public.raid_signups set created_at = now() - interval '3 weeks 1 day'
  where raid_id = '00000000-0000-0000-0000-0000000008a1';

-- A member who saves their week stays on the roster. A raider's saved week
-- doesn't count, as raiders keep their place by raiding.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000084', '{"provider_id":"1084","full_name":"Levelling Member"}'),
  ('00000000-0000-0000-0000-000000000085', '{"provider_id":"1085","full_name":"Planning Raider"}');
update public.players set role = 'raider' where discord_id = '1085';
insert into public.characters (id, owner_id, name, class, role, is_main, created_at) values
  ('00000000-0000-0000-0000-0000000008c8', '00000000-0000-0000-0000-000000000084', 'Low Level', 'Hunter', 'damage', true, now() - interval '10 weeks'),
  ('00000000-0000-0000-0000-0000000008c9', '00000000-0000-0000-0000-000000000085', 'Raid Planner', 'Hunter', 'damage', true, now() - interval '20 weeks');
insert into public.availability (player_id, weekday, slot, level, updated_at) values
  ('00000000-0000-0000-0000-000000000084', 4, 40, 'free', now() - interval '1 week'),
  ('00000000-0000-0000-0000-000000000085', 4, 40, 'free', now() - interval '1 week');

create function pg_temp.hidden(id text) returns boolean language sql as $$
  select hidden_from <= now() from public.character_activity() where character_id = id::uuid
$$;

do $$ begin
  assert not pg_temp.hidden('00000000-0000-0000-0000-0000000008c1'), 'a new character shows';
  assert not pg_temp.hidden('00000000-0000-0000-0000-0000000008c2'), 'a raider has 16 weeks';
  assert pg_temp.hidden('00000000-0000-0000-0000-0000000008c3'), 'a raider past 16 weeks is hidden';
  assert not pg_temp.hidden('00000000-0000-0000-0000-0000000008c4'), 'a pug has 6 weeks';
  assert pg_temp.hidden('00000000-0000-0000-0000-0000000008c5'), 'a pug past 6 weeks is hidden';
  assert not pg_temp.hidden('00000000-0000-0000-0000-0000000008c7'), 'a recent raid counts';
  assert not pg_temp.hidden('00000000-0000-0000-0000-0000000008c8'), 'a member saving their week counts';
  assert pg_temp.hidden('00000000-0000-0000-0000-0000000008c9'), 'a raider saving their week does not';
  assert (select delete_from = hidden_from + interval '6 months' from public.character_activity()
    where character_id = '00000000-0000-0000-0000-0000000008c3'), 'deleted 6 months after hiding';
end $$;

-- Only officers tidy the roster.
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000082', false);
do $$ begin
  perform public.prune_inactive_characters();
  raise exception 'a raider tidied the roster';
exception when raise_exception then
  if sqlerrm not like 'Only officers%' then raise; end if;
end $$;

-- Pug Old was hidden 34 weeks ago, so it goes. Its owner gets their oldest character as main.
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000081', false);
do $$ begin
  assert public.prune_inactive_characters() >= 1, 'something was deleted';
end $$;
reset role;
do $$ begin
  assert not exists (select 1 from public.characters where id = '00000000-0000-0000-0000-0000000008c6'), 'old character deleted';
  assert exists (select 1 from public.characters where id = '00000000-0000-0000-0000-0000000008c5'), 'recently hidden kept';
  assert exists (select 1 from public.characters where id = '00000000-0000-0000-0000-0000000008c3'), 'hidden raider kept';
  assert (select is_main from public.characters where id = '00000000-0000-0000-0000-0000000008c7'), 'new main picked';
  assert (select is_main from public.characters where id = '00000000-0000-0000-0000-0000000008c1'), 'other mains untouched';
end $$;

\o
\echo All activity tests passed
