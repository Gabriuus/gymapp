begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- A segue B (ativo); C pediu para seguir B (pendente).
insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'a@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'b@test.local'),
  ('cccccccc-3333-4333-8333-333333333333', 'c@test.local');
update public.profiles set username = 'ana' where id = 'aaaaaaaa-1111-4111-8111-111111111111';
update public.profiles set username = 'bia', is_private = true where id = 'bbbbbbbb-2222-4222-8222-222222222222';
update public.profiles set username = 'caio' where id = 'cccccccc-3333-4333-8333-333333333333';
insert into public.follows (follower_id, followee_id, status) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'bbbbbbbb-2222-4222-8222-222222222222', 'active'),
  ('cccccccc-3333-4333-8333-333333333333', 'bbbbbbbb-2222-4222-8222-222222222222', 'pending');
insert into public.workouts (user_id, name, started_at, finished_at) values
  ('bbbbbbbb-2222-4222-8222-222222222222', 'Da Bia', now() - interval '1 hour', now()),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'Aberto', now(), null);
insert into public.routines (id, user_id, name) values
  ('77777777-0000-4000-8000-000000000001', 'bbbbbbbb-2222-4222-8222-222222222222', 'Pull');
insert into public.routine_exercises (id, user_id, routine_id, exercise_id, position)
  select '77777777-0000-4000-8000-0000000000e1', 'bbbbbbbb-2222-4222-8222-222222222222', '77777777-0000-4000-8000-000000000001', id, 0
    from public.exercises where user_id is null and name = 'Supino reto (barra)';
insert into public.routine_sets (id, user_id, routine_exercise_id, position)
  values ('77777777-0000-4000-8000-0000000000a1', 'bbbbbbbb-2222-4222-8222-222222222222', '77777777-0000-4000-8000-0000000000e1', 0);

set local role authenticated;

-- Seguidor aceito.
set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is(
  (select can_view::text || ':' || workout_count || ':' || follower_count || ':' || follow_status from public.person_profile('bbbbbbbb-2222-4222-8222-222222222222')),
  'true:1:1:active', 'seguidor vê números e o próprio vínculo');
select is((select count(*)::int from public.person_feed('bbbbbbbb-2222-4222-8222-222222222222', null, null, 20)), 1, 'seguidor vê o histórico (só finalizados)');
select is((select name from public.person_feed('bbbbbbbb-2222-4222-8222-222222222222', null, null, 20)), 'Da Bia', 'histórico no formato do feed');
select is((select count(*)::int from public.routines where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 1, 'seguidor lê as rotinas');
select is((select count(*)::int from public.routine_exercises where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 1, 'seguidor lê os exercícios da rotina');
select is((select count(*)::int from public.routine_sets where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 1, 'seguidor lê as séries da rotina');

-- Pedido pendente.
set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select is(
  (select can_view::text || ':' || coalesce(workout_count::text, 'null') || ':' || follow_status from public.person_profile('bbbbbbbb-2222-4222-8222-222222222222')),
  'false:null:pending', 'pendente não vê a contagem de treinos');
select is((select count(*)::int from public.person_feed('bbbbbbbb-2222-4222-8222-222222222222', null, null, 20)), 0, 'pendente não vê o histórico');
select is((select count(*)::int from public.routines where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 0, 'pendente não lê as rotinas');
select is((select username from public.person_profile('bbbbbbbb-2222-4222-8222-222222222222')), 'bia', 'pendente vê o @ para o botão Seguir');

-- A própria pessoa.
set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select is(
  (select can_view::text || ':' || following_count || ':' || coalesce(follow_status, 'null') from public.person_profile('bbbbbbbb-2222-4222-8222-222222222222')),
  'true:0:null', 'perfil próprio');
select is((select count(*)::int from public.person_feed('bbbbbbbb-2222-4222-8222-222222222222', null, null, 20)), 1, 'histórico próprio');
select is((select count(*)::int from public.person_profile('99999999-0000-4000-8000-000000000000')), 0, 'usuário inexistente: nenhuma linha');

set local role anon;
select throws_ok($$ select * from public.person_profile('bbbbbbbb-2222-4222-8222-222222222222') $$, '42501', null, 'anônimo não chama');

select * from finish();
rollback;
