begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Setup como superusuário
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'a@test.local'),
  ('22222222-2222-4222-8222-222222222222', 'b@test.local');

insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment)
values ('aaaaaaaa-0000-4000-8000-000000000001', null, 'Supino teste', 'weight_reps', 'peito', 'barra');

select is(
  (select count(*)::int from public.profiles where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')),
  2, 'perfil é criado automaticamente para cada usuário');

-- Usuário A
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

select lives_ok(
  $$ insert into public.workouts (id, user_id, name, started_at)
     values ('bbbbbbbb-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Push', now());
     insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position)
     values ('bbbbbbbb-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 0);
     insert into public.workout_sets (id, user_id, workout_exercise_id, position, set_type, weight_kg, reps)
     values ('bbbbbbbb-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000002', 0, 'normal', 80, 8); $$,
  'usuário grava os próprios dados');

select throws_ok(
  $$ insert into public.routines (id, user_id, name) values (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 'Invasão') $$,
  '42501', null, 'não grava com user_id de outro usuário');

select ok((select count(*) from public.exercises where user_id is null) >= 1, 'vê o catálogo global');

update public.exercises set name = 'hack' where user_id is null;
select is((select count(*)::int from public.exercises where name = 'hack'), 0, 'não altera exercício global');

select throws_ok(
  $$ insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment)
     values (gen_random_uuid(), null, 'Global falso', 'weight_reps', 'peito', 'barra') $$,
  '42501', null, 'não cria exercício global');

select throws_ok(
  $$ update public.workout_sets set rpe = 5.5 where id = 'bbbbbbbb-0000-4000-8000-000000000003' $$,
  '23514', null, 'RPE fora da faixa viola constraint');

-- Usuário B
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';

select is((select count(*)::int from public.workout_sets), 0, 'não lê séries de outro usuário');
select is((select count(*)::int from public.profiles), 1, 'só vê o próprio perfil');

select * from finish();
rollback;
