-- A player's name and picture follow their Discord account. Supabase saves
-- the latest Discord details each time someone signs in, so a rename shows
-- on the site after their next sign-in with Discord.

create function public.discord_display_name(meta jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(coalesce(
    nullif(meta -> 'custom_claims' ->> 'global_name', ''),
    nullif(meta ->> 'full_name', ''),
    nullif(meta ->> 'name', ''),
    'New player'
  ), 64)
$$;

create function public.handle_updated_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  -- A failed update must never stop someone signing in.
  begin
    update public.players
    set display_name = public.discord_display_name(meta),
        avatar_url = meta ->> 'avatar_url'
    where id = new.id
      and (display_name is distinct from public.discord_display_name(meta)
        or avatar_url is distinct from meta ->> 'avatar_url');
  exception when others then
    raise warning 'Could not update the player for %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of raw_user_meta_data on auth.users
  for each row execute function public.handle_updated_user();
