-- Pings for players about raids: a new raid is booked, a leader changes their
-- place or answer in one, or a raid they signed up for is cancelled. Nobody is
-- pinged about something they did themselves.

create table public.player_pings (
  id            uuid primary key default gen_random_uuid(),
  player_id     uuid not null references public.players (id) on delete cascade,
  kind          text not null check (kind in ('raid', 'signup', 'cancelled')),
  raid_id       uuid references public.raids (id) on delete cascade,
  changed_at    timestamptz not null default now(),
  seen_at       timestamptz,
  was_answer    public.signup_answer,
  was_placement public.signup_placement,
  answer        public.signup_answer,
  placement     public.signup_placement,
  instance      text,
  title         text,
  starts_at     timestamptz,
  check ((raid_id is null) = (kind = 'cancelled'))
);

comment on column public.player_pings.was_answer is
  'For a signup ping: the signup when the player last looked, then how it is now. Empty when they weren''t or aren''t signed up.';
comment on column public.player_pings.instance is
  'For a cancelled raid, which is gone from the raids table: what it was and when.';

create index player_pings_player_idx on public.player_pings (player_id, changed_at desc);

alter table public.player_pings enable row level security;

create policy "Players see their own pings"
  on public.player_pings for select
  to authenticated
  using (player_id = auth.uid());

create policy "Players mark their own pings as seen"
  on public.player_pings for update
  to authenticated
  using (player_id = auth.uid())
  with check (player_id = auth.uid());

revoke all on public.player_pings from anon, authenticated;
grant select, update (seen_at) on public.player_pings to authenticated;

-- A new raid pings everyone who has signed in, apart from whoever booked it.
create function public.ping_new_raid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.starts_at > now() then
    insert into public.player_pings (player_id, kind, raid_id)
    select id, 'raid', new.id
    from public.players
    where has_login and id is distinct from auth.uid();
  end if;
  return null;
end;
$$;

create trigger raids_ping_new
  after insert on public.raids
  for each row execute function public.ping_new_raid();

-- A signup changed by someone else pings the player. Until they look, more
-- changes to the same signup update that ping, and it goes if they end up back
-- where they were. Using a plan for a raid empties the team and fills it again,
-- so people who stay in the team aren't pinged.
create function public.ping_player_signup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who uuid := coalesce(new.player_id, old.player_id);
  raid uuid := coalesce(new.raid_id, old.raid_id);
  unseen public.player_pings;
begin
  if tg_op = 'UPDATE' and new.answer = old.answer and new.placement = old.placement then
    return null;
  end if;
  if not exists (select 1 from public.players where id = who and has_login)
    or not exists (select 1 from public.raids where id = raid and starts_at > now()) then
    return null;
  end if;

  -- They're looking at the raid, so they know where they stand.
  if auth.uid() = who then
    update public.player_pings set seen_at = now()
      where player_id = who and raid_id = raid and seen_at is null;
    return null;
  end if;

  select * into unseen from public.player_pings
    where player_id = who and raid_id = raid and kind = 'signup' and seen_at is null
    limit 1
    for update;
  if not found then
    insert into public.player_pings (player_id, kind, raid_id, was_answer, was_placement, answer, placement)
    values (who, 'signup', raid, old.answer, old.placement, new.answer, new.placement);
  elsif unseen.was_answer is not distinct from new.answer
    and unseen.was_placement is not distinct from new.placement then
    delete from public.player_pings where id = unseen.id;
  else
    update public.player_pings
      set answer = new.answer, placement = new.placement, changed_at = now()
      where id = unseen.id;
  end if;
  return null;
end;
$$;

create trigger raid_signups_ping_player
  after insert or update of answer, placement or delete on public.raid_signups
  for each row execute function public.ping_player_signup();

-- Cancelling a raid pings everyone who hadn't said they can't make it. Other
-- pings about the raid go with it.
create function public.ping_cancelled_raid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.starts_at > now() then
    insert into public.player_pings (player_id, kind, instance, title, starts_at)
    select s.player_id, 'cancelled', old.instance, old.title, old.starts_at
    from public.raid_signups s
    join public.players p on p.id = s.player_id
    where s.raid_id = old.id and s.answer <> 'absent' and p.has_login
      and s.player_id is distinct from auth.uid();
  end if;
  return old;
end;
$$;

create trigger raids_ping_cancelled
  before delete on public.raids
  for each row execute function public.ping_cancelled_raid();

revoke execute on function public.ping_new_raid() from public, anon, authenticated;
revoke execute on function public.ping_player_signup() from public, anon, authenticated;
revoke execute on function public.ping_cancelled_raid() from public, anon, authenticated;
