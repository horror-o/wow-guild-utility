-- Notes on a raid for everyone to see. The raids table is already public.

alter table public.raids
  add column notes text not null default '' check (char_length(notes) <= 500);

comment on column public.raids.notes is 'Shown to everyone. Notes for leaders only are in raid_notes.';

-- Only officers can change the raids table, so raid leaders write the notes through this.
create function public.set_raid_notes(raid uuid, new_notes text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_raid_leader_or_above() then
    raise exception 'Only raid leaders and officers can change the notes';
  end if;
  update public.raids set notes = coalesce(new_notes, '') where id = raid;
  if not found then
    raise exception 'Raid not found';
  end if;
end;
$$;

grant execute on function public.set_raid_notes(uuid, text) to authenticated;
revoke execute on function public.set_raid_notes(uuid, text) from anon, public;

-- Notes on a player in one raid, such as "Late by 30 minutes", for raid leaders, officers and the GM.
-- Like the leaders' notes on raids, they have their own table because anyone can read the signups.

create table public.raid_signup_notes (
  signup_id uuid primary key references public.raid_signups (id) on delete cascade,
  note      text not null default '' check (char_length(note) <= 200)
);

alter table public.raid_signup_notes enable row level security;

create policy "Raid leaders and above read and write signup notes"
  on public.raid_signup_notes for all
  to authenticated
  using (public.is_raid_leader_or_above())
  with check (public.is_raid_leader_or_above());

revoke all on public.raid_signup_notes from anon;
grant select, insert, update, delete on public.raid_signup_notes to authenticated;
