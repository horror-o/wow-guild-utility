-- The GM and officers have the same rights, including handing out any role.
create or replace function public.set_player_role(target uuid, new_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Only officers can change roles';
  end if;
  update public.players set role = new_role where id = target;
  if not found then
    raise exception 'Player not found';
  end if;
end;
$$;
