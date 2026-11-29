# App de Treinos — Plano 6: Admin, catálogo e beta fechado

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o papel de admin, a curadoria do catálogo e o beta fechado (spec §13, Plano 6):
- criar e editar exercícios do catálogo;
- promover um exercício personalizado ao catálogo;
- receber sugestões de exercícios dos usuários e aprovar ou recusar cada uma;
- convites de uso único, com o cadastro barrado no servidor para quem não tiver convite.

**Architecture:**
- **Servidor:** três migrations, cada uma testada com pgTAP:
  - papel e catálogo do admin: `profiles.role`, um trigger que impede o usuário de mudar o próprio papel, `is_admin()` e as policies do catálogo;
  - sugestões: tabela, RLS e as RPCs `approve_suggestion` / `reject_suggestion`;
  - convites: tabela, RLS e o hook `before_user_created`.
- **Cliente:**
  - o papel chega pelo sync, na coluna `role` de `profiles`. Os repositórios usam esse papel para liberar criar e editar exercícios globais, e o RLS confirma no servidor;
  - convites e sugestões passam por uma interface `OnlineApi`, que fala com o Supabase online e tem uma versão falsa para os testes.

**Tech Stack:** Supabase (Postgres 17, RLS, Auth hooks, pgTAP), Expo SDK 58, TypeScript, `@supabase/supabase-js`, Jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §13.

---

## Contexto para quem executa

- **Onde:** branch `feat/plano-6-admin`, em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Typecheck:** `npx expo customize tsconfig.json && npx tsc --noEmit`.
- **Testes JS:** `npx jest`. São 477 passando no início.
- **Testes SQL:** precisam do Docker Desktop rodando.
  - Rode `npx supabase start`, depois `npx supabase db reset` e `npx supabase test db`.
  - O binário do Docker fica em `C:\Users\Gabriel\AppData\Local\Programs\DockerDesktop\resources\bin`. Exporte `PATH="/c/Users/Gabriel/AppData/Local/Programs/DockerDesktop/resources/bin:$PATH"` no Git Bash se `docker` não for encontrado.
  - Se o Docker não estiver rodando, pare e avise. Não pule os testes SQL.
- **Testes pgTAP existentes:** `supabase/tests/rls.test.sql` e `supabase/tests/catalog.test.sql`. Siga o mesmo padrão:
  - `begin; create extension if not exists pgtap with schema extensions; select plan(n); … select * from finish(); rollback;`;
  - usuários criados em `auth.users (id, email)`, porque o trigger cria o perfil;
  - troca de usuário com `set local role authenticated;` e `set local request.jwt.claims = '{"sub":"<uuid>","role":"authenticated"}';`;
  - volta para superusuário com `reset role;`.
- **Já existem no schema:**
  - o índice único parcial `exercises_global_name_uq`, para nomes de exercícios globais;
  - o trigger `exercises_no_global_delete`, que proíbe apagar exercício global;
  - as policies `exercises_insert` e `exercises_update`, só para exercícios do próprio usuário. Policies permissivas são combinadas com OU, então as novas do admin se somam a elas.
- **Repositórios** (`src/data/repositories/types.ts`): as suítes de contrato rodam na memória e no SQL (`node:sqlite`). O modelo de factory está em `src/data/sql/__tests__/catalog.test.ts`.
- **Mensagens de commit** terminam com uma linha em branco e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Use `git add` com caminhos explícitos.

## Estrutura de arquivos

```
supabase/migrations/20261129000000_admin_role.sql         Papel, trigger de proteção, is_admin, policies do catálogo
supabase/migrations/20261129000100_exercise_suggestions.sql  Sugestões, RLS, approve/reject
supabase/migrations/20261129000200_invites.sql             Convites, RLS, hook before_user_created
supabase/tests/admin.test.sql, suggestions.test.sql, invites.test.sql
supabase/config.jsonc                                      Liga o hook no Supabase local
docs/setup.md                                              Como virar admin e ligar o hook na nuvem
src/data/sql/schema-def.ts                                 + profiles.role
src/data/repositories/types.ts                             + UserRole, ProfileRepo.role, create(…, { catalog }), ReposFactory.role
src/data/repositories/contract/admin-catalog-contract.ts   Contrato do catálogo do admin
src/data/memory/{store,index,profile,exercises}.ts         Papel e catálogo em memória
src/data/sql/{profile,exercises}.ts, src/data/sql/testing/node-sqlite.ts  Papel e catálogo em SQL
src/services/online-api.ts                                 OnlineApi (convites e sugestões) sobre Supabase
src/services/OnlineApiContext.tsx                          Contexto e provider
src/testing/fake-online-api.ts                             OnlineApi em memória para testes
src/testing/render.tsx                                     + opção `online`
src/services/auth-rules.ts, src/services/auth.ts, app/sign-in.tsx   Cadastro com convite
src/features/exercises/NewExerciseView.tsx, ExerciseDetailView.tsx, SuggestionSection.tsx  Catálogo, promover, sugerir
app/(app)/exercise/edit/[id].tsx                           Admin edita global
src/features/admin/{InvitesView,SuggestionsView,AdminCard}.tsx
app/(app)/admin/invites.tsx, app/(app)/admin/suggestions.tsx, app/(app)/_layout.tsx, app/(app)/(tabs)/profile.tsx
```

---

### Task 0: Papel de admin e catálogo no servidor

**Goal:** Criar a coluna `profiles.role`, impedir que o app mude o papel, criar `is_admin()` e permitir que só o admin crie e edite exercícios globais.

**Files:**
- Create: `supabase/migrations/20261129000000_admin_role.sql`
- Test: `supabase/tests/admin.test.sql`

**Acceptance Criteria:**
- [ ] O superusuário (SQL editor ou service role) define `role = 'admin'`, mas o usuário pelo app não consegue mudar o próprio papel e recebe 42501 com a mensagem do trigger.
- [ ] Um perfil inserido pelo app sempre nasce com o papel `user`.
- [ ] `is_admin()` é falso para um usuário comum e verdadeiro para o admin.
- [ ] Só o admin cria e edita exercícios globais. O usuário comum recebe 42501 ao tentar criar um, e a tentativa de editar não afeta nenhuma linha.

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful.`

**Steps:**

- [ ] **Step 1: Teste (falha)**

`supabase/tests/admin.test.sql`:

```sql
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
```

Run: `npx supabase test db` → Expected: FAIL (coluna `role` inexistente)

- [ ] **Step 2: Migration**

`supabase/migrations/20261129000000_admin_role.sql`:

```sql
-- Papel do usuário. Só o servidor (SQL editor / service role, sem JWT de usuário) o altera.
alter table public.profiles add column role text not null default 'user' check (role in ('user', 'admin'));

create or replace function public.guard_profile_role() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    if tg_op = 'INSERT' then
      new.role := 'user';
    elsif new.role is distinct from old.role then
      raise exception 'O papel do usuário não pode ser alterado pelo app' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_role_guard before insert or update on public.profiles
for each row execute function public.guard_profile_role();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Catálogo global: só o admin cria e edita (apagar segue proibido pelo trigger existente).
create policy exercises_admin_insert on public.exercises for insert to authenticated
  with check (user_id is null and (select public.is_admin()));
create policy exercises_admin_update on public.exercises for update to authenticated
  using (user_id is null and (select public.is_admin()))
  with check (user_id is null and (select public.is_admin()));
```

O `upsert` de perfil que o conector faz envia só as colunas alteradas, nunca `role`. Na colisão, o `DO UPDATE` não toca em `role`, e o trigger de `INSERT` só ajusta a linha proposta. Por isso o papel do servidor é preservado.

Run: `npx supabase db reset && npx supabase test db` → Expected: `All tests successful.`

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261129000000_admin_role.sql supabase/tests/admin.test.sql
git commit -m "feat(db): papel de admin protegido e catálogo editável só pelo admin

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Sugestões no servidor

**Goal:** Criar a tabela de sugestões com RLS, deixar cada usuário sugerir a partir dos próprios exercícios e dar ao admin as funções de aprovar e recusar.

**Files:**
- Create: `supabase/migrations/20261129000100_exercise_suggestions.sql`
- Test: `supabase/tests/suggestions.test.sql`

**Acceptance Criteria:**
- [ ] O usuário insere uma sugestão `pending` para um exercício próprio, ou sem exercício, e vê apenas as próprias sugestões.
- [ ] Sugerir um exercício de outro usuário, ou inserir com status diferente de `pending`, falha com 42501.
- [ ] Uma segunda sugestão pendente para o mesmo exercício falha com 23505.
- [ ] O admin vê todas as sugestões.
- [ ] `approve_suggestion(id, nome)` cria o exercício global e marca a sugestão como `approved`. Aprovar de novo falha com P0001.
- [ ] `reject_suggestion(id, motivo)` marca como `rejected` e grava o motivo.
- [ ] Quem não é admin recebe 42501 nas duas funções.

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful.`

**Steps:**

- [ ] **Step 1: Teste (falha)**

`supabase/tests/suggestions.test.sql`:

```sql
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
```

Run: `npx supabase test db` → Expected: FAIL

- [ ] **Step 2: Migration**

`supabase/migrations/20261129000100_exercise_suggestions.sql`:

