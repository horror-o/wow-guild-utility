-- Forget the Discord email addresses Supabase saved for players who signed in
-- before the site stopped asking Discord for them.
--
-- Run this only after "Allow users without an email" is on for Discord
-- (Supabase dashboard, Authentication, Sign In / Providers, Discord).
-- Without that setting, a login with no email can't sign in.
--
-- Safe to run more than once. Logins stay the same login (they are matched by
-- Discord id, not email), so nobody loses their player or characters.

-- The login itself.
update auth.users
set email = null,
    raw_user_meta_data = raw_user_meta_data - 'email'
where raw_app_meta_data ->> 'provider' = 'discord'
  and (email is not null or raw_user_meta_data ? 'email');

-- The Discord record Supabase keeps next to each login.
update auth.identities
set identity_data = identity_data - 'email'
where provider = 'discord'
  and identity_data ? 'email';

-- Sign-in history lists the email as the name of whoever signed in.
update auth.audit_log_entries
set payload = (payload::jsonb - 'actor_username')::json
where payload ->> 'actor_username' like '%@%';
