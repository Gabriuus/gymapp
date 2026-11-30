begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'admin@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'user@test.local');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-1111-4111-8111-111111111111';

select is((select public from storage.buckets where id = 'exercise-images'), true, 'bucket público existe');

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values ('exercise-images', 'bbbbbbbb-2222-4222-8222-222222222222/e1.jpg', 'bbbbbbbb-2222-4222-8222-222222222222') $$,
  'grava na própria pasta');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values ('exercise-images', 'aaaaaaaa-1111-4111-8111-111111111111/e1.jpg', 'bbbbbbbb-2222-4222-8222-222222222222') $$,
  '42501', null, 'não grava na pasta de outra pessoa');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values ('exercise-images', 'catalog/e1.jpg', 'bbbbbbbb-2222-4222-8222-222222222222') $$,
  '42501', null, 'não-admin não grava no catálogo');

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner) values ('exercise-images', 'catalog/e1.jpg', 'aaaaaaaa-1111-4111-8111-111111111111') $$,
  'admin grava no catálogo');
select is((select count(*)::int from storage.objects where bucket_id = 'exercise-images' and name like 'bbbbbbbb%'), 0, 'admin não vê a pasta de outra pessoa pela API');

select * from finish();
rollback;
