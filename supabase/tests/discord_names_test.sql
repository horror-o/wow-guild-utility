-- Behaviour tests for names following Discord.
-- Each block raises an exception if the rule it checks is broken.
\set ON_ERROR_STOP on
\o /dev/null

insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000091', '{"provider_id":"1091","full_name":"oldname","name":"oldname#0","custom_claims":{"global_name":"Old Name"}}');

update auth.users
set raw_user_meta_data = '{"provider_id":"1091","full_name":"newname","name":"newname#0","custom_claims":{"global_name":"New Name"},"avatar_url":"https://cdn.example/a.png"}'
where id = '00000000-0000-0000-0000-000000000091';

do $$ begin
  assert (select display_name from public.players where id = '00000000-0000-0000-0000-000000000091') = 'New Name',
    'name follows Discord';
  assert (select avatar_url from public.players where id = '00000000-0000-0000-0000-000000000091') = 'https://cdn.example/a.png',
    'picture follows Discord';
  assert (select discord_id from public.players where id = '00000000-0000-0000-0000-000000000091') = '1091',
    'same player';
end $$;

-- No global name falls back to the username.
update auth.users
set raw_user_meta_data = '{"provider_id":"1091","full_name":"newname","name":"newname#0"}'
where id = '00000000-0000-0000-0000-000000000091';
do $$ begin
  assert (select display_name from public.players where id = '00000000-0000-0000-0000-000000000091') = 'newname',
    'falls back to the username';
end $$;

\o
\echo 'All Discord name tests passed'
