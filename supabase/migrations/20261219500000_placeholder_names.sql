-- A name on a raid placeholder, for a pug or anyone else who won't sign up on
-- the site, so leaders can keep track of who is filling the place.

alter table public.raid_placeholders
  add column name text check (name is null or char_length(name) between 1 and 24);

comment on column public.raid_placeholders.name is
  'Who is filling the place, typed by a leader. Empty shows the class.';
