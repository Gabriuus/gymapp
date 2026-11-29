begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'a@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'b@test.local'),
  ('cccccccc-3333-4333-8333-333333333333', 'c@test.local'),
  ('dddddddd-4444-4444-8444-444444444444', 'd@test.local');
update public.profiles set username = 'ana' where id = 'aaaaaaaa-1111-4111-8111-111111111111';
update public.profiles set username = 'bia', is_private = true where id = 'bbbbbbbb-2222-4222-8222-222222222222';
update public.profiles set username = 'caio' where id = 'cccccccc-3333-4333-8333-333333333333';
update public.profiles set username = 'davi', is_private = true where id = 'dddddddd-4444-4444-8444-444444444444';
insert into public.workouts (user_id, name, started_at, finished_at) values
  ('bbbbbbbb-2222-4222-8222-222222222222', 'Da Bia', now() - interval '1 hour', now()),
  ('cccccccc-3333-4333-8333-333333333333', 'Do Caio', now() - interval '1 hour', now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is((select public.follow_user('@Caio')), 'active', 'perfil público: segue na hora');
select is((select public.follow_user('bia')), 'pending', 'perfil privado: vira pedido');
select throws_ok($$ select public.follow_user('ana') $$, '22023', null, 'não segue a si mesmo');
select throws_ok($$ select public.follow_user('caio') $$, '23505', null, 'não segue duas vezes');
select throws_ok($$ select public.follow_user('ninguem') $$, 'P0002', 'Usuário não encontrado', 'usuário inexistente');
select is((select count(*)::int from public.workouts where name in ('Da Bia', 'Do Caio')), 1, 'só vê os treinos de quem segue (aceito)');
select throws_ok($$ select public.respond_follow((select id from public.my_follows() where other_username = 'bia'), true) $$, 'P0002', null, 'quem pediu não aceita o próprio pedido');

set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select is(
  (select other_username || ':' || status || ':' || i_follow::text from public.my_follows()),
  'ana:pending:false', 'a dona do perfil privado vê o pedido');
select lives_ok($$ select public.respond_follow((select id from public.my_follows()), true) $$, 'aceita o pedido');

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is((select public.is_following('bbbbbbbb-2222-4222-8222-222222222222')), true, 'aceito: segue');
select is((select count(*)::int from public.workouts where name in ('Da Bia', 'Do Caio')), 2, 'agora vê os treinos das duas pessoas');
select public.follow_user('davi');
select lives_ok($$ select public.remove_follow((select id from public.my_follows() where other_username = 'caio')) $$, 'deixa de seguir');

set local request.jwt.claims = '{"sub":"dddddddd-4444-4444-8444-444444444444","role":"authenticated"}';
select public.set_profile_private(false);
select is((select status from public.my_follows()), 'active', 'tornar público aceita os pedidos pendentes');

set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select is((select count(*)::int from public.my_follows()), 0, 'quem deixou de ser seguido não tem vínculos');

select * from finish();
rollback;
