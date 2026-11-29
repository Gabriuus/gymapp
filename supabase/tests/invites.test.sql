begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'admin@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'user@test.local');
update public.profiles set role = 'admin' where id = 'aaaaaaaa-1111-4111-8111-111111111111';

set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
select throws_ok($$ insert into public.invites (code, expires_at) values ('USER-0001', now() + interval '7 days') $$, '42501', null, 'usuário comum não cria convite');

set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select lives_ok($$
  insert into public.invites (code, expires_at, note) values
    ('ABCD-1234', now() + interval '7 days', 'amigo'),
    ('EXPI-0000', now() - interval '1 day', ''),
    ('REVO-0000', now() + interval '7 days', '')
$$, 'admin cria convites');
select lives_ok($$ update public.invites set revoked_at = now() where code = 'REVO-0000' $$, 'admin revoga convite');

reset role;
select ok(
  not (public.hook_before_user_created('{"user":{"id":"99999999-0000-4000-8000-000000000001","user_metadata":{"invite_code":" abcd-1234 "}}}') ? 'error'),
  'convite válido libera o cadastro');
select is((select used_by from public.invites where code = 'ABCD-1234'), '99999999-0000-4000-8000-000000000001'::uuid, 'convite fica marcado como usado');
select is(
  public.hook_before_user_created('{"user":{"id":"99999999-0000-4000-8000-000000000002","user_metadata":{"invite_code":"ABCD-1234"}}}') -> 'error' ->> 'message',
  'Convite inválido ou expirado', 'convite usado não serve de novo');
select is(
  public.hook_before_user_created('{"user":{"id":"99999999-0000-4000-8000-000000000003","user_metadata":{"invite_code":"EXPI-0000"}}}') -> 'error' ->> 'http_code',
  '403', 'convite expirado é recusado');
select is(
  public.hook_before_user_created('{"user":{"id":"99999999-0000-4000-8000-000000000004","user_metadata":{"invite_code":"REVO-0000"}}}') -> 'error' ->> 'message',
  'Convite inválido ou expirado', 'convite revogado é recusado');
select is(
  public.hook_before_user_created('{"user":{"id":"99999999-0000-4000-8000-000000000005","user_metadata":{}}}') -> 'error' ->> 'message',
  'Convite inválido ou expirado', 'cadastro sem convite é recusado');

select * from finish();
rollback;
