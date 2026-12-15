-- Minimal stand-in for the parts of Supabase that the migrations use, so the
-- schema can be tested on a plain local Postgres (scripts/test-db.sh).
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_app_meta_data jsonb,
  raw_user_meta_data jsonb
);
create table auth.audit_log_entries (
  id uuid primary key default gen_random_uuid(),
  payload json
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;

-- Supabase saves the Discord login record just after the login itself. The
-- trigger name sorts after the site's own trigger on auth.users, so it runs
-- second, as in Supabase.
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null,
  provider_id text not null,
  identity_data jsonb not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create function auth.stub_discord_identity() returns trigger language plpgsql as $$
begin
  insert into auth.identities (user_id, provider, provider_id, identity_data)
  values (new.id, 'discord', coalesce(new.raw_user_meta_data ->> 'provider_id', new.id::text),
    coalesce(new.raw_user_meta_data, '{}'::jsonb));
  return new;
end;
$$;
create trigger zz_stub_discord_identity after insert on auth.users
  for each row execute function auth.stub_discord_identity();
