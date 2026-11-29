begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'admin@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'user@test.local'),
  ('cccccccc-3333-4333-8333-333333333333', 'other@test.local');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-1111-4111-8111-111111111111';
insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment) values
  ('eeeeeeee-0000-4000-8000-000000000001', 'bbbbbbbb-2222-4222-8222-222222222222', 'Remada pendlay', 'weight_reps', 'costas', 'barra'),
  ('eeeeeeee-0000-4000-8000-000000000002', 'cccccccc-3333-4333-8333-333333333333', 'Do outro', 'weight_reps', 'costas', 'barra');

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select lives_ok($$
  insert into public.exercise_suggestions (id, exercise_id, name, tracking_type, primary_muscle, secondary_muscles, equipment, comment)
  values ('55555555-0000-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000001', 'Remada pendlay', 'weight_reps', 'costas', '{biceps}', 'barra', 'faço toda semana')
$$, 'usuário sugere exercício próprio');
select throws_ok($$
  insert into public.exercise_suggestions (exercise_id, name, tracking_type, primary_muscle, equipment)
  values ('eeeeeeee-0000-4000-8000-000000000002', 'Do outro', 'weight_reps', 'costas', 'barra')
$$, '42501', null, 'não sugere exercício de outro usuário');
select throws_ok($$
  insert into public.exercise_suggestions (name, tracking_type, primary_muscle, equipment, status)
  values ('Forjado', 'weight_reps', 'costas', 'barra', 'approved')
$$, '42501', null, 'não insere sugestão já aprovada');
select throws_ok($$
  insert into public.exercise_suggestions (exercise_id, name, tracking_type, primary_muscle, equipment)
  values ('eeeeeeee-0000-4000-8000-000000000001', 'Remada pendlay', 'weight_reps', 'costas', 'barra')
$$, '23505', null, 'uma sugestão pendente por exercício');
select lives_ok($$
  insert into public.exercise_suggestions (id, name, tracking_type, primary_muscle, equipment)
  values ('55555555-0000-4000-8000-000000000002', 'Sem exercício', 'duration', 'abdomen', 'nenhum')
$$, 'sugestão sem exercício vinculado');
select throws_ok($$ select public.approve_suggestion('55555555-0000-4000-8000-000000000001', null) $$, '42501', null, 'usuário comum não aprova');

set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select is((select count(*)::int from public.exercise_suggestions), 0, 'outro usuário não vê sugestões alheias');

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is((select count(*)::int from public.exercise_suggestions), 2, 'admin vê todas');
select lives_ok($$ select public.approve_suggestion('55555555-0000-4000-8000-000000000001', '  Remada Pendlay  ') $$, 'admin aprova');
select is(
  (select e.name from public.exercises e join public.exercise_suggestions s on s.created_exercise_id = e.id where s.id = '55555555-0000-4000-8000-000000000001' and e.user_id is null),
  'Remada Pendlay', 'aprovar cria o exercício global com o nome ajustado');
select throws_ok($$ select public.approve_suggestion('55555555-0000-4000-8000-000000000001', null) $$, 'P0001', 'Sugestão já revisada', 'não aprova duas vezes');
select lives_ok($$ select public.reject_suggestion('55555555-0000-4000-8000-000000000002', 'Já existe Prancha') $$, 'admin recusa');
select is(
  (select status || ':' || review_note from public.exercise_suggestions where id = '55555555-0000-4000-8000-000000000002'),
  'rejected:Já existe Prancha', 'recusa grava status e motivo');

select * from finish();
rollback;
