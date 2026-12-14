-- The players list is public, but nothing on the site shows Discord ids,
-- avatars or the old time zone setting. Only the columns pages use stay
-- readable, so the list can't be used to look up guildies on Discord.
revoke select on public.players from anon, authenticated;
grant select (id, display_name, role, has_login, created_at) on public.players to anon, authenticated;

-- Times now follow each device, so the saved time zone isn't used, and
-- nobody needs to write it.
revoke update on public.players from anon, authenticated;
drop policy "Players update themselves" on public.players;