```sql
-- Sugestões de exercícios para o catálogo. Online (não sincroniza): spec §13.
create table public.exercise_suggestions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id uuid references public.exercises (id) on delete set null,
  name text not null check (length(trim(name)) between 1 and 80),
  tracking_type text not null check (tracking_type in ('weight_reps', 'bodyweight_reps', 'duration', 'distance_duration')),
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text not null,
  comment text not null default '' check (length(comment) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text not null default '' check (length(review_note) <= 500),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_exercise_id uuid references public.exercises (id) on delete set null,
  created_at timestamptz not null default now()
);
create index exercise_suggestions_status_idx on public.exercise_suggestions (status, created_at);
create index exercise_suggestions_user_idx on public.exercise_suggestions (user_id);
create unique index exercise_suggestions_one_pending on public.exercise_suggestions (exercise_id) where status = 'pending';

alter table public.exercise_suggestions enable row level security;
create policy suggestions_select on public.exercise_suggestions for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));
create policy suggestions_insert on public.exercise_suggestions for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'pending' and review_note = '' and reviewed_by is null and reviewed_at is null and created_exercise_id is null
    and (exercise_id is null or exists (
      select 1 from public.exercises e where e.id = exercise_id and e.user_id = (select auth.uid())))
  );
-- Sem update/delete pelo app: revisão só pelas funções abaixo.
grant select, insert on public.exercise_suggestions to authenticated;
revoke all on public.exercise_suggestions from anon;

create or replace function public.approve_suggestion(p_id uuid, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.exercise_suggestions;
  new_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Apenas o admin pode aprovar sugestões' using errcode = '42501';
  end if;
  select * into s from public.exercise_suggestions where id = p_id for update;
  if not found then
    raise exception 'Sugestão não encontrada' using errcode = 'P0002';
  end if;
  if s.status <> 'pending' then
    raise exception 'Sugestão já revisada' using errcode = 'P0001';
  end if;
  insert into public.exercises (user_id, name, tracking_type, primary_muscle, secondary_muscles, equipment)
  values (null, coalesce(nullif(trim(p_name), ''), trim(s.name)), s.tracking_type, s.primary_muscle, s.secondary_muscles, s.equipment)
  returning id into new_id;
  update public.exercise_suggestions
     set status = 'approved', reviewed_by = (select auth.uid()), reviewed_at = now(), created_exercise_id = new_id
   where id = p_id;
  return new_id;
end $$;

create or replace function public.reject_suggestion(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'Apenas o admin pode recusar sugestões' using errcode = '42501';
  end if;
  update public.exercise_suggestions
     set status = 'rejected', review_note = left(coalesce(trim(p_note), ''), 500), reviewed_by = (select auth.uid()), reviewed_at = now()
   where id = p_id and status = 'pending';
  if not found then
    raise exception 'Sugestão não encontrada ou já revisada' using errcode = 'P0001';
  end if;
end $$;

revoke execute on function public.approve_suggestion(uuid, text) from public, anon;
revoke execute on function public.reject_suggestion(uuid, text) from public, anon;
grant execute on function public.approve_suggestion(uuid, text) to authenticated;
grant execute on function public.reject_suggestion(uuid, text) to authenticated;
```

Um nome duplicado no catálogo faz `approve_suggestion` falhar com 23505, por causa de `exercises_global_name_uq`. A tela trata esse caso na Task 8.

Run: `npx supabase db reset && npx supabase test db` → Expected: `All tests successful.`

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261129000100_exercise_suggestions.sql supabase/tests/suggestions.test.sql
git commit -m "feat(db): sugestões de exercícios com aprovação pelo admin

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Convites e hook de cadastro

**Goal:** Criar a tabela de convites (só o admin acessa) e o hook `before_user_created`, que recusa cadastros sem convite válido e marca o convite usado. O hook fica ligado no Supabase local, e o `setup.md` documenta como virar admin e ligar o hook na nuvem.

**Files:**
- Create: `supabase/migrations/20261129000200_invites.sql`
- Modify: `supabase/config.jsonc`, `docs/setup.md`
- Test: `supabase/tests/invites.test.sql`

**Acceptance Criteria:**
- [ ] Só o admin lê, cria e revoga convites. O usuário comum recebe 42501 ao tentar criar.
- [ ] O código tem o formato `XXXX-XXXX` (A–Z e 0–9).
- [ ] Um código válido, não usado, não revogado e dentro da validade libera o cadastro (retorno `{}`), e o convite fica marcado com o `id` do novo usuário. O código é aceito em minúsculas.
- [ ] Convite usado, expirado, revogado ou ausente devolve `{"error": {"http_code": 403, "message": "Convite inválido ou expirado"}}`.
- [ ] O hook é ligado em `supabase/config.jsonc` (`auth.hook.before_user_created`) e documentado em `docs/setup.md`, junto com o comando SQL para virar admin. O comando usa um email de exemplo, nunca o real.

**Verify:** `npx supabase stop && npx supabase start && npx supabase db reset && npx supabase test db` → `All tests successful.`

**Steps:**

- [ ] **Step 1: Teste (falha)**

`supabase/tests/invites.test.sql`:

```sql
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
```

Run: `npx supabase test db` → Expected: FAIL

- [ ] **Step 2: Migration**

`supabase/migrations/20261129000200_invites.sql`:

```sql
-- Convites do beta fechado. Online (não sincroniza): spec §13.
create table public.invites (
  code text primary key check (code ~ '^[A-Z0-9]{4}-[A-Z0-9]{4}$'),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  note text not null default '' check (length(note) <= 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  -- Sem FK: o hook marca o convite antes de o usuário existir em auth.users.
  used_by uuid,
  used_at timestamptz,
  revoked_at timestamptz
);
create index invites_created_at_idx on public.invites (created_at desc);

alter table public.invites enable row level security;
create policy invites_admin_select on public.invites for select to authenticated using ((select public.is_admin()));
create policy invites_admin_insert on public.invites for insert to authenticated
  with check ((select public.is_admin()) and used_by is null and used_at is null and revoked_at is null);
create policy invites_admin_update on public.invites for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
grant select, insert, update on public.invites to authenticated;
revoke all on public.invites from anon;

-- Hook do Supabase Auth (before_user_created): recusa cadastro sem convite válido e o consome.
create or replace function public.hook_before_user_created(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_code text := upper(trim(coalesce(event -> 'user' -> 'user_metadata' ->> 'invite_code', '')));
  v_user uuid := nullif(event -> 'user' ->> 'id', '')::uuid;
  v_claimed text;
begin
  update public.invites
     set used_by = v_user, used_at = now()
   where code = v_code and used_at is null and revoked_at is null and expires_at > now()
  returning code into v_claimed;
  if v_claimed is null then
    return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Convite inválido ou expirado'));
  end if;
  return '{}'::jsonb;
end $$;

revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
grant usage on schema public to supabase_auth_admin;
```

- [ ] **Step 3: Ligar o hook no Supabase local**

Em `supabase/config.jsonc`, dentro do objeto `"auth"`, há um bloco comentado que começa com `// "hook": {`. Substitua só a parte do `before_user_created` por um bloco ativo:

```jsonc
    "hook": {
      "before_user_created": {
        "enabled": true,
        "uri": "pg-functions://postgres/public/hook_before_user_created"
      }
    },
```

Mantenha comentado o exemplo de `custom_access_token`, ou remova-o. O JSON precisa continuar válido.

- [ ] **Step 4: Documentar**

Em `docs/setup.md`, acrescente ao fim:

````markdown
## Admin e beta fechado (Plano 6)

### Virar admin
No Supabase → SQL Editor, rode com o **seu** email (o app nunca altera o papel):

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'seu-email@exemplo.com');
```

### Ligar o hook de convites na nuvem
1. `npx supabase db push --remote` (aplica as migrations do Plano 6).
2. Supabase → **Authentication → Hooks** → **Before User Created** → tipo **Postgres** → schema `public`, função `hook_before_user_created` → **Enable**.
3. A partir daí, cadastro sem convite válido é recusado. Contas existentes continuam entrando normalmente.
4. Gere convites no app (Perfil → Admin → Convites).
````

Run: `npx supabase stop && npx supabase start && npx supabase db reset && npx supabase test db` → Expected: `All tests successful.`

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20261129000200_invites.sql supabase/tests/invites.test.sql supabase/config.jsonc docs/setup.md
git commit -m "feat(db): convites do beta fechado com hook de cadastro

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Papel e catálogo nos repositórios

**Goal:** Sincronizar `profiles.role`, expor `profile.role()` e permitir que o admin crie e edite exercícios globais pelos repositórios, na memória e em SQL.

**Files:**
- Modify: `src/data/sql/schema-def.ts`, `src/data/repositories/types.ts`
- Modify: `src/data/memory/store.ts`, `src/data/memory/index.ts`, `src/data/memory/profile.ts`, `src/data/memory/exercises.ts`
- Modify: `src/data/sql/profile.ts`, `src/data/sql/exercises.ts`, `src/data/sql/testing/node-sqlite.ts`
- Create: `src/data/repositories/contract/admin-catalog-contract.ts`
- Test: `src/data/memory/__tests__/admin-catalog.test.ts`, `src/data/sql/__tests__/admin-catalog.test.ts`

**Acceptance Criteria:**
- [ ] `profiles` ganha a coluna `role` em `schema-def`, e o teste de paridade com o servidor continua passando.
- [ ] `profile.role()` devolve `'user'` sem linha de perfil ou com papel desconhecido, e `'admin'` quando o perfil é de admin.
- [ ] `exercises.create(input, { catalog: true })` cria um exercício com `userId: null` se o usuário for admin, e rejeita se não for.
- [ ] O admin edita exercícios globais com `update`. O usuário comum continua sendo rejeitado. Arquivar um exercício global segue proibido para todos.
- [ ] O contrato passa na memória e no SQL, e as suítes existentes continuam verdes.

**Verify:** `npx jest src/data && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Tipos**

Em `src/data/repositories/types.ts`:

1. Antes de `export interface Profile`:
   ```ts
   export type UserRole = 'user' | 'admin';
   ```
2. Em `interface ProfileRepo`, depois de `update`:
   ```ts
     /** Papel do usuário, vindo do perfil sincronizado (`'user'` sem linha). Só o servidor o altera. */
     role(): Promise<UserRole>;
   ```
3. Em `interface ExerciseRepo`, troque a assinatura de `create` por:
   ```ts
     create(input: NewExercise, opts?: { catalog?: boolean }): Promise<Exercise>;
   ```
   No comentário de `create`, acrescente: "`catalog: true` cria no catálogo global (`userId: null`) e exige papel admin; caso contrário, rejeita."
