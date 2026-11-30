begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'a@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'b@test.local');
insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment) values
  ('eeeeeeee-0000-4000-8000-00000000000b', 'bbbbbbbb-2222-4222-8222-222222222222', 'Do B', 'weight_reps', 'costas', 'barra');

create temp table bench as select id from public.exercises where user_id is null and name = 'Supino reto (barra)';
grant select on bench to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select lives_ok(
  $$ insert into public.exercise_notes (id, user_id, exercise_id, note)
     values ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111', (select id from bench), 'banco no furo 3') $$,
  'dono grava nota em exercício do catálogo');
select is((select note from public.exercise_notes where exercise_id = (select id from bench)), 'banco no furo 3', 'dono lê a nota');
select lives_ok(
  $$ update public.exercise_notes set note = 'pegada fechada' where id = '11111111-0000-4000-8000-000000000001' $$,
  'dono troca a nota');
select throws_ok(
  $$ insert into public.exercise_notes (id, user_id, exercise_id, note)
     values ('11111111-0000-4000-8000-000000000002', 'aaaaaaaa-1111-4111-8111-111111111111', 'eeeeeeee-0000-4000-8000-00000000000b', 'x') $$,
  '42501', null, 'nota em exercício personalizado de outra pessoa é recusada');
select throws_ok(
  $$ insert into public.exercise_notes (id, user_id, exercise_id, note)
     values ('11111111-0000-4000-8000-000000000003', 'aaaaaaaa-1111-4111-8111-111111111111', (select id from bench), '   ') $$,
  '23514', null, 'nota vazia é recusada');
select throws_ok(
  $$ insert into public.exercise_notes (id, user_id, exercise_id, note)
     values ('11111111-0000-4000-8000-000000000004', 'aaaaaaaa-1111-4111-8111-111111111111', (select id from bench), 'outra') $$,
  '23505', null, 'uma nota por pessoa e exercício');

set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select is((select count(*)::int from public.exercise_notes), 0, 'outra pessoa não lê a nota');

select * from finish();
rollback;
