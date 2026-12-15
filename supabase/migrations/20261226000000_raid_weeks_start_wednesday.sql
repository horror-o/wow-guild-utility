-- Raid weeks now run Wednesday to Tuesday. The weekly reset on US realms is
-- Tuesday 15:00 UTC, which is early Wednesday morning in Adelaide. Week A is
-- now the raid week starting Wednesday 9 December 2026, and every second week
-- after it.
--
-- Thursday to Tuesday stay in the same Week A or Week B. Wednesdays move from
-- the end of one week to the start of the next, so they swap. This keeps every
-- alternating player's Wednesday marks on the dates they picked. Late night
-- slots after a Wednesday evening are saved on Thursday before 2 am, so they
-- swap with it. Late night slots after a Tuesday evening stay with Tuesday.
-- Players with one usual week (cycle_week 0) are not touched.

begin;

create temp table wednesday_swap on commit drop as
select player_id, 3 - cycle_week as cycle_week, weekday, slot, level, time_zone, updated_at
from public.availability
where cycle_week in (1, 2)
  and ((weekday = 3 and slot >= 4) or (weekday = 4 and slot < 4));

delete from public.availability
where cycle_week in (1, 2)
  and ((weekday = 3 and slot >= 4) or (weekday = 4 and slot < 4));

-- The rows go straight back in as they were, so skip the raiders only check.
alter table public.availability disable trigger availability_raiders_only;

insert into public.availability (player_id, cycle_week, weekday, slot, level, time_zone, updated_at)
select player_id, cycle_week, weekday, slot, level, time_zone, updated_at from wednesday_swap;

alter table public.availability enable trigger availability_raiders_only;

comment on column public.availability.cycle_week is
  '0 is every week. 1 is Week A, the raid week from Wednesday 9 December 2026 and every second week after. 2 is Week B.';

commit;
