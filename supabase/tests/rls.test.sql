begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- Setup como superusuário ------------------------------------------------------
-- A = 1111..., B = 2222...
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'a@test.local'),
  ('22222222-2222-4222-8222-222222222222', 'b@test.local');

-- Exercício global de teste e exercício privado de A
insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment) values
  ('aaaaaaaa-0000-4000-8000-000000000001', null, 'Supino teste', 'weight_reps', 'peito', 'barra'),
  ('aaaaaaaa-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'Exercício privado de A', 'weight_reps', 'peito', 'barra');

-- Treino de B
insert into public.workouts (id, user_id, name, started_at)
values ('cccccccc-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'Treino de B', now());

-- 1
select is(
  (select count(*)::int from public.profiles where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')),
  2, 'perfil é criado automaticamente para cada usuário');

-- Usuário A --------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

-- 2
select lives_ok(
  $$ insert into public.profiles (id, display_name) values ('11111111-1111-4111-8111-111111111111', 'A')
     on conflict (id) do update set display_name = excluded.display_name $$,
  'upsert do próprio perfil funciona');

-- 3: rotina + exercício da rotina + treino ligado à rotina, com exercícios global e privado
select lives_ok(
  $$ insert into public.routines (id, user_id, name)
     values ('bbbbbbbb-0000-4000-8000-000000000010', '11111111-1111-4111-8111-111111111111', 'Rotina A');
     insert into public.routine_exercises (id, user_id, routine_id, exercise_id, position)
     values ('bbbbbbbb-0000-4000-8000-000000000011', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000010', 'aaaaaaaa-0000-4000-8000-000000000002', 0);
     insert into public.workouts (id, user_id, routine_id, name, started_at)
     values ('bbbbbbbb-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000010', 'Push', now());
     insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position)
     values ('bbbbbbbb-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 0),
            ('bbbbbbbb-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 1);
     insert into public.workout_sets (id, user_id, workout_exercise_id, position, set_type, weight_kg, reps)
     values ('bbbbbbbb-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000002', 0, 'normal', 80, 8); $$,
  'usuário grava os próprios dados');

-- 4
select throws_ok(
  $$ insert into public.routines (id, user_id, name) values (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 'Invasão') $$,
  '42501', 'new row violates row-level security policy for table "routines"',
  'não grava com user_id de outro usuário');

-- 5
select ok((select count(*) from public.exercises where user_id is null) >= 1, 'vê o catálogo global');

-- 6
update public.exercises set name = 'hack' where user_id is null;
select is((select count(*)::int from public.exercises where name = 'hack'), 0, 'não altera exercício global');

-- 7
select throws_ok(
  $$ insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment)
     values (gen_random_uuid(), null, 'Global falso', 'weight_reps', 'peito', 'barra') $$,
  '42501', 'new row violates row-level security policy for table "exercises"',
  'não cria exercício global');

-- 8
select throws_ok(
  $$ update public.workout_sets set rpe = 5.5 where id = 'bbbbbbbb-0000-4000-8000-000000000003' $$,
  '23514', null, 'RPE fora da faixa viola constraint');

-- 9, 10: exercícios nunca são apagados (sem política de delete)
with d as (delete from public.exercises where id = 'aaaaaaaa-0000-4000-8000-000000000002' returning 1)
select is(count(*)::int, 0, 'delete do próprio exercício não afeta linhas') from d;
select ok(
  exists (select 1 from public.exercises where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  'exercício próprio continua existindo');

-- 11
select throws_ok(
  $$ update public.exercises set user_id = null where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  '42501', 'new row violates row-level security policy for table "exercises"',
  'não transforma exercício próprio em global');

-- 12, 13: routine_id é referência solta; apagar a rotina não mexe no treino
select lives_ok(
  $$ delete from public.routines where id = 'bbbbbbbb-0000-4000-8000-000000000010' $$,
  'apaga a rotina de origem de um treino');
select is(
  (select routine_id from public.workouts where id = 'bbbbbbbb-0000-4000-8000-000000000001'),
  'bbbbbbbb-0000-4000-8000-000000000010'::uuid,
  'treino mantém routine_id apontando para a rotina apagada');

-- Usuário B --------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';

-- 14, 15
select is((select count(*)::int from public.workout_sets), 0, 'não lê séries de outro usuário');
select is((select count(*)::int from public.profiles), 1, 'só vê o próprio perfil');

-- 16: FK composta (workout_id, user_id) não acha (treino de A, B)
select throws_ok(
  $$ insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position)
     values (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 'bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 0) $$,
  '23503', null, 'não pendura exercício no treino de outro usuário');

-- 17: política exige exercício global ou próprio
select throws_ok(
  $$ insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position)
     values (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 'cccccccc-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000002', 0) $$,
  '42501', 'new row violates row-level security policy for table "workout_exercises"',
  'não usa exercício privado de outro usuário');

-- 18, 19
with u as (update public.workout_sets set reps = 99 where id = 'bbbbbbbb-0000-4000-8000-000000000003' returning 1)
select is(count(*)::int, 0, 'não altera séries de outro usuário') from u;
with d as (delete from public.workout_sets where id = 'bbbbbbbb-0000-4000-8000-000000000003' returning 1)
select is(count(*)::int, 0, 'não apaga séries de outro usuário') from d;

-- Usuário A de novo --------------------------------------------------------------
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

-- 20
select is(
  (select reps from public.workout_sets where id = 'bbbbbbbb-0000-4000-8000-000000000003'),
  8, 'série de A continua intacta');

-- Superusuário: exclusão da conta ----------------------------------------------
reset role;

-- 21: grants apertados
select ok(
  not has_table_privilege('authenticated', 'public.workouts', 'truncate')
  and not has_table_privilege('authenticated', 'public.workouts', 'references')
  and not has_table_privilege('authenticated', 'public.workouts', 'trigger'),
  'authenticated não tem truncate, references nem trigger');

-- 22: catálogo global não pode ser apagado nem pelo superusuário
select throws_ok(
  $$ delete from public.exercises where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', 'exercícios do catálogo global devem ser arquivados, não apagados',
  'delete de exercício global falha');

-- 23, 24
select lives_ok(
  $$ delete from auth.users where id = '11111111-1111-4111-8111-111111111111' $$,
  'excluir a conta apaga os dados em cascata, inclusive exercícios referenciados');
select is(
  (select count(*)::int from public.workouts where user_id = '11111111-1111-4111-8111-111111111111')
  + (select count(*)::int from public.exercises where user_id = '11111111-1111-4111-8111-111111111111'),
  0, 'não sobram treinos nem exercícios do usuário excluído');

select * from finish();
rollback;