4. No comentário de `update`, troque "(o Plano 6 estende ao admin no catálogo)" por "O admin também edita exercícios do catálogo global."
5. Troque `ReposFactory` por:
   ```ts
   export type ReposFactory = (opts: { userId: string; seedExercises: Exercise[]; role?: UserRole }) => Promise<Repos>;
   ```

Em `src/data/sql/schema-def.ts`, na tabela `profiles` de `TABLES`, acrescente `role: 'text'`.

- [ ] **Step 2: Contrato e testes (falham)**

`src/data/repositories/contract/admin-catalog-contract.ts`:

```ts
import type { NewExercise, Repos, ReposFactory } from '../types';
import { BENCH_ID, SEED_EXERCISES, USER_ID } from './fixtures';

const NOVO: NewExercise = { name: 'Agachamento hack', trackingType: 'weight_reps', primaryMuscle: 'quadriceps', secondaryMuscles: [], equipment: 'maquina' };

export function describeAdminCatalogContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — catálogo do admin`, () => {
    describe('usuário comum', () => {
      let repos: Repos;
      beforeEach(async () => {
        repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
      });

      it('tem papel user', async () => {
        expect(await repos.profile.role()).toBe('user');
      });

      it('não cria nem edita no catálogo', async () => {
        await expect(repos.exercises.create(NOVO, { catalog: true })).rejects.toThrow();
        await expect(repos.exercises.update(BENCH_ID, { name: 'x' })).rejects.toThrow();
        expect((await repos.exercises.get(BENCH_ID))?.name).toBe('Supino reto (barra)');
      });
    });

    describe('admin', () => {
      let repos: Repos;
      beforeEach(async () => {
        repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, role: 'admin' });
      });

      it('tem papel admin', async () => {
        expect(await repos.profile.role()).toBe('admin');
      });

      it('cria exercício global', async () => {
        const created = await repos.exercises.create(NOVO, { catalog: true });
        expect(created.userId).toBeNull();
        expect(await repos.exercises.get(created.id)).toEqual(created);
      });

      it('edita exercício global, mas não arquiva', async () => {
        await repos.exercises.update(BENCH_ID, { equipment: 'smith' });
        expect((await repos.exercises.get(BENCH_ID))?.equipment).toBe('smith');
        await expect(repos.exercises.archive(BENCH_ID)).rejects.toThrow();
      });

      it('sem catalog continua criando exercício próprio', async () => {
        expect((await repos.exercises.create(NOVO)).userId).toBe(USER_ID);
      });
    });
  });
}
```

`src/data/memory/__tests__/admin-catalog.test.ts`:

```ts
import { createMemoryRepos } from '@/data/memory';
import { describeAdminCatalogContract } from '@/data/repositories/contract/admin-catalog-contract';

describeAdminCatalogContract('memória', async ({ userId, seedExercises, role }) => createMemoryRepos({ userId, seedExercises, role }));
```

`src/data/sql/__tests__/admin-catalog.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises, seedRole } from '@/data/sql/testing/node-sqlite';
import { describeAdminCatalogContract } from '@/data/repositories/contract/admin-catalog-contract';

describeAdminCatalogContract('sql', async ({ userId, seedExercises: seed, role }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  if (role) await seedRole(db, userId, role);
  return createSqlRepos({ db, userId });
});
```

Run: `npx jest src/data` → Expected: FAIL

- [ ] **Step 3: Memória**

Em `src/data/memory/store.ts`, importe `UserRole` de `../repositories/types` e acrescente à interface `MemoryStore` o campo `role?: UserRole;`.

Em `src/data/memory/index.ts`, acrescente `role?: UserRole;` a `MemoryReposOptions`, importando o tipo, e `role: opts.role,` ao objeto `store`.

Em `src/data/memory/profile.ts`, acrescente ao objeto devolvido:

```ts
    async role() {
      return store.role === 'admin' ? 'admin' : 'user';
    },
