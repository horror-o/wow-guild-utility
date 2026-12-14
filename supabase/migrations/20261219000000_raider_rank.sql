-- A raider rank between member and raid leader, for the guild's regular
-- raiders. Pugs stay members.
--
-- This file only adds the rank. Postgres can't use a new rank in the same
-- transaction that adds it, so the rules that use it are in the next file.

alter type public.app_role add value if not exists 'raider' after 'member';
