begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is((select count(*)::int from public.exercises where user_id is null), 111, 'catálogo tem 111 exercícios');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'weight_reps'), 84, '84 weight_reps');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'bodyweight_reps'), 15, '15 bodyweight_reps');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'duration'), 6, '6 duration');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'distance_duration'), 6, '6 distance_duration');
select is(
  (select count(*)::int from (select name from public.exercises where user_id is null group by name having count(*) > 1) d),
  0, 'sem nomes duplicados');

select * from finish();
rollback;
