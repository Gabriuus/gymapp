begin;
create extension if not exists pgtap with schema extensions;
select plan(15);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'coach@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'student@test.local'),
  ('cccccccc-3333-4333-8333-333333333333', 'other@test.local');
update public.profiles set display_name = 'Treinador' where id = 'aaaaaaaa-1111-4111-8111-111111111111';

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select lives_ok($$ select public.set_username('  Aluno_1 ') $$, 'aluno define o @usuário');
select is((select username from public.profiles where id = 'bbbbbbbb-2222-4222-8222-222222222222'), 'aluno_1', 'grava aparado e em minúsculas');
select throws_ok($$ select public.set_username('a!') $$, '23514', null, '@usuário inválido');

set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select throws_ok($$ select public.set_username('aluno_1') $$, '23505', null, '@usuário repetido');

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select lives_ok($$ select public.set_username('treinador') $$, 'treinador define o @usuário');
select lives_ok($$ select public.coach_invite('ALUNO_1') $$, 'treinador convida pelo @usuário');
select throws_ok($$ select public.coach_invite('aluno_1') $$, '23505', null, 'convite repetido');
select throws_ok($$ select public.coach_invite('ninguem') $$, 'P0002', 'Usuário não encontrado', 'usuário inexistente');
select throws_ok($$ select public.coach_invite('treinador') $$, '22023', null, 'não convida a si mesmo');
select is((select public.is_coach_of('bbbbbbbb-2222-4222-8222-222222222222')), false, 'pendente ainda não dá acesso');
select throws_ok($$ select public.coach_respond((select id from public.coach_links limit 1), true) $$, 'P0002', null, 'treinador não aceita pelo aluno');

set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select is((select count(*)::int from public.coach_links), 0, 'terceiro não vê vínculos alheios');

set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select is(
  (select other_username || ':' || other_display_name || ':' || status || ':' || i_am_coach::text from public.my_coach_links()),
  'treinador:Treinador:pending:false', 'aluno vê o convite com o nome do treinador');
select public.coach_respond((select id from public.coach_links limit 1), true);

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is((select public.is_coach_of('bbbbbbbb-2222-4222-8222-222222222222')), true, 'aceito dá acesso');

set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select public.coach_end((select id from public.coach_links limit 1));
select is((select count(*)::int from public.coach_links), 0, 'aluno encerra o vínculo');

select * from finish();
rollback;
