begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'a@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'b@test.local'),
  ('cccccccc-3333-4333-8333-333333333333', 'c@test.local');
update public.profiles set username = 'bia', display_name = 'Bia' where id = 'bbbbbbbb-2222-4222-8222-222222222222';
insert into public.follows (follower_id, followee_id, status) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'bbbbbbbb-2222-4222-8222-222222222222', 'active');
insert into public.workouts (id, user_id, name, started_at, finished_at) values
  ('11111111-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111', 'Meu', now() - interval '3 hours', now() - interval '2 hours'),
  ('11111111-0000-4000-8000-000000000002', 'bbbbbbbb-2222-4222-8222-222222222222', 'Da Bia', now() - interval '1 hour', now()),
  ('11111111-0000-4000-8000-000000000003', 'bbbbbbbb-2222-4222-8222-222222222222', 'Aberto', now(), null);
insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position) values
  ('22222222-0000-4000-8000-000000000001', 'bbbbbbbb-2222-4222-8222-222222222222', '11111111-0000-4000-8000-000000000002',
   (select id from public.exercises where user_id is null and name = 'Supino reto (barra)'), 0);
insert into public.workout_sets (user_id, workout_exercise_id, position, set_type, weight_kg, reps, completed_at) values
  ('bbbbbbbb-2222-4222-8222-222222222222', '22222222-0000-4000-8000-000000000001', 0, 'warmup', 20, 10, now()),
  ('bbbbbbbb-2222-4222-8222-222222222222', '22222222-0000-4000-8000-000000000001', 1, 'normal', 60, 8, now()),
  ('bbbbbbbb-2222-4222-8222-222222222222', '22222222-0000-4000-8000-000000000001', 2, 'normal', 60, 8, null);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is((select array_agg(name order by finished_at desc) from public.feed(null, null, 20)), array['Da Bia', 'Meu'], 'feed: finalizados de quem sigo e os meus');
select is(
  (select username || ':' || array_to_string(exercise_names, ',') || ':' || completed_sets || ':' || volume_kg::int from public.feed(null, null, 20) where name = 'Da Bia'),
  'bia:Supino reto (barra):2:480', 'resumo do treino no feed');
select is(
  (select array_agg(name) from public.feed(
    (select finished_at from public.workouts where id = '11111111-0000-4000-8000-000000000002'),
    '11111111-0000-4000-8000-000000000002', 20)),
  array['Meu'], 'cursor pula o que já veio');
select lives_ok($$ select public.set_like('11111111-0000-4000-8000-000000000002', true) $$, 'curte');
select lives_ok($$ select public.set_like('11111111-0000-4000-8000-000000000002', true) $$, 'curtir de novo não duplica');
select lives_ok($$ select public.add_comment('11111111-0000-4000-8000-000000000002', '  Boa!  ') $$, 'comenta');
select is(
  (select like_count || ':' || comment_count || ':' || liked_by_me::text from public.feed(null, null, 20) where name = 'Da Bia'),
  '1:1:true', 'contagens no feed');

-- Guarda o id do comentário (authenticated não lê a tabela direto).
reset role;
create temp table comment_id as select id from public.workout_comments;
grant select on comment_id to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select throws_ok($$ select public.set_like('11111111-0000-4000-8000-000000000002', true) $$, '42501', null, 'quem não segue não curte');
select is((select count(*)::int from public.list_comments('11111111-0000-4000-8000-000000000002')), 0, 'quem não segue não lê comentários');
select throws_ok($$ select public.delete_comment((select id from comment_id)) $$, 'P0002', null, 'terceiro não apaga comentário');

set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select is(
  (select body || ':' || can_delete::text from public.list_comments('11111111-0000-4000-8000-000000000002')),
  'Boa!:true', 'dona do treino lê o comentário e pode apagar');
select public.delete_comment((select id from public.list_comments('11111111-0000-4000-8000-000000000002')));

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is(
  (select like_count || ':' || liked_by_me::text from public.workout_social('11111111-0000-4000-8000-000000000002')),
  '1:true', 'workout_social');
select public.set_like('11111111-0000-4000-8000-000000000002', false);
select is((select like_count || ':' || comment_count from public.feed(null, null, 20) where name = 'Da Bia'), '0:0', 'descurtir e comentário apagado');

select * from finish();
rollback;
