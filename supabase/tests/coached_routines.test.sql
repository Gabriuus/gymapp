begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'coach@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'student@test.local'),
  ('cccccccc-3333-4333-8333-333333333333', 'other@test.local');
insert into public.coach_links (coach_id, student_id, status) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'bbbbbbbb-2222-4222-8222-222222222222', 'active');
insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment) values
  ('eeeeeeee-0000-4000-8000-00000000000c', 'cccccccc-3333-4333-8333-333333333333', 'Do terceiro', 'weight_reps', 'costas', 'barra');
insert into public.workouts (id, user_id, name, started_at, finished_at) values
  ('dddddddd-0000-4000-8000-000000000001', 'bbbbbbbb-2222-4222-8222-222222222222', 'Treino', now() - interval '1 hour', now());

create temp table bench as select id from public.exercises where user_id is null and name = 'Supino reto (barra)';
grant select on bench to authenticated;

create or replace function pg_temp.routine_json(p_name text, p_sets int, p_exercise uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'id', '77777777-0000-4000-8000-000000000001', 'name', p_name, 'notes', '', 'position', 0,
    'exercises', jsonb_build_array(jsonb_build_object(
      'id', '77777777-0000-4000-8000-0000000000e1', 'exerciseId', p_exercise, 'position', 0,
      'supersetGroup', null, 'restSeconds', 90, 'notes', 'Pausa no peito',
      'sets', (select jsonb_agg(jsonb_build_object(
        'id', '77777777-0000-4000-8000-0000000000' || lpad(g::text, 2, '0'), 'position', g, 'setType', 'normal',
        'targetWeightKg', 60, 'targetReps', 8, 'targetRepsMax', 12, 'targetDurationS', null, 'targetDistanceM', null))
        from generate_series(1, p_sets) g))));
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select lives_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('Push', 2, (select id from bench))) $$, 'treinador cria rotina no aluno');
select is((select count(*)::int from public.routine_sets where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 2, 'treinador lê as séries do aluno');
select is((select max(target_reps_max) from public.routine_sets where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 12, 'coach_save_routine grava a faixa de repetições');
select lives_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('Push A', 1, (select id from bench))) $$, 'treinador substitui a rotina');
select is(
  (select name || ':' || (select count(*) from public.routine_sets where user_id = 'bbbbbbbb-2222-4222-8222-222222222222')
   from public.routines where id = '77777777-0000-4000-8000-000000000001'),
  'Push A:1', 'rotina substituída por inteiro');
select throws_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('X', 1, 'eeeeeeee-0000-4000-8000-00000000000c')) $$, '42501', null, 'exercício privado de terceiro é recusado');
select is((select count(*)::int from public.workouts where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 1, 'treinador lê os treinos do aluno');

set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select throws_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('Y', 1, (select id from bench))) $$, '42501', null, 'sem vínculo não cria');
select is((select count(*)::int from public.workouts where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 0, 'terceiro não lê treinos do aluno');

set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
update public.routines set name = 'Mudei' where id = '77777777-0000-4000-8000-000000000001';
delete from public.routines where id = '77777777-0000-4000-8000-000000000001';
select is((select name from public.routines where id = '77777777-0000-4000-8000-000000000001'), 'Push A', 'aluno não edita nem apaga a rotina do treinador');
select throws_ok($$ insert into public.routine_sets (user_id, routine_exercise_id) values ('bbbbbbbb-2222-4222-8222-222222222222', '77777777-0000-4000-8000-0000000000e1') $$, '42501', null, 'aluno não acrescenta séries');
select throws_ok($$ insert into public.routines (user_id, coach_id, name) values ('bbbbbbbb-2222-4222-8222-222222222222', 'aaaaaaaa-1111-4111-8111-111111111111', 'Forjada') $$, '42501', null, 'aluno não forja rotina de treinador');
select lives_ok($$ insert into public.routines (user_id, name) values ('bbbbbbbb-2222-4222-8222-222222222222', 'Minha') $$, 'aluno segue criando as próprias rotinas');

select public.coach_end((select id from public.coach_links limit 1));
select is((select coach_id from public.routines where id = '77777777-0000-4000-8000-000000000001'), null, 'encerrar devolve a rotina ao aluno');

select * from finish();
rollback;
