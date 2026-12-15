-- Characters that stop raiding drop off the roster. A character is active
-- until 6 weeks after its last raid signup (16 weeks for raiders and up),
-- counted from the later of the raid, the signup and when the character was
-- added. Hidden characters come back as soon as they sign up again, and are
-- deleted 6 months after they were hidden.

create function public.character_activity()
returns table (character_id uuid, last_active timestamptz, hidden_from timestamptz, delete_from timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    a.last_active,
    a.last_active + w.allowed,
    a.last_active + w.allowed + interval '6 months'
  from public.characters c
  join public.players p on p.id = c.owner_id
  cross join lateral (
    select greatest(c.created_at, max(r.starts_at), max(s.created_at)) as last_active
    from public.raid_signups s
    join public.raids r on r.id = s.raid_id
    where s.character_id = c.id
  ) a
  cross join lateral (
    select case when p.role = 'member' then interval '6 weeks' else interval '16 weeks' end as allowed
  ) w
$$;

comment on function public.character_activity() is
  'When each character last raided, when it drops off the roster and when it is deleted.';

-- Deletes characters hidden for 6 months. Run when an officer opens the
-- roster, which is often enough for a 6 month window and needs no scheduler.
-- An owner who loses their main gets their oldest remaining character as main.
create function public.prune_inactive_characters()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  owners uuid[];
  gone integer;
begin
  if not public.is_officer() then
    raise exception 'Only officers can tidy the roster';
  end if;

  with old as (
    delete from public.characters c
    using public.character_activity() a
    where a.character_id = c.id and a.delete_from <= now()
    returning c.owner_id
  )
  select array_agg(distinct owner_id), count(*) into owners, gone from old;

  update public.characters
  set is_main = true
  where id in (
    select distinct on (x.owner_id) x.id
    from public.characters x
    where x.owner_id = any (coalesce(owners, '{}'))
      and not exists (select 1 from public.characters m where m.owner_id = x.owner_id and m.is_main)
    order by x.owner_id, x.created_at
  );

  return gone;
end;
$$;

revoke execute on function public.character_activity() from public, anon;
revoke execute on function public.prune_inactive_characters() from public, anon;
grant execute on function public.character_activity() to authenticated;
grant execute on function public.prune_inactive_characters() to authenticated;
