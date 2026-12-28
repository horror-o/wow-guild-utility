-- Notes on a raid, such as "Tentative", for raid leaders, officers and the GM.
-- They sit in a table of their own because anyone can read the raids table.

create table public.raid_notes (
  raid_id uuid primary key references public.raids (id) on delete cascade,
  note    text not null default '' check (char_length(note) <= 200)
);

alter table public.raid_notes enable row level security;

create policy "Raid leaders and above read and write raid notes"
  on public.raid_notes for all
  to authenticated
  using (public.is_raid_leader_or_above())
  with check (public.is_raid_leader_or_above());

revoke all on public.raid_notes from anon;
grant select, insert, update, delete on public.raid_notes to authenticated;
