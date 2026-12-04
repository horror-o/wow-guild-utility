-- WoW Forever names have two parts, a first name and a surname, each 2 to 12
-- letters. Characters saved before this keep their old name until edited.
alter table public.characters drop constraint characters_name_check;
alter table public.characters add constraint characters_name_check
  check (name ~ '^[[:alpha:]]{2,12} [[:alpha:]]{2,12}$') not valid;

-- Horde can play Paladins in WoW Forever.
update public.wow_classes set sort_order = sort_order + 1
  where sort_order >= 4 and not exists (select 1 from public.wow_classes where name = 'Paladin');
insert into public.wow_classes (name, sort_order) values ('Paladin', 4)
  on conflict (name) do nothing;
