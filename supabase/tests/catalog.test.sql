begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

select is((select count(*)::int from public.exercises where user_id is null), 111, 'catálogo tem 111 exercícios');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'weight_reps'), 84, '84 weight_reps');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'bodyweight_reps'), 15, '15 bodyweight_reps');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'duration'), 6, '6 duration');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'distance_duration'), 6, '6 distance_duration');
select is(
  (select count(*)::int from (select name from public.exercises where user_id is null group by name having count(*) > 1) d),
  0, 'sem nomes duplicados');

select is(
  (select id from public.exercises where user_id is null and name = 'Supino reto (barra)'),
  extensions.uuid_generate_v5(extensions.uuid_ns_url(), 'treinos:catalog:Supino reto (barra)'),
  'id do catálogo é determinístico (uuid v5 do nome)');

select throws_ok(
  $$ insert into public.exercises (user_id, name, tracking_type, primary_muscle, equipment)
     values (null, 'Supino reto (barra)', 'weight_reps', 'peito', 'barra') $$,
  '23505', null, 'nome global duplicado é rejeitado pelo índice único');

select * from finish();
rollback;
