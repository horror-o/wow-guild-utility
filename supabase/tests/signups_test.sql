-- A member signing up can't pick the role they play; a leader can.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000071', '{"provider_id":"1071","full_name":"Signup Officer"}'),
  ('00000000-0000-0000-0000-000000000072', '{"provider_id":"1072","full_name":"Signup Member"}'),
  ('00000000-0000-0000-0000-000000000073', '{"provider_id":"1073","full_name":"Signup Other"}');

update public.players set role = 'officer' where discord_id = '1071';

insert into public.characters (id, owner_id, name, class, role) values
  ('00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-000000000072', 'Role Picker', 'Druid', 'damage'),
  ('00000000-0000-0000-0000-0000000007c2', '00000000-0000-0000-0000-000000000073', 'Role Given', 'Druid', 'damage');

insert into public.raids (id, instance, title, starts_at, size) values
  ('00000000-0000-0000-0000-0000000007a1', 'Barrow Deeps', 'Role test', '2027-01-07 09:30+00', 10);

set role authenticated;

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000072', false);
insert into public.raid_signups (raid_id, character_id, player_id, role)
  values ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-0000000007c1', '00000000-0000-0000-0000-000000000072', 'healer');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000071', false);
insert into public.raid_signups (raid_id, character_id, player_id, role)
  values ('00000000-0000-0000-0000-0000000007a1', '00000000-0000-0000-0000-0000000007c2', '00000000-0000-0000-0000-000000000073', 'tank');

reset role;
do $$ begin
  assert (select role is null from public.raid_signups where character_id = '00000000-0000-0000-0000-0000000007c1'),
    'member picked their own role';
  assert (select role = 'tank' from public.raid_signups where character_id = '00000000-0000-0000-0000-0000000007c2'),
    'officer could not set a role';
end $$;

\echo 'All signup tests passed'