```

Em `src/data/memory/exercises.ts`:

1. Troque `async create(input: NewExercise) {` por `async create(input: NewExercise, opts: { catalog?: boolean } = {}) {`. Logo no início do corpo, acrescente:
   ```ts
      if (opts.catalog && store.role !== 'admin') throw new Error('Apenas o admin cria exercícios do catálogo');
   ```
   No objeto criado, troque `userId: store.userId,` por `userId: opts.catalog ? null : store.userId,`.
2. Em `update`, troque `if (found.userId === null) throw new Error('Exercícios do catálogo não podem ser editados');` por:
   ```ts
      if (found.userId === null && store.role !== 'admin') throw new Error('Exercícios do catálogo não podem ser editados');
   ```

- [ ] **Step 4: SQL**

Em `src/data/sql/testing/node-sqlite.ts`, acrescente:

```ts
/** Define o papel do usuário como se tivesse vindo do sync (o app nunca escreve `role`). */
export async function seedRole(db: SqlDb, userId: string, role: 'user' | 'admin'): Promise<void> {
  await db.execute('INSERT INTO profiles (id, role) VALUES (?, ?)', [userId, role]);
}
```

Em `src/data/sql/profile.ts`, acrescente ao objeto devolvido:

```ts
    async role() {
      const row = await db.getOptional<{ role: string | null }>('SELECT role FROM profiles WHERE id = ?', [userId]);
      return row?.role === 'admin' ? 'admin' : 'user';
    },
```

Em `src/data/sql/exercises.ts`:

1. Dentro de `sqlExerciseRepo`, antes do `return`, acrescente:
   ```ts
  const isAdmin = async () =>
    (await db.getOptional<{ role: string | null }>('SELECT role FROM profiles WHERE id = ?', [userId]))?.role === 'admin';
   ```
2. Troque `async create(input: NewExercise) {` por `async create(input: NewExercise, opts: { catalog?: boolean } = {}) {`. No início do corpo, acrescente:
   ```ts
      if (opts.catalog && !(await isAdmin())) throw new Error('Apenas o admin cria exercícios do catálogo');
      const owner = opts.catalog ? null : userId;
   ```
   No objeto criado, troque `userId,` por `userId: owner,`. No `INSERT`, troque o segundo parâmetro, `userId`, por `owner`.
3. Em `update`:
   - troque `if (row.user_id === null) throw new Error('Exercícios do catálogo não podem ser editados');` por `if (row.user_id === null && !(await isAdmin())) throw new Error('Exercícios do catálogo não podem ser editados');`;
   - troque o `WHERE` do `UPDATE`, de `WHERE id = ? AND user_id = ?` com `[...params, id, userId]`, por `WHERE id = ? AND (user_id = ? OR user_id IS NULL)` com os mesmos parâmetros.

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS, sem erros. O `schema-parity.test.ts` precisa continuar passando, porque a coluna `role` existe no servidor desde a Task 0.

- [ ] **Step 5: Commit**

```bash
git add src/data/sql/schema-def.ts src/data/repositories/types.ts src/data/repositories/contract/admin-catalog-contract.ts src/data/memory/store.ts src/data/memory/index.ts src/data/memory/profile.ts src/data/memory/exercises.ts src/data/sql/profile.ts src/data/sql/exercises.ts src/data/sql/testing/node-sqlite.ts src/data/memory/__tests__/admin-catalog.test.ts src/data/sql/__tests__/admin-catalog.test.ts
git commit -m "feat(data): papel do usuário e catálogo editável pelo admin

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: API online de convites e sugestões

**Goal:** Criar a interface `OnlineApi`, com a implementação sobre o Supabase, uma versão falsa em memória para os testes e um contexto React. Também gerar o código e o link do convite.

**Files:**
- Create: `src/services/online-api.ts`, `src/services/OnlineApiContext.tsx`, `src/testing/fake-online-api.ts`
- Modify: `src/testing/render.tsx`, `app/(app)/_layout.tsx`
- Test: `src/services/__tests__/online-api.test.ts`

**Acceptance Criteria:**
- [ ] `newInviteCode(random)` devolve um código `XXXX-XXXX` em maiúsculas, e `inviteLink(code, origin)` monta `${origin}/sign-in?invite=CODE`.
- [ ] `toInvite` e `toSuggestion` convertem as linhas do Postgres. `inviteStatus` devolve `ativo`, `usado`, `expirado` ou `revogado`.
- [ ] `createFakeOnlineApi()` implementa a interface inteira em memória: aprova criando o id, recusa e devolve a sugestão mais recente por exercício.
- [ ] `useOnlineApi()` lê o contexto. O layout `(app)` fornece `supabaseOnlineApi(supabase)`, e `renderWithData` aceita `online` (padrão: um fake novo).

**Verify:** `npx jest src/services && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/services/__tests__/online-api.test.ts`:

```ts
import { inviteLink, inviteStatus, newInviteCode, toInvite, toSuggestion } from '@/services/online-api';
import { createFakeOnlineApi } from '@/testing/fake-online-api';

describe('convites', () => {
  it('gera código e link', () => {
    expect(newInviteCode(() => '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d')).toBe('0A1B-2C3D');
    expect(newInviteCode()).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(inviteLink('0A1B-2C3D', 'https://app.exemplo')).toBe('https://app.exemplo/sign-in?invite=0A1B-2C3D');
  });

  it('converte linha e calcula status', () => {
    const invite = toInvite({ code: 'ABCD-1234', note: 'x', created_at: '2026-11-29 10:00:00+00', expires_at: '2026-12-06 10:00:00+00', used_at: null, revoked_at: null });
    expect(invite).toEqual({ code: 'ABCD-1234', note: 'x', createdAt: '2026-11-29T10:00:00.000Z', expiresAt: '2026-12-06T10:00:00.000Z', usedAt: null, revokedAt: null });
    const now = new Date('2026-12-01T00:00:00.000Z');
    expect(inviteStatus(invite, now)).toBe('ativo');
    expect(inviteStatus({ ...invite, usedAt: '2026-11-30T00:00:00.000Z' }, now)).toBe('usado');
    expect(inviteStatus({ ...invite, revokedAt: '2026-11-30T00:00:00.000Z' }, now)).toBe('revogado');
    expect(inviteStatus(invite, new Date('2026-12-07T00:00:00.000Z'))).toBe('expirado');
  });
});

describe('sugestões', () => {
  it('converte linha', () => {
    expect(toSuggestion({
      id: 's1', user_id: 'u', exercise_id: 'e1', name: 'Remada', tracking_type: 'weight_reps', primary_muscle: 'costas',
      secondary_muscles: ['biceps'], equipment: 'barra', comment: 'c', status: 'pending', review_note: '', created_at: '2026-11-29T10:00:00Z', created_exercise_id: null,
    })).toEqual({
      id: 's1', userId: 'u', exerciseId: 'e1', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas',
      secondaryMuscles: ['biceps'], equipment: 'barra', comment: 'c', status: 'pending', reviewNote: '', createdAt: '2026-11-29T10:00:00.000Z', createdExerciseId: null,
    });
  });

  it('fake: enviar, listar, aprovar e recusar', async () => {
    const api = createFakeOnlineApi();
    await api.submitSuggestion({ exerciseId: 'e1', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra', comment: '' });
    const [pending] = await api.listSuggestions('pending');
    expect((await api.mySuggestionFor('e1'))?.status).toBe('pending');
    const created = await api.approveSuggestion(pending.id, 'Remada Pendlay');
    expect(created).toBeTruthy();
    expect((await api.mySuggestionFor('e1'))?.status).toBe('approved');
    await api.submitSuggestion({ exerciseId: null, name: 'X', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum', comment: '' });
    const [other] = await api.listSuggestions('pending');
    await api.rejectSuggestion(other.id, 'duplicado');
    expect((await api.listSuggestions('rejected'))[0].reviewNote).toBe('duplicado');
  });
});
```

Run: `npx jest src/services/__tests__/online-api.test.ts` → Expected: FAIL

- [ ] **Step 2: Implementar a API**

`src/services/online-api.ts`:

```ts
import type { SupabaseClient } from '@supabase/supabase-js';
import { toCanonicalIso, toCanonicalIsoOrNull } from '@/data/sql/timestamps';
import type { TrackingType } from '@/domain/types';
import { appNewId } from './ids';

export interface Invite {
  code: string;
  note: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}

export type InviteStatus = 'ativo' | 'usado' | 'expirado' | 'revogado';
export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

export interface SuggestionFields {
  name: string;
  trackingType: TrackingType;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
}

export interface NewSuggestion extends SuggestionFields {
  exerciseId: string | null;
  comment: string;
}

export interface Suggestion extends NewSuggestion {
  id: string;
  userId: string;
  status: SuggestionStatus;
  reviewNote: string;
  createdAt: string;
  createdExerciseId: string | null;
}

/** Dados que não sincronizam (spec §13): lidos e gravados direto no Supabase, só com internet. */
export interface OnlineApi {
  listInvites(): Promise<Invite[]>;
  createInvite(input: { code: string; expiresAt: string; note: string }): Promise<void>;
  revokeInvite(code: string): Promise<void>;
  submitSuggestion(input: NewSuggestion): Promise<void>;
  /** Sugestão mais recente do usuário para o exercício, ou `null`. */
  mySuggestionFor(exerciseId: string): Promise<Suggestion | null>;
  listSuggestions(status: SuggestionStatus): Promise<Suggestion[]>;
  /** Cria o exercício global e devolve o id. `name` vazio mantém o sugerido. */
  approveSuggestion(id: string, name: string): Promise<string>;
  rejectSuggestion(id: string, note: string): Promise<void>;
}

/** Código `XXXX-XXXX` a partir de um UUID aleatório (hex em maiúsculas). */
export function newInviteCode(random: () => string = appNewId): string {
  const hex = random().replace(/-/g, '').toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function inviteLink(code: string, origin: string): string {
  return `${origin.replace(/\/$/, '')}/sign-in?invite=${code}`;
}

export function inviteStatus(invite: Invite, now: Date): InviteStatus {
  if (invite.revokedAt) return 'revogado';
  if (invite.usedAt) return 'usado';
  return new Date(invite.expiresAt).getTime() <= now.getTime() ? 'expirado' : 'ativo';
}

interface InviteRowIn {
  code: string; note: string; created_at: string; expires_at: string; used_at: string | null; revoked_at: string | null;
}

export const toInvite = (r: InviteRowIn): Invite => ({
  code: r.code,
  note: r.note ?? '',
  createdAt: toCanonicalIso(r.created_at),
  expiresAt: toCanonicalIso(r.expires_at),
  usedAt: toCanonicalIsoOrNull(r.used_at),
  revokedAt: toCanonicalIsoOrNull(r.revoked_at),
});

interface SuggestionRowIn {
  id: string; user_id: string; exercise_id: string | null; name: string; tracking_type: string; primary_muscle: string;
  secondary_muscles: string[] | null; equipment: string; comment: string; status: string; review_note: string;
  created_at: string; created_exercise_id: string | null;
}

export const toSuggestion = (r: SuggestionRowIn): Suggestion => ({
  id: r.id,
  userId: r.user_id,
  exerciseId: r.exercise_id,
  name: r.name,
  trackingType: r.tracking_type as TrackingType,
  primaryMuscle: r.primary_muscle,
  secondaryMuscles: r.secondary_muscles ?? [],
  equipment: r.equipment,
  comment: r.comment ?? '',
  status: r.status as SuggestionStatus,
  reviewNote: r.review_note ?? '',
  createdAt: toCanonicalIso(r.created_at),
  createdExerciseId: r.created_exercise_id,
});

const check = (error: { message: string; code?: string } | null) => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
};

export function supabaseOnlineApi(client: SupabaseClient): OnlineApi {
  return {
    async listInvites() {
      const { data, error } = await client.from('invites').select('*').order('created_at', { ascending: false });
      check(error);
      return (data ?? []).map(toInvite);
    },
    async createInvite({ code, expiresAt, note }) {
      check((await client.from('invites').insert({ code, expires_at: expiresAt, note })).error);
    },
    async revokeInvite(code) {
      check((await client.from('invites').update({ revoked_at: new Date().toISOString() }).eq('code', code).is('used_at', null)).error);
    },
    async submitSuggestion(s) {
      check((await client.from('exercise_suggestions').insert({
        exercise_id: s.exerciseId, name: s.name, tracking_type: s.trackingType, primary_muscle: s.primaryMuscle,
        secondary_muscles: s.secondaryMuscles, equipment: s.equipment, comment: s.comment,
      })).error);
    },
    async mySuggestionFor(exerciseId) {
      const { data, error } = await client.from('exercise_suggestions').select('*').eq('exercise_id', exerciseId)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      check(error);
      return data ? toSuggestion(data) : null;
    },
    async listSuggestions(status) {
      const { data, error } = await client.from('exercise_suggestions').select('*').eq('status', status).order('created_at', { ascending: true });
      check(error);
      return (data ?? []).map(toSuggestion);
    },
    async approveSuggestion(id, name) {
      const { data, error } = await client.rpc('approve_suggestion', { p_id: id, p_name: name });
      check(error);
      return data as string;
    },
    async rejectSuggestion(id, note) {
      check((await client.rpc('reject_suggestion', { p_id: id, p_note: note })).error);
    },
  };
}

/** Mensagem curta para falhas da API online (sem rede, nome duplicado…). */
export function onlineErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === '23505') return 'Já existe um exercício com esse nome no catálogo.';
  if (code === '42501') return 'Você não tem permissão para isso.';
  return 'Não foi possível concluir. Verifique a conexão e tente de novo.';
}
```

- [ ] **Step 3: Fake, contexto e helpers de teste**

`src/testing/fake-online-api.ts`:

```ts
import type { Invite, NewSuggestion, OnlineApi, Suggestion, SuggestionStatus } from '@/services/online-api';

export interface FakeOnlineApi extends OnlineApi {
  invites: Invite[];
  suggestions: Suggestion[];
  /** Próximas chamadas falham com este erro (simula sem rede). */
  failWith: Error | null;
}

export function createFakeOnlineApi(now: () => Date = () => new Date()): FakeOnlineApi {
  let seq = 0;
  const api: FakeOnlineApi = {
    invites: [],
    suggestions: [],
    failWith: null,
    async listInvites() {
      if (api.failWith) throw api.failWith;
      return [...api.invites].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },
    async createInvite({ code, expiresAt, note }) {
      if (api.failWith) throw api.failWith;
      api.invites.push({ code, note, createdAt: now().toISOString(), expiresAt, usedAt: null, revokedAt: null });
    },
    async revokeInvite(code) {
      if (api.failWith) throw api.failWith;
      const found = api.invites.find((i) => i.code === code && i.usedAt === null);
      if (found) found.revokedAt = now().toISOString();
    },
    async submitSuggestion(s: NewSuggestion) {
      if (api.failWith) throw api.failWith;
      api.suggestions.push({ ...s, id: `sug-${++seq}`, userId: 'me', status: 'pending', reviewNote: '', createdAt: new Date(now().getTime() + seq).toISOString(), createdExerciseId: null });
    },
    async mySuggestionFor(exerciseId) {
      if (api.failWith) throw api.failWith;
      const mine = api.suggestions.filter((s) => s.exerciseId === exerciseId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return mine[0] ?? null;
    },
    async listSuggestions(status: SuggestionStatus) {
      if (api.failWith) throw api.failWith;
      return api.suggestions.filter((s) => s.status === status);
    },
    async approveSuggestion(id, name) {
      if (api.failWith) throw api.failWith;
      const s = api.suggestions.find((x) => x.id === id && x.status === 'pending');
      if (!s) throw new Error('Sugestão já revisada');
      s.status = 'approved';
      s.createdExerciseId = `global-${id}`;
      if (name.trim()) s.name = name.trim();
      return s.createdExerciseId;
    },
    async rejectSuggestion(id, note) {
      if (api.failWith) throw api.failWith;
      const s = api.suggestions.find((x) => x.id === id && x.status === 'pending');
      if (!s) throw new Error('Sugestão já revisada');
      s.status = 'rejected';
      s.reviewNote = note;
    },
  };
  return api;
}
```

`src/services/OnlineApiContext.tsx`:

```tsx
import { createContext, useContext } from 'react';
import type { OnlineApi } from './online-api';

export const OnlineApiContext = createContext<OnlineApi | null>(null);

export function useOnlineApi(): OnlineApi {
  const api = useContext(OnlineApiContext);
  if (!api) throw new Error('useOnlineApi fora de OnlineApiContext');
  return api;
}
```

Em `src/testing/render.tsx`:
1. Importe `OnlineApiContext` de `@/services/OnlineApiContext`, o tipo `OnlineApi` de `@/services/online-api` e `createFakeOnlineApi` de `./fake-online-api`.
2. Acrescente `online?: OnlineApi;` a `TestProvidersProps`. Em `TestProviders`, desestruture `online` e envolva o conteúdo do `RestNotifierContext.Provider` com `<OnlineApiContext.Provider value={online ?? createFakeOnlineApi()}>…</OnlineApiContext.Provider>`.
3. Em `renderWithData`, aceite `online?: OnlineApi` nas `opts`. Crie `const online = opts.online ?? createFakeOnlineApi();`, passe-o a `TestProviders` e devolva-o: `return { ...view, repos, online };`.

Em `app/(app)/_layout.tsx`:
1. Importe `OnlineApiContext` de `@/services/OnlineApiContext`, `supabaseOnlineApi` de `@/services/online-api`, `supabase` de `@/services/supabase` e `useMemo` de `react`.
2. Antes do `if (!user) return null;`, crie `const online = useMemo(() => supabaseOnlineApi(supabase), []);`. Os hooks vêm antes do `return` condicional.
3. Envolva o `<RestNotifierProvider>` com `<OnlineApiContext.Provider value={online}>…</OnlineApiContext.Provider>`.

Run: `npx jest src/services && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/services/online-api.ts src/services/OnlineApiContext.tsx src/services/__tests__/online-api.test.ts src/testing/fake-online-api.ts src/testing/render.tsx "app/(app)/_layout.tsx"
git commit -m "feat(online): API de convites e sugestões sobre Supabase, com fake e contexto

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Cadastro com convite

**Goal:** A tela de login passa a aceitar um código de convite, inclusive vindo do link `?invite=`. O código é obrigatório para criar conta e vai para o Supabase em `user_metadata.invite_code`.

**Files:**
- Modify: `src/services/auth-rules.ts`, `src/services/auth.ts`, `app/sign-in.tsx`
- Test: `src/services/__tests__/auth.test.ts` (acrescentar)

**Acceptance Criteria:**
- [ ] `normalizeInviteCode` apara as pontas e coloca em maiúsculas. `validateInviteCode` aceita `XXXX-XXXX` e, para qualquer outra coisa, devolve `'Informe um código de convite válido (ex.: AB12-CD34)'`.
- [ ] `authErrorMessage('Convite inválido ou expirado')` devolve `'Convite inválido, já usado ou expirado'`.
- [ ] `signUp(email, senha, código)` envia `options.data.invite_code` normalizado.
- [ ] A tela tem o campo "Código de convite", preenchido por `?invite=` quando houver. "Criar conta" valida o código antes de chamar o servidor, e "Entrar" ignora o campo.

**Verify:** `npx jest src/services && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

Acrescente a `src/services/__tests__/auth.test.ts`:

```ts
import { normalizeInviteCode, validateInviteCode } from '@/services/auth-rules';

describe('convite', () => {
  it('normaliza e valida', () => {
    expect(normalizeInviteCode('  ab12-cd34 ')).toBe('AB12-CD34');
    expect(validateInviteCode('ab12-cd34')).toBeNull();
    expect(validateInviteCode('')).toBe('Informe um código de convite válido (ex.: AB12-CD34)');
    expect(validateInviteCode('AB12CD34')).toBe('Informe um código de convite válido (ex.: AB12-CD34)');
  });

  it('traduz a recusa do hook', () => {
    expect(authErrorMessage('Convite inválido ou expirado')).toBe('Convite inválido, já usado ou expirado');
  });
});
```

Se `authErrorMessage` ainda não estiver importado no arquivo, acrescente-o ao import de `@/services/auth-rules`.

Run: `npx jest src/services/__tests__/auth.test.ts` → Expected: FAIL

- [ ] **Step 2: Regras e serviço**

Em `src/services/auth-rules.ts`:
1. Acrescente ao objeto `MESSAGES` a entrada `'Convite inválido ou expirado': 'Convite inválido, já usado ou expirado',`.
2. Acrescente as funções:
   ```ts
   const INVITE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

   export function normalizeInviteCode(code: string): string {
     return code.trim().toUpperCase();
   }

   export function validateInviteCode(code: string): string | null {
     return INVITE.test(normalizeInviteCode(code)) ? null : 'Informe um código de convite válido (ex.: AB12-CD34)';
   }
   ```

Em `src/services/auth.ts`, troque `signUp` por:

```ts
export async function signUp(email: string, password: string, inviteCode: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signUp({
    email: email.trim(),
    password,
    options: { data: { invite_code: normalizeInviteCode(inviteCode) } },
  });
  return result(error);
}
```

Importe `normalizeInviteCode` de `./auth-rules`.

- [ ] **Step 3: Tela**

Em `app/sign-in.tsx`:
1. Importe `useLocalSearchParams` de `expo-router` e `validateInviteCode` de `@/services/auth-rules`.
2. No componente, acrescente:
   ```tsx
     const params = useLocalSearchParams<{ invite?: string }>();
     const [invite, setInvite] = useState(typeof params.invite === 'string' ? params.invite : '');
   ```
3. Em `submit`, logo depois da validação de email e senha, acrescente:
   ```tsx
       if (mode === 'signUp') {
         const inviteError = validateInviteCode(invite);
         if (inviteError) {
           setMessage(inviteError);
           return;
         }
       }
   ```
   e troque `await signUp(email, password)` por `await signUp(email, password, invite)`.
4. Depois do campo de senha, acrescente:
   ```tsx
      <TextInput
        style={styles.input}
        placeholder="Código de convite (para criar conta)"
        placeholderTextColor={colors.textFaint}
        autoCapitalize="characters"
        value={invite}
        onChangeText={setInvite}
        accessibilityLabel="Código de convite"
      />
   ```

Run: `npx jest src/services && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/services/auth-rules.ts src/services/auth.ts src/services/__tests__/auth.test.ts app/sign-in.tsx
git commit -m "feat(auth): cadastro exige código de convite

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Catálogo, promover e sugerir nas telas de exercício

**Goal:** Nas telas de exercício:
- o admin cria exercícios no catálogo e edita exercícios globais;
- o admin promove um exercício próprio ao catálogo;
- o usuário comum sugere um exercício personalizado e acompanha o status da sugestão.

**Files:**
- Create: `src/features/exercises/SuggestionSection.tsx`
- Modify: `src/features/exercises/NewExerciseView.tsx`, `src/features/exercises/ExerciseDetailView.tsx`, `app/(app)/exercise/edit/[id].tsx`
- Test: `src/features/exercises/__tests__/AdminCatalog.test.tsx`, `src/features/exercises/__tests__/SuggestionSection.test.tsx`

**Acceptance Criteria:**
- [ ] Ao criar um exercício, o admin vê o chip "No catálogo (para todos)". Selecionado, o exercício é criado com `userId: null`. Usuários comuns não veem o chip.
- [ ] No detalhe, "Editar exercício" aparece para exercícios próprios e, para o admin, também para os globais. A rota de edição aceita exercício global quando o usuário é admin.
- [ ] O admin vê "Promover ao catálogo" nos próprios exercícios personalizados. Depois de confirmar, o app cria a cópia global e mostra "Promovido ao catálogo.".
- [ ] O usuário comum vê, nos próprios personalizados:
  - "Sugerir para o catálogo", que abre um comentário opcional e envia com "Enviar sugestão";
  - depois disso, "Sugestão pendente", "Aprovada: já está no catálogo" ou "Recusada: {motivo}". Com a sugestão recusada, ele pode sugerir de novo.
- [ ] Se a sugestão falhar, aparece a mensagem de `onlineErrorMessage`.

**Verify:** `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/exercises/__tests__/AdminCatalog.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { BENCH_ID, GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { renderWithData, testRepos } from '@/testing/render';

const adminRepos = () => createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, role: 'admin' });

describe('catálogo do admin', () => {
  it('admin cria no catálogo', async () => {
    const repos = adminRepos();
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    await fireEvent.press(await screen.findByLabelText('No catálogo (para todos)'));
    await fireEvent.changeText(screen.getByLabelText('Nome do exercício'), 'Agachamento hack');
    await fireEvent.press(screen.getByLabelText('Tipo: Peso e repetições'));
    await fireEvent.press(screen.getByLabelText('Músculo principal: Quadríceps'));
    await fireEvent.press(screen.getByLabelText('Equipamento: Máquina'));
    await fireEvent.press(screen.getByText('Criar'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect((await repos.exercises.get(onCreated.mock.calls[0][0]))?.userId).toBeNull();
  });

  it('usuário comum não vê a opção de catálogo', async () => {
    await renderWithData(<NewExerciseView onCreated={jest.fn()} onCancel={jest.fn()} />);
    await screen.findByText('Novo exercício');
    expect(screen.queryByLabelText('No catálogo (para todos)')).toBeNull();
  });

  it('admin edita global e promove o próprio', async () => {
    const repos = adminRepos();
    const onEdit = jest.fn();
    const view = await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} onEdit={onEdit} />, { repos });
    await fireEvent.press(await screen.findByText('Editar exercício'));
    expect(onEdit).toHaveBeenCalledWith(BENCH_ID);
    view.unmount();

    const own = await repos.exercises.create({ name: 'Meu hack', trackingType: 'weight_reps', primaryMuscle: 'quadriceps', secondaryMuscles: [], equipment: 'maquina' });
    await renderWithData(<ExerciseDetailView exerciseId={own.id} onClose={jest.fn()} onEdit={jest.fn()} />, { repos });
    await fireEvent.press(await screen.findByText('Promover ao catálogo'));
    await fireEvent.press(screen.getByText('Promover'));
    expect(await screen.findByText('Promovido ao catálogo.')).toBeTruthy();
    const globals = (await repos.exercises.list({ query: 'Meu hack' })).filter((e) => e.userId === null);
    expect(globals).toHaveLength(1);
  });

  it('usuário comum não edita global', async () => {
    await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} onEdit={jest.fn()} />, { repos: testRepos() });
    await screen.findByText('Supino reto (barra)');
    expect(screen.queryByText('Editar exercício')).toBeNull();
  });
});
```

`src/features/exercises/__tests__/SuggestionSection.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SuggestionSection } from '@/features/exercises/SuggestionSection';
import type { Exercise } from '@/domain/types';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const own: Exercise = { id: 'e1', userId: 'u', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra', archivedAt: null };

describe('SuggestionSection', () => {
  it('envia sugestão com comentário e mostra pendente', async () => {
    const online = createFakeOnlineApi();
    await renderWithData(<SuggestionSection exercise={own} />, { online });
    await fireEvent.press(await screen.findByText('Sugerir para o catálogo'));
    await fireEvent.changeText(screen.getByLabelText('Comentário da sugestão'), 'faço toda semana');
    await fireEvent.press(screen.getByText('Enviar sugestão'));
    expect(await screen.findByText('Sugestão pendente')).toBeTruthy();
    expect(online.suggestions[0]).toMatchObject({ exerciseId: 'e1', name: 'Remada', comment: 'faço toda semana', secondaryMuscles: ['biceps'] });
  });

  it('mostra recusada com motivo e permite sugerir de novo', async () => {
    const online = createFakeOnlineApi();
    await online.submitSuggestion({ exerciseId: 'e1', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra', comment: '' });
    await online.rejectSuggestion(online.suggestions[0].id, 'Já existe');
    await renderWithData(<SuggestionSection exercise={own} />, { online });
    expect(await screen.findByText('Recusada: Já existe')).toBeTruthy();
    expect(screen.getByText('Sugerir para o catálogo')).toBeTruthy();
  });

  it('mostra erro sem conexão', async () => {
    const online = createFakeOnlineApi();
    online.failWith = new Error('Failed to fetch');
    await renderWithData(<SuggestionSection exercise={own} />, { online });
    await waitFor(() => expect(screen.getByText('Não foi possível concluir. Verifique a conexão e tente de novo.')).toBeTruthy());
  });
});
```

Run: `npx jest src/features/exercises` → Expected: FAIL

- [ ] **Step 2: Seção de sugestão**

`src/features/exercises/SuggestionSection.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Exercise } from '@/domain/types';
import { onlineErrorMessage, type Suggestion } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

export function SuggestionSection({ exercise }: { exercise: Exercise }) {
  const api = useOnlineApi();
  const [current, setCurrent] = useState<Suggestion | null | undefined>(undefined);
  const [composing, setComposing] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setCurrent(await api.mySuggestionFor(exercise.id));
    } catch (e) {
      setError(onlineErrorMessage(e));
      setCurrent(null);
    }
  }, [api, exercise.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.submitSuggestion({
        exerciseId: exercise.id,
        name: exercise.name,
        trackingType: exercise.trackingType,
        primaryMuscle: exercise.primaryMuscle,
        secondaryMuscles: exercise.secondaryMuscles,
        equipment: exercise.equipment,
        comment: comment.trim(),
      });
      setComposing(false);
      setComment('');
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const status =
    current?.status === 'pending' ? 'Sugestão pendente'
      : current?.status === 'approved' ? 'Aprovada: já está no catálogo'
        : current?.status === 'rejected' ? `Recusada: ${current.reviewNote || 'sem motivo informado'}` : null;
  const canSuggest = current !== undefined && (current === null || current.status === 'rejected');

  return (
    <Card>
      <AppText variant="heading">Catálogo</AppText>
      {status ? <AppText tone={current?.status === 'approved' ? 'success' : 'muted'}>{status}</AppText> : null}
      {error ? <AppText tone="danger">{error}</AppText> : null}
      {composing ? (
        <View style={styles.compose}>
          <TextField label="Comentário (opcional)" accessibilityLabel="Comentário da sugestão" value={comment} onChangeText={setComment} multiline />
          <Button label="Enviar sugestão" onPress={() => void send()} loading={busy} />
          <Button label="Cancelar" variant="ghost" onPress={() => setComposing(false)} />
        </View>
      ) : canSuggest ? (
        <Button label="Sugerir para o catálogo" variant="secondary" icon="paper-plane-outline" onPress={() => setComposing(true)} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  compose: { gap: spacing.sm },
});
```

- [ ] **Step 3: Formulário com opção de catálogo**

Em `src/features/exercises/NewExerciseView.tsx`:
1. Crie `const role = useLiveQuery((r) => r.profile.role(), []).data;` e `const [catalog, setCatalog] = useState(false);`.
2. Na criação, troque `onCreated((await repos.exercises.create(fields)).id);` por `onCreated((await repos.exercises.create(fields, { catalog })).id);`.
3. Logo depois do `TextField` do nome, acrescente:
   ```tsx
      {!initial && role === 'admin' ? (
        <Chip label="No catálogo (para todos)" accessibilityLabel="No catálogo (para todos)" selected={catalog} onPress={() => setCatalog((c) => !c)} />
      ) : null}
   ```

- [ ] **Step 4: Detalhe com editar global, promover e sugerir**

Em `src/features/exercises/ExerciseDetailView.tsx`:
1. Importe `SuggestionSection` de `./SuggestionSection`.
2. Crie `const role = useLiveQuery((r) => r.profile.role(), []).data;`, `const [confirmPromote, setConfirmPromote] = useState(false);` e `const [promoted, setPromoted] = useState(false);`, junto aos outros hooks, antes de qualquer `return`.
3. Depois de `const { exercise, unit } = d;`, defina:
   ```tsx
  const isAdmin = role === 'admin';
  const own = exercise.userId !== null;
  const canEdit = exercise.archivedAt === null && (own || isAdmin);
  const promote = async () => {
    try {
      await repos.exercises.create(
        { name: exercise.name, trackingType: exercise.trackingType, primaryMuscle: exercise.primaryMuscle, secondaryMuscles: exercise.secondaryMuscles, equipment: exercise.equipment },
        { catalog: true },
      );
      setPromoted(true);
    } catch {
      setFailure('Não foi possível promover. Já existe um exercício com esse nome no catálogo?');
    }
  };
   ```
4. Troque o bloco atual
   ```tsx
      {exercise.userId !== null && exercise.archivedAt === null && (
        <>
          {onEdit ? <Button label="Editar exercício" … /> : null}
          <Button label="Arquivar exercício" … />
        </>
      )}
   ```
   por:
   ```tsx
      {canEdit && onEdit ? <Button label="Editar exercício" variant="secondary" icon="create-outline" onPress={() => onEdit(exercise.id)} /> : null}
      {own && exercise.archivedAt === null && !isAdmin ? <SuggestionSection exercise={exercise} /> : null}
      {own && exercise.archivedAt === null && isAdmin ? (
        promoted ? <AppText tone="success">Promovido ao catálogo.</AppText> : <Button label="Promover ao catálogo" variant="secondary" icon="globe-outline" onPress={() => setConfirmPromote(true)} />
      ) : null}
      {own && exercise.archivedAt === null ? (
        <Button label="Arquivar exercício" variant="danger" icon="archive-outline" onPress={() => setConfirmArchive(true)} />
      ) : null}
   ```
5. Depois do `ConfirmDialog` de arquivar, acrescente:
   ```tsx
      <ConfirmDialog
        visible={confirmPromote}
        title="Promover ao catálogo?"
        message="Uma cópia vira exercício do catálogo, para todos. O seu exercício e o histórico continuam como estão."
        confirmLabel="Promover"
        onConfirm={() => {
          setConfirmPromote(false);
          void promote();
        }}
        onCancel={() => setConfirmPromote(false)}
      />
   ```

Em `app/(app)/exercise/edit/[id].tsx`:
1. Crie `const role = useLiveQuery((r) => r.profile.role(), []).data;`.
2. Troque a condição `exercise.data === null || exercise.data.userId === null` por `exercise.data === null || (exercise.data.userId === null && role !== 'admin')`.

Run: `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros. Se testes existentes do detalhe dependiam da ordem dos botões, ajuste só as buscas por texto, não o comportamento.

- [ ] **Step 5: Commit**

```bash
git add src/features/exercises/SuggestionSection.tsx src/features/exercises/NewExerciseView.tsx src/features/exercises/ExerciseDetailView.tsx "app/(app)/exercise/edit/[id].tsx" src/features/exercises/__tests__/AdminCatalog.test.tsx src/features/exercises/__tests__/SuggestionSection.test.tsx
git commit -m "feat(exercicios): admin cria e edita no catálogo, promove; usuário sugere

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Tela de convites (admin) e seção Admin no Perfil

**Goal:** O admin gera convites com validade e observação, vê o status de cada um, copia o código ou o link e revoga os que ainda estão ativos. O Perfil ganha uma seção "Admin" com acesso a Convites e Sugestões.

**Files:**
- Create: `src/features/admin/AdminCard.tsx`, `src/features/admin/InvitesView.tsx`, `app/(app)/admin/invites.tsx`
- Modify: `app/(app)/(tabs)/profile.tsx`
- Test: `src/features/admin/__tests__/InvitesView.test.tsx`, `src/features/admin/__tests__/AdminCard.test.tsx`

**Acceptance Criteria:**
- [ ] O `AdminCard` só aparece para o admin e tem os botões "Convites" e "Sugestões".
- [ ] O `InvitesView` lista os convites com código, status (`Ativo até dd/mm`, `Usado`, `Expirado`, `Revogado`) e observação.
- [ ] "Gerar convite" usa a validade escolhida (7, 30 ou 90 dias) e a observação, e mostra o código novo, mais o link quando houver `origin`.
- [ ] "Revogar" aparece só nos convites ativos e pede confirmação.
- [ ] Sem conexão, aparece a mensagem de `onlineErrorMessage`.

**Verify:** `npx jest src/features/admin && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/admin/__tests__/AdminCard.test.tsx`:

```tsx
import { fireEvent, screen } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { AdminCard } from '@/features/admin/AdminCard';
import { renderWithData } from '@/testing/render';

describe('AdminCard', () => {
  it('só aparece para admin', async () => {
    const cb = { onInvites: jest.fn(), onSuggestions: jest.fn() };
    const view = await renderWithData(<AdminCard {...cb} />);
    expect(screen.queryByText('Convites')).toBeNull();
    view.unmount();
    await renderWithData(<AdminCard {...cb} />, { repos: createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, role: 'admin' }) });
    await fireEvent.press(await screen.findByText('Convites'));
    await fireEvent.press(screen.getByText('Sugestões'));
    expect(cb.onInvites).toHaveBeenCalled();
    expect(cb.onSuggestions).toHaveBeenCalled();
  });
});
```

`src/features/admin/__tests__/InvitesView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { InvitesView } from '@/features/admin/InvitesView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const NOW = new Date('2026-11-29T12:00:00.000Z');

describe('InvitesView', () => {
  it('gera, lista e revoga', async () => {
    const online = createFakeOnlineApi(() => NOW);
    await renderWithData(<InvitesView now={() => NOW} origin="https://app.exemplo" newCode={() => 'AB12-CD34'} />, { online });
    expect(await screen.findByText('Nenhum convite ainda')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Validade: 30 dias'));
    await fireEvent.changeText(screen.getByLabelText('Observação do convite'), 'João');
    await fireEvent.press(screen.getByText('Gerar convite'));
    expect(await screen.findByText('https://app.exemplo/sign-in?invite=AB12-CD34')).toBeTruthy();
    expect(online.invites[0]).toMatchObject({ code: 'AB12-CD34', note: 'João', expiresAt: '2026-12-29T12:00:00.000Z' });
    expect(screen.getByText(/Ativo até 29\/12/)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Revogar AB12-CD34'));
    await fireEvent.press(screen.getByText('Revogar'));
    await waitFor(() => expect(screen.getByText('Revogado')).toBeTruthy());
  });

  it('erro sem conexão', async () => {
    const online = createFakeOnlineApi(() => NOW);
    online.failWith = new Error('Failed to fetch');
    await renderWithData(<InvitesView now={() => NOW} origin={null} newCode={() => 'AB12-CD34'} />, { online });
    expect(await screen.findByText('Não foi possível concluir. Verifique a conexão e tente de novo.')).toBeTruthy();
  });
});
```

Run: `npx jest src/features/admin` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/admin/AdminCard.tsx`:

```tsx
import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AppText, Button, Card } from '@/ui/components';
import { spacing } from '@/ui/theme';

export function AdminCard({ onInvites, onSuggestions }: { onInvites: () => void; onSuggestions: () => void }) {
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  if (role !== 'admin') return null;
  return (
    <Card>
      <AppText variant="caption" tone="muted">Admin</AppText>
      <View style={styles.row}>
        <Button label="Convites" variant="secondary" icon="mail-outline" onPress={onInvites} />
        <Button label="Sugestões" variant="secondary" icon="bulb-outline" onPress={onSuggestions} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
```

`src/features/admin/InvitesView.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { inviteLink, inviteStatus, newInviteCode, onlineErrorMessage, type Invite } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, Chip, ConfirmDialog, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

const DAYS = [7, 30, 90];

export interface InvitesViewProps {
  onClose?: () => void;
  now?: () => Date;
  /** Origem para montar o link (web); `null` mostra só o código. */
  origin: string | null;
  newCode?: () => string;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

export function InvitesView({ onClose, now = () => new Date(), origin, newCode = () => newInviteCode() }: InvitesViewProps) {
  const api = useOnlineApi();
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [days, setDays] = useState(7);
  const [note, setNote] = useState('');
  const [created, setCreated] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setInvites(await api.listInvites());
    } catch (e) {
      setError(onlineErrorMessage(e));
      setInvites([]);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const code = newCode();
      const expiresAt = new Date(now().getTime() + days * 86_400_000).toISOString();
      await api.createInvite({ code, expiresAt, note: note.trim() });
      setCreated(code);
      setNote('');
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (code: string) => {
    try {
      await api.revokeInvite(code);
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    }
  };

  const label = (i: Invite) => {
    const s = inviteStatus(i, now());
    if (s === 'ativo') return `Ativo até ${shortDate(i.expiresAt)}`;
    return { usado: 'Usado', expirado: 'Expirado', revogado: 'Revogado' }[s];
  };

  const header = onClose ? (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading">Convites</AppText>
    </View>
  ) : undefined;

  return (
    <ScreenContainer header={header}>
      <Card>
        <AppText variant="heading">Novo convite</AppText>
        <View style={styles.chips}>
          {DAYS.map((d) => (
            <Chip key={d} label={`${d} dias`} accessibilityLabel={`Validade: ${d} dias`} selected={days === d} onPress={() => setDays(d)} />
          ))}
        </View>
        <TextField label="Observação" accessibilityLabel="Observação do convite" placeholder="Para quem é?" value={note} onChangeText={setNote} />
        <Button label="Gerar convite" icon="add" onPress={() => void generate()} loading={busy} />
        {created ? (
          <View style={styles.created}>
            <AppText variant="title" tabular selectable>{created}</AppText>
            {origin ? <AppText tone="primary" selectable>{inviteLink(created, origin)}</AppText> : null}
          </View>
        ) : null}
      </Card>

      {error ? <AppText tone="danger">{error}</AppText> : null}
      {invites !== null && invites.length === 0 && !error ? <EmptyState icon="mail-outline" title="Nenhum convite ainda" /> : null}
      {(invites ?? []).map((i) => (
        <Card key={i.code}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading" tabular selectable>{i.code}</AppText>
              <AppText tone="muted">{label(i)}</AppText>
              {i.note ? <AppText tone="faint">{i.note}</AppText> : null}
            </View>
            {inviteStatus(i, now()) === 'ativo' ? (
              <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Revogar ${i.code}`} onPress={() => setRevoking(i.code)} />
            ) : null}
          </View>
        </Card>
      ))}

      <ConfirmDialog
        visible={revoking !== null}
        title="Revogar convite?"
        message="Ele deixa de funcionar para novos cadastros."
        confirmLabel="Revogar"
        destructive
        onConfirm={() => {
          const code = revoking;
          setRevoking(null);
          if (code) void revoke(code);
        }}
        onCancel={() => setRevoking(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  created: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
```

O valor da Revogação no fake é `now().toISOString()`, e o `inviteStatus` dá prioridade a `revogado`. Por isso o teste encontra "Revogado".

`app/(app)/admin/invites.tsx`:

```tsx
import { useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import { InvitesView } from '@/features/admin/InvitesView';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function InvitesScreen() {
  const router = useRouter();
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const origin = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : null;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {role === 'admin' ? <InvitesView onClose={close} origin={origin} /> : <EmptyState icon="lock-closed-outline" title="Só para admin" actionLabel="Voltar" onAction={close} />}
    </SafeAreaView>
  );
}
```

Em `app/(app)/(tabs)/profile.tsx`:
1. Importe `useRouter` de `expo-router`, se ainda não estiver importado, e `AdminCard` de `@/features/admin/AdminCard`.
2. No componente, crie `const router = useRouter();`.
3. Logo depois do `PreferencesCard`, acrescente:
   ```tsx
      <View style={styles.spaced}>
        <AdminCard onInvites={() => router.push('/admin/invites')} onSuggestions={() => router.push('/admin/suggestions')} />
      </View>
   ```

A rota `/admin/suggestions` nasce na Task 8. Até lá, crie `app/(app)/admin/suggestions.tsx` como placeholder:

```tsx
import { EmptyState } from '@/ui/components';
export default function SuggestionsScreen() {
  return <EmptyState icon="bulb-outline" title="Em construção" />;
}
```

Run: `npx jest src/features/admin && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/features/admin/AdminCard.tsx src/features/admin/InvitesView.tsx src/features/admin/__tests__/InvitesView.test.tsx src/features/admin/__tests__/AdminCard.test.tsx "app/(app)/admin/invites.tsx" "app/(app)/admin/suggestions.tsx" "app/(app)/(tabs)/profile.tsx"
git commit -m "feat(admin): convites do beta e seção Admin no Perfil

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Tela de sugestões (admin)

**Goal:** O admin revisa as sugestões. Filtra por status, aprova ajustando o nome ou recusa informando o motivo.

**Files:**
- Create: `src/features/admin/SuggestionsView.tsx`
- Modify: `app/(app)/admin/suggestions.tsx` (substituir inteiro)
- Test: `src/features/admin/__tests__/SuggestionsView.test.tsx`

**Acceptance Criteria:**
- [ ] Os chips "Pendentes", "Aprovadas" e "Recusadas" filtram a lista. O padrão é "Pendentes".
- [ ] Cada cartão mostra nome, "Músculo · Equipamento · Tipo", o comentário e a data.
- [ ] Nas pendentes, o campo "Nome no catálogo" vem preenchido. "Aprovar" chama `approveSuggestion(id, nome)`. "Recusar" exige um motivo, digitado no campo "Motivo da recusa", e chama `rejectSuggestion`.
- [ ] Depois de cada ação, a lista é recarregada. Sem pendentes, aparece "Nenhuma sugestão pendente".
- [ ] Um erro de nome duplicado mostra "Já existe um exercício com esse nome no catálogo.".

**Verify:** `npx jest src/features/admin && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/admin/__tests__/SuggestionsView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SuggestionsView } from '@/features/admin/SuggestionsView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

async function withTwo() {
  const online = createFakeOnlineApi(() => new Date('2026-11-29T12:00:00.000Z'));
  await online.submitSuggestion({ exerciseId: 'e1', name: 'Remada pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra', comment: 'faço toda semana' });
  await online.submitSuggestion({ exerciseId: 'e2', name: 'Prancha 2', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum', comment: '' });
  return online;
}

describe('SuggestionsView', () => {
  it('aprova ajustando o nome', async () => {
    const online = await withTwo();
    await renderWithData(<SuggestionsView />, { online });
    expect(await screen.findByText('faço toda semana')).toBeTruthy();
    expect(screen.getByText('Costas · Barra · Peso e repetições')).toBeTruthy();
    const name = screen.getByLabelText('Nome no catálogo: Remada pendlay');
    await fireEvent.changeText(name, 'Remada Pendlay');
    await fireEvent.press(screen.getByLabelText('Aprovar Remada pendlay'));
    await waitFor(() => expect(online.suggestions[0].status).toBe('approved'));
    expect(online.suggestions[0].name).toBe('Remada Pendlay');
    await waitFor(() => expect(screen.queryByText('faço toda semana')).toBeNull());
  });

  it('recusa exige motivo', async () => {
    const online = await withTwo();
    await renderWithData(<SuggestionsView />, { online });
    await fireEvent.press(await screen.findByLabelText('Recusar Prancha 2'));
    expect(await screen.findByText('Informe o motivo da recusa.')).toBeTruthy();
    expect(online.suggestions[1].status).toBe('pending');
    await fireEvent.changeText(screen.getByLabelText('Motivo da recusa: Prancha 2'), 'Já existe Prancha');
    await fireEvent.press(screen.getByLabelText('Recusar Prancha 2'));
    await waitFor(() => expect(online.suggestions[1]).toMatchObject({ status: 'rejected', reviewNote: 'Já existe Prancha' }));
    await fireEvent.press(screen.getByText('Recusadas'));
    expect(await screen.findByText('Prancha 2')).toBeTruthy();
  });

  it('nome duplicado', async () => {
    const online = await withTwo();
    online.approveSuggestion = async () => {
      throw Object.assign(new Error('duplicate key'), { code: '23505' });
    };
    await renderWithData(<SuggestionsView />, { online });
    await fireEvent.press(await screen.findByLabelText('Aprovar Remada pendlay'));
    expect(await screen.findByText('Já existe um exercício com esse nome no catálogo.')).toBeTruthy();
  });
});
```

Run: `npx jest src/features/admin/__tests__/SuggestionsView.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/admin/SuggestionsView.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { equipmentLabel, muscleLabel, TRACKING_LABELS } from '@/features/exercises/labels';
import { historyDateLabel } from '@/features/history/history-data';
import { onlineErrorMessage, type Suggestion, type SuggestionStatus } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, Chip, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

const FILTERS: { status: SuggestionStatus; label: string; empty: string }[] = [
  { status: 'pending', label: 'Pendentes', empty: 'Nenhuma sugestão pendente' },
  { status: 'approved', label: 'Aprovadas', empty: 'Nenhuma sugestão aprovada' },
  { status: 'rejected', label: 'Recusadas', empty: 'Nenhuma sugestão recusada' },
];

export function SuggestionsView({ onClose }: { onClose?: () => void }) {
  const api = useOnlineApi();
  const [status, setStatus] = useState<SuggestionStatus>('pending');
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setItems(await api.listSuggestions(status));
    } catch (e) {
      setError(onlineErrorMessage(e));
      setItems([]);
    }
  }, [api, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, action: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await action();
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const reject = (s: Suggestion) => {
    const note = (notes[s.id] ?? '').trim();
    if (!note) {
      setError('Informe o motivo da recusa.');
      return;
    }
    void act(s.id, () => api.rejectSuggestion(s.id, note));
  };

  const header = onClose ? (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading">Sugestões</AppText>
    </View>
  ) : undefined;

  const filter = FILTERS.find((f) => f.status === status) ?? FILTERS[0];

  return (
    <ScreenContainer header={header}>
      <View style={styles.chips}>
        {FILTERS.map((f) => (
          <Chip key={f.status} label={f.label} selected={status === f.status} onPress={() => setStatus(f.status)} />
        ))}
      </View>
      {error ? <AppText tone="danger">{error}</AppText> : null}
      {items !== null && items.length === 0 ? <EmptyState icon="bulb-outline" title={filter.empty} /> : null}
      {(items ?? []).map((s) => (
        <Card key={s.id}>
          <AppText variant="heading">{s.name}</AppText>
          <AppText tone="muted">{`${muscleLabel(s.primaryMuscle)} · ${equipmentLabel(s.equipment)} · ${TRACKING_LABELS[s.trackingType]}`}</AppText>
          {s.comment ? <AppText>{s.comment}</AppText> : null}
          <AppText tone="faint">{historyDateLabel(s.createdAt)}</AppText>
          {s.status === 'rejected' && s.reviewNote ? <AppText tone="danger">{`Motivo: ${s.reviewNote}`}</AppText> : null}
          {s.status === 'pending' ? (
            <View style={styles.actions}>
              <TextField
                label="Nome no catálogo"
                accessibilityLabel={`Nome no catálogo: ${s.name}`}
                value={names[s.id] ?? s.name}
                onChangeText={(v) => setNames((n) => ({ ...n, [s.id]: v }))}
              />
              <Button label="Aprovar" accessibilityLabel={`Aprovar ${s.name}`} icon="checkmark" loading={busy === s.id} onPress={() => void act(s.id, () => api.approveSuggestion(s.id, (names[s.id] ?? s.name).trim()))} />
              <TextField
                label="Motivo da recusa"
                accessibilityLabel={`Motivo da recusa: ${s.name}`}
                value={notes[s.id] ?? ''}
                onChangeText={(v) => setNotes((n) => ({ ...n, [s.id]: v }))}
              />
              <Button label="Recusar" accessibilityLabel={`Recusar ${s.name}`} variant="danger" icon="close" onPress={() => reject(s)} />
            </View>
          ) : null}
        </Card>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { gap: spacing.sm },
});
```

O `Button` precisa aceitar `accessibilityLabel`, e já aceita (veja `ButtonProps`).

`app/(app)/admin/suggestions.tsx` (substituir inteiro):

```tsx
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import { SuggestionsView } from '@/features/admin/SuggestionsView';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function SuggestionsScreen() {
  const router = useRouter();
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {role === 'admin' ? <SuggestionsView onClose={close} /> : <EmptyState icon="lock-closed-outline" title="Só para admin" actionLabel="Voltar" onAction={close} />}
    </SafeAreaView>
  );
}
```

Run: `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/features/admin/SuggestionsView.tsx src/features/admin/__tests__/SuggestionsView.test.tsx "app/(app)/admin/suggestions.tsx"
git commit -m "feat(admin): revisão de sugestões do catálogo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: Implantação e verificação real (manual)

**Goal:** Aplicar as migrations na nuvem, tornar o seu usuário admin, ligar o hook e conferir tudo no Chrome ou no Opera.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] `npx supabase db push --remote` aplicou as três migrations.
- [ ] O usuário, pelo SQL Editor, se torna admin, e o Perfil passa a mostrar a seção "Admin".
- [ ] O hook "Before User Created" está ligado no dashboard. Um cadastro sem convite é recusado com "Convite inválido, já usado ou expirado".
- [ ] Um convite gerado no app permite cadastrar uma conta nova, em outro navegador ou numa janela anônima, e aparece como "Usado".
- [ ] Como admin:
  - criar um exercício "No catálogo" faz ele aparecer para a outra conta, depois do sync;
  - editar um exercício global funciona;
  - promover um exercício próprio funciona.
- [ ] Como usuário comum, na outra conta:
  - sugerir um exercício personalizado funciona;
  - como admin, aprovar a sugestão faz o exercício aparecer no catálogo para todos;
  - recusar mostra o motivo para quem sugeriu.

**Verify:** Manual. Registrar o resultado nas notas, na seção "Resultado da verificação do Plano 6".

**Steps:**

- [ ] **Step 1:** `npx.cmd supabase db push --remote`. No PowerShell, use `npx.cmd`.
- [ ] **Step 2:** No SQL Editor do Supabase, rode o comando de `docs/setup.md` → "Virar admin", com o email da sua conta.
- [ ] **Step 3:** Ligue o hook em Authentication → Hooks, conforme o `docs/setup.md`.
- [ ] **Step 4:** Rode `npx expo start --web --clear` e percorra os critérios acima no Chrome ou no Opera.
- [ ] **Step 5:** Registre o resultado e commite:

```bash
git add docs/superpowers/plans/notas-para-plano-2.md
git commit -m "docs: Plano 6 verificado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Cobertura

| Spec §13 (Plano 6) | Onde |
|---|---|
| `profiles.role`, protegido, admin por SQL documentado | Tasks 0, 2 (docs), 3 |
| Admin cria e edita no catálogo, sem apagar | Tasks 0, 3, 6 |
| Promover personalizado (cópia) | Task 6 |
| Sugestões: enviar, status, aprovar com ajuste de nome, recusar com motivo | Tasks 1, 4, 6, 8 |
| Convites de uso único com validade, revogáveis, só o admin | Tasks 2, 4, 7 |
| Cadastro sem convite recusado no servidor (hook) | Tasks 2, 5 |
| Convites e sugestões online (não sincronizam) | Task 4 |
