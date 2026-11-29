begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'admin@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'user@test.local');

update public.profiles set role = 'admin' where id = 'aaaaaaaa-1111-4111-8111-111111111111';
select is((select role from public.profiles where id = 'aaaaaaaa-1111-4111-8111-111111111111'), 'admin', 'servidor define o admin');

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select is((select public.is_admin()), false, 'usuário comum não é admin');
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = 'bbbbbbbb-2222-4222-8222-222222222222' $$,
  '42501', 'O papel do usuário não pode ser alterado pelo app', 'usuário não se promove');
select throws_ok(
  $$ insert into public.exercises (user_id, name, tracking_type, primary_muscle, equipment) values (null, 'Global falso', 'weight_reps', 'peito', 'barra') $$,
  '42501', null, 'usuário comum não cria exercício global');
update public.exercises set name = 'Hackeado' where user_id is null and name = 'Supino reto (barra)';
select is((select count(*)::int from public.exercises where name = 'Hackeado'), 0, 'usuário comum não edita exercício global');

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select is((select public.is_admin()), true, 'admin é admin');
select lives_ok(
  $$ insert into public.exercises (user_id, name, tracking_type, primary_muscle, equipment) values (null, 'Novo global', 'weight_reps', 'peito', 'barra') $$,
  'admin cria exercício global');
update public.exercises set equipment = 'halteres' where user_id is null and name = 'Novo global';
select is((select equipment from public.exercises where name = 'Novo global'), 'halteres', 'admin edita exercício global');

select * from finish();
rollback;
