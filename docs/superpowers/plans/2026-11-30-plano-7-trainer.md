# App de Treinos — Plano 7: Trainer

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o modo treinador (spec §13, Plano 7):
- `@usuário` único, definido no Perfil;
- vínculo treinador ↔ aluno por convite, aceito ou recusado pelo aluno e encerrado por qualquer um dos dois;
- rotinas vinculadas: o treinador cria e edita na conta do aluno, e o aluno usa sem editar;
- área do aluno para o treinador, com rotinas, histórico e progresso lidos online e mostrados pelas telas existentes em modo somente leitura.

**Architecture:**
- **Servidor:** duas migrations testadas com pgTAP.
  - Vínculos: `profiles.username`, tabela `coach_links`, `is_coach_of()` e as RPCs `set_username`, `coach_invite`, `coach_respond`, `coach_end` e `my_coach_links`.
  - Rotinas vinculadas: `routines.coach_id`, o RLS que impede o aluno de alterar as rotinas do treinador, policies de leitura para o treinador e as RPCs `coach_save_routine` / `coach_delete_routine`.
- **Cliente:**
  - O aluno recebe as rotinas vinculadas pelo sync normal (`routines WHERE user_id = me`). `RoutineRepo.coachOf(id)` diz se a rotina é do treinador.
  - O treinador nunca sincroniza dados do aluno. Ao abrir um aluno, a `OnlineApi` busca uma cópia online, que vira repositórios em memória num `DataContext` próprio, com `readOnly: true`. As telas existentes (histórico, detalhe do treino, detalhe do exercício, editor de rotina) funcionam sem mudança, a não ser pelo esconderijo dos botões de edição.
  - Salvar ou apagar uma rotina nessa área chama as RPCs do treinador.

**Tech Stack:** Supabase (Postgres 17, RLS, pgTAP), Expo SDK 58 + expo-router, TypeScript, `@supabase/supabase-js`, Jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §13.

---

## Contexto para quem executa

- **Onde:** branch `feat/plano-7-trainer` (criada a partir de `feat/plano-6-admin`), em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Typecheck:** `npx expo customize tsconfig.json && npx tsc --noEmit`. O `customize` regenera os tipos das rotas, então rode-o depois de criar rotas novas.
- **Testes JS:** `npx jest`. São 509 passando no início.
- **Testes SQL:**
  - Precisam do Docker Desktop. Use `export PATH="/c/Users/Gabriel/AppData/Local/Programs/DockerDesktop/resources/bin:$PATH"` se `docker` não for encontrado.
  - Rode `npx supabase start` (se não estiver rodando), depois `npx supabase db reset && npx supabase test db`.
  - Se o `start` falhar por imagem do PostgREST não encontrada, apague `supabase/.temp/rest-version` (ver `docs/setup.md`).
- **Padrão pgTAP:** igual ao de `supabase/tests/admin.test.sql`.
  - Usuários são criados em `auth.users (id, email)`; o trigger cria o perfil.
  - Troca de usuário com `set local role authenticated;` e `set local request.jwt.claims = '{"sub":"…","role":"authenticated"}';`.
  - `reset role;` volta ao superusuário.
- **Funções `security definer`** pertencem ao dono das tabelas e por isso ignoram o RLS. Toda checagem de permissão fica dentro delas.
- **Scripts de edição:** quando um passo pede trocas em arquivos existentes, prefira um script Python com `assert old in s` antes de cada `replace`. Escreva o script com a ferramenta Write; heredocs no Bash quebram com aspas.
- **Commits:** a mensagem termina com uma linha em branco e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Use `git add` com caminhos explícitos.

## Decisões de detalhe

- Não existe interruptor de "modo treinador": a aba **Trainer** aparece para todos.
- O `@usuário` tem de 3 a 20 caracteres de `[a-z0-9_]`, é único e é gravado online (RPC). O app lê o valor do perfil sincronizado.
- Um treinador pode ter vários alunos, e um aluno pode ter vários treinadores. Cada par só tem um vínculo (`unique`).
- **Recusar ou encerrar apaga o vínculo.** Ao encerrar, as rotinas do treinador ficam com o aluno, com `coach_id = null`, e passam a ser editáveis por ele.
- Nas rotinas do aluno, o treinador usa exercícios do catálogo ou personalizados do aluno.
- O aluno pode usar uma rotina vinculada (iniciar treino), mas não pode editá-la nem apagá-la. O cliente esconde a edição, e o servidor recusa.
- A área do aluno carrega tudo de uma vez ao abrir (treinos finalizados, rotinas e exercícios), paginando de 1000 em 1000 linhas. "Atualizar" recarrega a cópia.

## Estrutura de arquivos

```
supabase/migrations/20261130000000_coach_links.sql       username, coach_links, is_coach_of, RPCs de vínculo
supabase/migrations/20261130000100_coached_routines.sql  routines.coach_id, RLS, leitura do treinador, RPCs de rotina
supabase/tests/coach_links.test.sql, coached_routines.test.sql
src/data/sql/schema-def.ts                               + profiles.username, routines.coach_id
src/data/repositories/types.ts                           + ProfileRepo.username, RoutineRepo.coachOf, opções da factory
src/data/repositories/contract/coaching-contract.ts
src/data/memory/{store,index,profile,routines}.ts        seeds (rotinas, treinos, perfil) e coachOf
src/data/sql/{profile,routines}.ts
src/services/student-data.ts                             Linhas do Postgres → cópia do aluno
src/services/online-api.ts, src/testing/fake-online-api.ts   + username, vínculos, cópia do aluno, RPCs de rotina
src/features/trainer/username.ts, UsernameCard.tsx       @usuário no Perfil
src/features/home/{RoutineCard,WorkoutHome}.tsx          Rotina do treinador (sem editar)
app/(app)/routine/[id].tsx                               Bloqueia a edição de rotina do treinador
src/features/trainer/TrainerView.tsx, app/(app)/(tabs)/trainer.tsx, app/(app)/(tabs)/_layout.tsx
src/data/DataContext.tsx, src/testing/render.tsx         + readOnly
src/features/history/HistoryDetailView.tsx, src/features/exercises/ExerciseDetailView.tsx   Escondem a edição em readOnly
src/features/trainer/{StudentDataProvider,StudentView,student-home}.tsx/.ts
app/(app)/student/[studentId]/{_layout,index,history}.tsx, workout/[id].tsx, exercise/[id].tsx, routine/[id].tsx, routine/new.tsx
```

---

### Task 0: Vínculo treinador ↔ aluno no servidor

**Goal:** Criar o `@usuário` único e a tabela de vínculos, com as funções para convidar, responder, encerrar e listar.

**Files:**
- Create: `supabase/migrations/20261130000000_coach_links.sql`
- Test: `supabase/tests/coach_links.test.sql`

**Acceptance Criteria:**
- [ ] `set_username` grava o valor aparado e em minúsculas. Um valor fora de `^[a-z0-9_]{3,20}$` falha com 23514, e um valor repetido falha com 23505.
- [ ] `coach_invite('@usuário')` cria um vínculo pendente, sem diferenciar maiúsculas.
  - Usuário inexistente falha com P0002.
  - Convidar a si mesmo falha com 22023.
  - Convite repetido falha com 23505.
- [ ] Só o aluno responde (`coach_respond`): aceitar ativa o vínculo e recusar o apaga. Qualquer outro usuário recebe P0002.
- [ ] `is_coach_of(aluno)` só é verdadeiro com o vínculo ativo.
- [ ] `coach_end` apaga o vínculo e pode ser chamado pelo treinador ou pelo aluno.
- [ ] `my_coach_links()` devolve os vínculos do usuário com o `@usuário` e o nome da outra pessoa, e `i_am_coach`. Um terceiro não vê vínculos alheios.

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful.`

**Steps:**

- [ ] **Step 1: Teste (falha)**

`supabase/tests/coach_links.test.sql`:

```sql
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
```

Run: `npx supabase test db` → Expected: FAIL (função `set_username` inexistente)

- [ ] **Step 2: Migration**

`supabase/migrations/20261130000000_coach_links.sql`:

```sql
-- @usuário único, usado para convidar alunos (spec §13, Plano 7). Gravado online por set_username.
alter table public.profiles add column username text unique check (username ~ '^[a-z0-9_]{3,20}$');

create or replace function public.set_username(p_username text) returns void
language plpgsql set search_path = '' as $$
begin
  update public.profiles set username = lower(trim(p_username)) where id = (select auth.uid());
end $$;
revoke execute on function public.set_username(text) from public, anon;
grant execute on function public.set_username(text) to authenticated;

-- Vínculo treinador ↔ aluno. Online (não sincroniza). Recusar ou encerrar apaga a linha.
create table public.coach_links (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references auth.users (id) on delete cascade,
  student_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (coach_id, student_id),
  check (coach_id <> student_id)
);
create index coach_links_student_idx on public.coach_links (student_id);

alter table public.coach_links enable row level security;
create policy coach_links_select on public.coach_links for select to authenticated
  using (coach_id = (select auth.uid()) or student_id = (select auth.uid()));
-- Escrita só pelas funções abaixo.
grant select on public.coach_links to authenticated;
revoke all on public.coach_links from anon;

create or replace function public.is_coach_of(p_student uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.coach_links
    where coach_id = (select auth.uid()) and student_id = p_student and status = 'active');
$$;

create or replace function public.coach_invite(p_username text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_student uuid;
  v_id uuid;
begin
  select id into v_student from public.profiles where username = lower(trim(both '@ ' from p_username));
  if v_student is null then
    raise exception 'Usuário não encontrado' using errcode = 'P0002';
  end if;
  if v_student = (select auth.uid()) then
    raise exception 'Você não pode ser seu próprio aluno' using errcode = '22023';
  end if;
  insert into public.coach_links (coach_id, student_id) values ((select auth.uid()), v_student) returning id into v_id;
  return v_id;
end $$;

create or replace function public.coach_respond(p_link uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.coach_links set status = 'active', accepted_at = now()
     where id = p_link and student_id = (select auth.uid()) and status = 'pending';
  else
    delete from public.coach_links
     where id = p_link and student_id = (select auth.uid()) and status = 'pending';
  end if;
  if not found then
    raise exception 'Convite não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.coach_end(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.coach_links
   where id = p_link and (coach_id = (select auth.uid()) or student_id = (select auth.uid()));
  if not found then
    raise exception 'Vínculo não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.my_coach_links()
returns table (id uuid, coach_id uuid, student_id uuid, status text, created_at timestamptz,
               other_username text, other_display_name text, i_am_coach boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.coach_id, l.student_id, l.status, l.created_at, p.username, p.display_name,
         l.coach_id = (select auth.uid())
    from public.coach_links l
    join public.profiles p on p.id = case when l.coach_id = (select auth.uid()) then l.student_id else l.coach_id end
   where l.coach_id = (select auth.uid()) or l.student_id = (select auth.uid())
   order by l.created_at;
$$;

do $$
declare f text;
begin
  foreach f in array array['is_coach_of(uuid)', 'coach_invite(text)', 'coach_respond(uuid, boolean)', 'coach_end(uuid)', 'my_coach_links()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
```

Run: `npx supabase db reset && npx supabase test db` → Expected: `All tests successful.`

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261130000000_coach_links.sql supabase/tests/coach_links.test.sql
git commit -m "feat(db): @usuário e vínculo treinador-aluno

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Rotinas vinculadas no servidor

**Goal:** O treinador cria e edita rotinas na conta do aluno por RPC e lê os dados do aluno. O aluno não altera rotinas do treinador. Encerrar o vínculo devolve as rotinas ao aluno.

**Files:**
- Create: `supabase/migrations/20261130000100_coached_routines.sql`
- Test: `supabase/tests/coached_routines.test.sql`

**Acceptance Criteria:**
- [ ] `coach_save_routine(aluno, json)` cria ou substitui a rotina inteira, com `user_id = aluno` e `coach_id = treinador`.
  - Exige vínculo ativo; sem ele, falha com 42501.
  - Só substitui rotinas que o próprio treinador criou (42501).
  - Só aceita exercícios do catálogo ou personalizados do aluno (42501).
- [ ] `coach_delete_routine(id)` apaga uma rotina do treinador e é idempotente.
- [ ] O aluno lê a rotina vinculada, mas não consegue atualizá-la nem apagá-la: a operação não afeta nenhuma linha. Inserir séries nela falha com 42501, e criar uma rotina com `coach_id` também.
- [ ] O treinador com vínculo ativo lê rotinas, treinos, séries e exercícios personalizados do aluno. Um terceiro não lê.
- [ ] `coach_end` passa as rotinas do treinador para o aluno (`coach_id = null`).
- [ ] Os testes de RLS existentes continuam verdes.

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful.`

**Steps:**

- [ ] **Step 1: Teste (falha)**

`supabase/tests/coached_routines.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'coach@test.local'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'student@test.local'),
  ('cccccccc-3333-4333-8333-333333333333', 'other@test.local');
insert into public.coach_links (coach_id, student_id, status) values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'bbbbbbbb-2222-4222-8222-222222222222', 'active');
insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment) values
  ('eeeeeeee-0000-4000-8000-00000000000c', 'cccccccc-3333-4333-8333-333333333333', 'Do terceiro', 'weight_reps', 'costas', 'barra');
insert into public.workouts (id, user_id, name, started_at, finished_at) values
  ('dddddddd-0000-4000-8000-000000000001', 'bbbbbbbb-2222-4222-8222-222222222222', 'Treino', now() - interval '1 hour', now());

create temp table bench as select id from public.exercises where user_id is null and name = 'Supino reto (barra)';
grant select on bench to authenticated;

create or replace function pg_temp.routine_json(p_name text, p_sets int, p_exercise uuid) returns jsonb language sql as $$
  select jsonb_build_object(
    'id', '77777777-0000-4000-8000-000000000001', 'name', p_name, 'notes', '', 'position', 0,
    'exercises', jsonb_build_array(jsonb_build_object(
      'id', '77777777-0000-4000-8000-0000000000e1', 'exerciseId', p_exercise, 'position', 0,
      'supersetGroup', null, 'restSeconds', 90, 'notes', 'Pausa no peito',
      'sets', (select jsonb_agg(jsonb_build_object(
        'id', '77777777-0000-4000-8000-0000000000' || lpad(g::text, 2, '0'), 'position', g, 'setType', 'normal',
        'targetWeightKg', 60, 'targetReps', 8, 'targetDurationS', null, 'targetDistanceM', null))
        from generate_series(1, p_sets) g))));
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}';
select lives_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('Push', 2, (select id from bench))) $$, 'treinador cria rotina no aluno');
select is((select count(*)::int from public.routine_sets where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 2, 'treinador lê as séries do aluno');
select lives_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('Push A', 1, (select id from bench))) $$, 'treinador substitui a rotina');
select is(
  (select name || ':' || (select count(*) from public.routine_sets where user_id = 'bbbbbbbb-2222-4222-8222-222222222222')
   from public.routines where id = '77777777-0000-4000-8000-000000000001'),
  'Push A:1', 'rotina substituída por inteiro');
select throws_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('X', 1, 'eeeeeeee-0000-4000-8000-00000000000c')) $$, '42501', null, 'exercício privado de terceiro é recusado');
select is((select count(*)::int from public.workouts where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 1, 'treinador lê os treinos do aluno');

set local request.jwt.claims = '{"sub":"cccccccc-3333-4333-8333-333333333333","role":"authenticated"}';
select throws_ok($$ select public.coach_save_routine('bbbbbbbb-2222-4222-8222-222222222222', pg_temp.routine_json('Y', 1, (select id from bench))) $$, '42501', null, 'sem vínculo não cria');
select is((select count(*)::int from public.workouts where user_id = 'bbbbbbbb-2222-4222-8222-222222222222'), 0, 'terceiro não lê treinos do aluno');

set local request.jwt.claims = '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}';
update public.routines set name = 'Mudei' where id = '77777777-0000-4000-8000-000000000001';
delete from public.routines where id = '77777777-0000-4000-8000-000000000001';
select is((select name from public.routines where id = '77777777-0000-4000-8000-000000000001'), 'Push A', 'aluno não edita nem apaga a rotina do treinador');
select throws_ok($$ insert into public.routine_sets (user_id, routine_exercise_id) values ('bbbbbbbb-2222-4222-8222-222222222222', '77777777-0000-4000-8000-0000000000e1') $$, '42501', null, 'aluno não acrescenta séries');
select throws_ok($$ insert into public.routines (user_id, coach_id, name) values ('bbbbbbbb-2222-4222-8222-222222222222', 'aaaaaaaa-1111-4111-8111-111111111111', 'Forjada') $$, '42501', null, 'aluno não forja rotina de treinador');
select lives_ok($$ insert into public.routines (user_id, name) values ('bbbbbbbb-2222-4222-8222-222222222222', 'Minha') $$, 'aluno segue criando as próprias rotinas');

select public.coach_end((select id from public.coach_links limit 1));
select is((select coach_id from public.routines where id = '77777777-0000-4000-8000-000000000001'), null, 'encerrar devolve a rotina ao aluno');

select * from finish();
rollback;
```

Run: `npx supabase test db` → Expected: FAIL

- [ ] **Step 2: Migration**

`supabase/migrations/20261130000100_coached_routines.sql`:

```sql
-- Rotina vinculada: criada pelo treinador na conta do aluno (spec §13, Plano 7).
alter table public.routines add column coach_id uuid references auth.users (id) on delete set null;
create index routines_coach_id_idx on public.routines (coach_id);

create or replace function public.routine_is_coached(p_routine uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.routines where id = p_routine and coach_id is not null);
$$;

create or replace function public.routine_exercise_is_coached(p_routine_exercise uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.routine_exercises re join public.routines r on r.id = re.routine_id
    where re.id = p_routine_exercise and r.coach_id is not null);
$$;

-- Aluno: lê tudo o que é seu, mas só altera rotinas próprias (coach_id nulo).
drop policy routines_owner on public.routines;
create policy routines_owner_select on public.routines for select to authenticated
  using (user_id = (select auth.uid()));
create policy routines_owner_insert on public.routines for insert to authenticated
  with check (user_id = (select auth.uid()) and coach_id is null);
create policy routines_owner_update on public.routines for update to authenticated
  using (user_id = (select auth.uid()) and coach_id is null)
  with check (user_id = (select auth.uid()) and coach_id is null);
create policy routines_owner_delete on public.routines for delete to authenticated
  using (user_id = (select auth.uid()) and coach_id is null);

drop policy routine_exercises_owner on public.routine_exercises;
create policy routine_exercises_owner_select on public.routine_exercises for select to authenticated
  using (user_id = (select auth.uid()));
create policy routine_exercises_owner_insert on public.routine_exercises for insert to authenticated
  with check (
    user_id = (select auth.uid()) and not public.routine_is_coached(routine_id)
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy routine_exercises_owner_update on public.routine_exercises for update to authenticated
  using (user_id = (select auth.uid()) and not public.routine_is_coached(routine_id))
  with check (
    user_id = (select auth.uid()) and not public.routine_is_coached(routine_id)
    and exists (select 1 from public.exercises e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
  );
create policy routine_exercises_owner_delete on public.routine_exercises for delete to authenticated
  using (user_id = (select auth.uid()) and not public.routine_is_coached(routine_id));

drop policy routine_sets_owner on public.routine_sets;
create policy routine_sets_owner_select on public.routine_sets for select to authenticated
  using (user_id = (select auth.uid()));
create policy routine_sets_owner_insert on public.routine_sets for insert to authenticated
  with check (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id));
create policy routine_sets_owner_update on public.routine_sets for update to authenticated
  using (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id))
  with check (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id));
create policy routine_sets_owner_delete on public.routine_sets for delete to authenticated
  using (user_id = (select auth.uid()) and not public.routine_exercise_is_coached(routine_exercise_id));

-- Treinador com vínculo ativo: só leitura dos dados do aluno (escrita de rotina pelas RPCs abaixo).
do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_exercises', 'routine_sets', 'workouts', 'workout_exercises', 'workout_sets'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_coach_of(user_id))', t || '_coach_select', t);
  end loop;
end $$;
create policy exercises_coach_select on public.exercises for select to authenticated
  using (user_id is not null and public.is_coach_of(user_id));

-- Cria ou substitui a rotina inteira do aluno. `p_routine` tem o formato de RoutineDetail (camelCase).
create or replace function public.coach_save_routine(p_student uuid, p_routine jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := (p_routine ->> 'id')::uuid;
  v_exercises jsonb := coalesce(p_routine -> 'exercises', '[]'::jsonb);
  v_owner uuid;
  v_coach uuid;
begin
  if not public.is_coach_of(p_student) then
    raise exception 'Você não é treinador deste aluno' using errcode = '42501';
  end if;
  select user_id, coach_id into v_owner, v_coach from public.routines where id = v_id;
  if found and (v_owner <> p_student or v_coach is distinct from (select auth.uid())) then
    raise exception 'Só rotinas criadas por você podem ser editadas' using errcode = '42501';
  end if;
  if exists (
    select 1 from jsonb_array_elements(v_exercises) x
    left join public.exercises e on e.id = (x ->> 'exerciseId')::uuid
    where e.id is null or (e.user_id is not null and e.user_id <> p_student)
  ) then
    raise exception 'Exercício indisponível para o aluno' using errcode = '42501';
  end if;

  insert into public.routines (id, user_id, coach_id, name, notes, position)
  values (v_id, p_student, (select auth.uid()), p_routine ->> 'name', coalesce(p_routine ->> 'notes', ''), coalesce((p_routine ->> 'position')::int, 0))
  on conflict (id) do update set name = excluded.name, notes = excluded.notes, position = excluded.position;

  delete from public.routine_exercises where routine_id = v_id;
  insert into public.routine_exercises (id, user_id, routine_id, exercise_id, position, superset_group, rest_seconds, notes)
  select (x ->> 'id')::uuid, p_student, v_id, (x ->> 'exerciseId')::uuid, coalesce((x ->> 'position')::int, 0),
         (x ->> 'supersetGroup')::int, (x ->> 'restSeconds')::int, coalesce(x ->> 'notes', '')
    from jsonb_array_elements(v_exercises) x;
  insert into public.routine_sets (id, user_id, routine_exercise_id, position, set_type, target_weight_kg, target_reps, target_duration_s, target_distance_m)
  select (s ->> 'id')::uuid, p_student, (x ->> 'id')::uuid, coalesce((s ->> 'position')::int, 0), coalesce(s ->> 'setType', 'normal'),
         (s ->> 'targetWeightKg')::numeric, (s ->> 'targetReps')::int, (s ->> 'targetDurationS')::int, (s ->> 'targetDistanceM')::numeric
    from jsonb_array_elements(v_exercises) x, jsonb_array_elements(coalesce(x -> 'sets', '[]'::jsonb)) s;
end $$;

create or replace function public.coach_delete_routine(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
begin
  select user_id into v_owner from public.routines where id = p_id and coach_id = (select auth.uid());
  if not found then
    return; -- idempotente
  end if;
  if not public.is_coach_of(v_owner) then
    raise exception 'Você não é treinador deste aluno' using errcode = '42501';
  end if;
  delete from public.routines where id = p_id;
end $$;

-- Encerrar o vínculo: as rotinas do treinador passam a ser do aluno.
create or replace function public.coach_end(p_link uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_coach uuid;
  v_student uuid;
begin
  delete from public.coach_links
   where id = p_link and (coach_id = (select auth.uid()) or student_id = (select auth.uid()))
  returning coach_id, student_id into v_coach, v_student;
  if v_coach is null then
    raise exception 'Vínculo não encontrado' using errcode = 'P0002';
  end if;
  update public.routines set coach_id = null where user_id = v_student and coach_id = v_coach;
end $$;

do $$
declare f text;
begin
  foreach f in array array['routine_is_coached(uuid)', 'routine_exercise_is_coached(uuid)', 'coach_save_routine(uuid, jsonb)', 'coach_delete_routine(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
```

O `supabase/tests/rls.test.sql` existente confere as mensagens de violação de RLS ("new row violates row-level security policy for table …"), não os nomes das policies. Por isso ele deve continuar verde sem mudanças.

Run: `npx supabase db reset && npx supabase test db` → Expected: `All tests successful.`

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261130000100_coached_routines.sql supabase/tests/coached_routines.test.sql
git commit -m "feat(db): rotinas vinculadas criadas pelo treinador na conta do aluno

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `@usuário` e rotina vinculada nos repositórios

**Goal:** Sincronizar `profiles.username` e `routines.coach_id`, expor `profile.username()` e `routines.coachOf(id)`, e permitir que os repositórios em memória nasçam com rotinas, treinos e perfil (usado na área do aluno).

**Files:**
- Modify: `src/data/sql/schema-def.ts`, `src/data/repositories/types.ts`
- Modify: `src/data/memory/store.ts`, `src/data/memory/index.ts`, `src/data/memory/profile.ts`, `src/data/memory/routines.ts`
- Modify: `src/data/sql/profile.ts`, `src/data/sql/routines.ts`
- Create: `src/data/repositories/contract/coaching-contract.ts`
- Test: `src/data/memory/__tests__/coaching.test.ts`, `src/data/sql/__tests__/coaching.test.ts`

**Acceptance Criteria:**
- [ ] `schema-def` ganha `profiles.username` e `routines.coach_id`, e o teste de paridade continua passando.
- [ ] `profile.username()` devolve `null` sem valor e o `@usuário` sincronizado quando houver.
- [ ] `routines.coachOf(id)` devolve o id do treinador numa rotina vinculada e `null` numa rotina própria ou desconhecida. A rotina vinculada aparece em `list` e `get`.
- [ ] `createMemoryRepos` aceita `seedRoutines`, `seedWorkouts`, `routineCoaches`, `profile` e `username`.
- [ ] O contrato passa na memória e no SQL, e as suítes existentes continuam verdes.

**Verify:** `npx jest src/data && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Tipos e schema**

Em `src/data/repositories/types.ts`:
1. Em `interface ProfileRepo`, depois de `role()`:
   ```ts
     /** `@usuário` sincronizado (sem o `@`), ou `null`. Gravado online por `OnlineApi.setUsername`. */
     username(): Promise<string | null>;
   ```
2. Em `interface RoutineRepo`, depois de `delete`:
   ```ts
     /** Id do treinador se a rotina é vinculada (criada por ele); `null` se é própria ou desconhecida. */
     coachOf(id: string): Promise<string | null>;
   ```
3. Troque `ReposFactory` por:
   ```ts
   export type ReposFactory = (opts: {
     userId: string;
     seedExercises: Exercise[];
     role?: UserRole;
     username?: string;
     /** Rotinas vinculadas que chegam pelo sync (o app nunca escreve `coach_id`). */
     coachedRoutines?: { detail: RoutineDetail; coachId: string }[];
   }) => Promise<Repos>;
   ```
   Se `RoutineDetail` ainda não estiver importado em `types.ts`, acrescente-o ao import de `@/domain/types`.

Em `src/data/sql/schema-def.ts`:
- em `profiles`, acrescente `username: 'text'`;
- em `routines`, acrescente `coach_id: 'text'`.

- [ ] **Step 2: Contrato e testes (falham)**

`src/data/repositories/contract/coaching-contract.ts`:

```ts
import type { RoutineDetail } from '@/domain/types';
import type { ReposFactory } from '../types';
import { BENCH_ID, SEED_EXERCISES, USER_ID } from './fixtures';

export const COACH_ID = '99999999-0000-4000-8000-000000000009';

export const coachedRoutine = (id: string, name: string): RoutineDetail => ({
  id,
  name,
  notes: '',
  position: 0,
  exercises: [{
    id: `${id}-e`, exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: 'Pausa no peito',
    sets: [{ id: `${id}-s`, position: 0, setType: 'normal', targetWeightKg: 60, targetReps: 8, targetDurationS: null, targetDistanceM: null }],
  }],
});

export function describeCoachingContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — @usuário e rotinas vinculadas`, () => {
    it('@usuário é null sem valor e lido quando sincronizado', async () => {
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES })).profile.username()).toBeNull();
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, username: 'aluno_1' })).profile.username()).toBe('aluno_1');
    });

    it('coachOf distingue rotina vinculada de rotina própria', async () => {
      const coached = coachedRoutine('r-coach', 'Push do treinador');
      const repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, coachedRoutines: [{ detail: coached, coachId: COACH_ID }] });
      await repos.routines.save({ ...coachedRoutine('r-own', 'Minha'), position: 1 });
      expect(await repos.routines.coachOf('r-coach')).toBe(COACH_ID);
      expect(await repos.routines.coachOf('r-own')).toBeNull();
      expect(await repos.routines.coachOf('desconhecida')).toBeNull();
      expect((await repos.routines.list()).map((r) => r.name)).toEqual(['Push do treinador', 'Minha']);
      expect(await repos.routines.get('r-coach')).toEqual(coached);
    });
  });
}
```

`src/data/memory/__tests__/coaching.test.ts`:

```ts
import { createMemoryRepos } from '@/data/memory';
import { describeCoachingContract } from '@/data/repositories/contract/coaching-contract';

describeCoachingContract('memória', async ({ userId, seedExercises, role, username, coachedRoutines = [] }) =>
  createMemoryRepos({
    userId,
    seedExercises,
    role,
    username,
    seedRoutines: coachedRoutines.map((c) => c.detail),
    routineCoaches: Object.fromEntries(coachedRoutines.map((c) => [c.detail.id, c.coachId])),
  }));
```

`src/data/sql/__tests__/coaching.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises, seedRole } from '@/data/sql/testing/node-sqlite';
import { describeCoachingContract } from '@/data/repositories/contract/coaching-contract';

describeCoachingContract('sql', async ({ userId, seedExercises: seed, role, username, coachedRoutines = [] }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  if (role) await seedRole(db, userId, role);
  if (username) await db.execute('INSERT INTO profiles (id, username) VALUES (?, ?)', [userId, username]);
  const repos = createSqlRepos({ db, userId });
  for (const c of coachedRoutines) {
    await repos.routines.save(c.detail);
    await db.execute('UPDATE routines SET coach_id = ? WHERE id = ?', [c.coachId, c.detail.id]);
  }
  return repos;
});
```

Run: `npx jest src/data` → Expected: FAIL

- [ ] **Step 3: Memória**

Em `src/data/memory/store.ts`, acrescente a `MemoryStore`:

```ts
  /** `@usuário` sincronizado (ausente = null). */
  username?: string;
  /** routineId → coachId das rotinas vinculadas (vêm do sync; o app nunca as cria). */
  routineCoaches: Record<string, string>;
```

Em `src/data/memory/index.ts`:
1. Importe `Profile` junto com `Repos` e `UserRole`, e `RoutineDetail` e `WorkoutDetail` de `@/domain/types`.
2. Acrescente a `MemoryReposOptions`:
   ```ts
     username?: string;
     /** Cópia inicial (área do aluno, testes). */
     seedRoutines?: RoutineDetail[];
     seedWorkouts?: WorkoutDetail[];
     routineCoaches?: Record<string, string>;
     profile?: Profile;
   ```
3. No objeto `store`:
   - troque `routines: [],` por `routines: clone(opts.seedRoutines ?? []),`;
   - troque `workouts: [],` por `workouts: clone(opts.seedWorkouts ?? []),`;
   - acrescente `username: opts.username,`, `routineCoaches: { ...(opts.routineCoaches ?? {}) },` e `profile: opts.profile ? clone(opts.profile) : undefined,`.

Em `src/data/memory/profile.ts`, acrescente ao objeto devolvido:

```ts
    async username() {
      return store.username ?? null;
    },
```

Em `src/data/memory/routines.ts`:
1. Em `delete`, antes de `store.changed();`, acrescente `delete store.routineCoaches[id];`.
2. Acrescente ao objeto devolvido:
   ```ts
    async coachOf(id) {
      return store.routineCoaches[id] ?? null;
    },
   ```

- [ ] **Step 4: SQL**

Em `src/data/sql/profile.ts`, acrescente ao objeto devolvido:

```ts
    async username() {
      const row = await db.getOptional<{ username: string | null }>('SELECT username FROM profiles WHERE id = ?', [userId]);
      return row?.username ?? null;
    },
```

Em `src/data/sql/routines.ts`, acrescente ao objeto devolvido por `sqlRoutineRepo`:

```ts
    async coachOf(id) {
      const row = await db.getOptional<{ coach_id: string | null }>('SELECT coach_id FROM routines WHERE id = ? AND user_id = ?', [id, userId]);
      return row?.coach_id ?? null;
    },
```

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/data/sql/schema-def.ts src/data/repositories/types.ts src/data/repositories/contract/coaching-contract.ts src/data/memory/store.ts src/data/memory/index.ts src/data/memory/profile.ts src/data/memory/routines.ts src/data/sql/profile.ts src/data/sql/routines.ts src/data/memory/__tests__/coaching.test.ts src/data/sql/__tests__/coaching.test.ts
git commit -m "feat(data): @usuário e rotina vinculada nos repositórios

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: API online do treinador

**Goal:** Estender a `OnlineApi` (e o fake) com `@usuário`, vínculos, cópia dos dados do aluno e as RPCs de rotina. A conversão das linhas do Postgres para os tipos do app fica numa função pura testada.

**Files:**
- Create: `src/services/student-data.ts`
- Modify: `src/services/online-api.ts`, `src/testing/fake-online-api.ts`
- Test: `src/services/__tests__/student-data.test.ts`, `src/services/__tests__/coach-api.test.ts`

**Acceptance Criteria:**
- [ ] `buildStudentData` monta exercícios, rotinas (com exercícios e séries ordenados por `position`), o mapa `routineCoaches` e só os treinos finalizados, com timestamps canônicos e números convertidos.
- [ ] `toCoachLink` converte a linha de `my_coach_links`, e `linkName` devolve `@usuário`, o nome ou "Sem nome".
- [ ] A `OnlineApi` ganha `setUsername`, `listCoachLinks`, `inviteStudent`, `respondCoachInvite`, `endCoachLink`, `fetchStudentData`, `coachSaveRoutine` e `coachDeleteRoutine`, com a implementação Supabase (RPCs e leitura paginada) e o fake.
- [ ] `onlineErrorMessage` traduz P0002 como "Não encontrado.".

**Verify:** `npx jest src/services && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/services/__tests__/student-data.test.ts`:

```ts
import { buildStudentData } from '@/services/student-data';

describe('buildStudentData', () => {
  it('monta a cópia do aluno a partir das linhas do Postgres', () => {
    const data = buildStudentData({
      exercises: [{ id: 'e1', user_id: null, name: 'Supino', tracking_type: 'weight_reps', primary_muscle: 'peito', secondary_muscles: ['triceps'], equipment: 'barra', archived_at: null }],
      routines: [
        { id: 'r2', name: 'Pull', notes: '', position: 1, coach_id: null },
        { id: 'r1', name: 'Push', notes: 'n', position: 0, coach_id: 'coach' },
      ],
      routineExercises: [{ id: 're1', routine_id: 'r1', exercise_id: 'e1', position: 0, superset_group: null, rest_seconds: 90, notes: 'Pausa' }],
      routineSets: [
        { id: 'rs2', routine_exercise_id: 're1', position: 1, set_type: 'drop', target_weight_kg: 50, target_reps: 10, target_duration_s: null, target_distance_m: null },
        { id: 'rs1', routine_exercise_id: 're1', position: 0, set_type: 'normal', target_weight_kg: 60.5, target_reps: 8, target_duration_s: null, target_distance_m: null },
      ],
      workouts: [
        { id: 'w1', routine_id: 'r1', name: 'Push', notes: '', started_at: '2026-11-29T10:00:00+00:00', finished_at: '2026-11-29T11:00:00+00:00' },
        { id: 'w2', routine_id: null, name: 'Aberto', notes: '', started_at: '2026-11-30T10:00:00+00:00', finished_at: null },
      ],
      workoutExercises: [{ id: 'we1', workout_id: 'w1', exercise_id: 'e1', position: 0, superset_group: null, rest_seconds: null, notes: '' }],
      workoutSets: [{ id: 'ws1', workout_exercise_id: 'we1', position: 0, set_type: 'normal', weight_kg: 60, reps: 8, duration_s: null, distance_m: null, rpe: 8.5, completed_at: '2026-11-29T10:30:00+00:00' }],
    });

    expect(data.exercises[0]).toEqual({ id: 'e1', userId: null, name: 'Supino', trackingType: 'weight_reps', primaryMuscle: 'peito', secondaryMuscles: ['triceps'], equipment: 'barra', archivedAt: null });
    expect(data.routines.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(data.routineCoaches).toEqual({ r1: 'coach' });
    expect(data.routines[0].exercises[0]).toMatchObject({ id: 're1', exerciseId: 'e1', restSeconds: 90, notes: 'Pausa' });
    expect(data.routines[0].exercises[0].sets.map((s) => [s.id, s.setType, s.targetWeightKg])).toEqual([['rs1', 'normal', 60.5], ['rs2', 'drop', 50]]);
    expect(data.workouts).toHaveLength(1);
    expect(data.workouts[0]).toMatchObject({ id: 'w1', routineId: 'r1', startedAt: '2026-11-29T10:00:00.000Z', finishedAt: '2026-11-29T11:00:00.000Z' });
    expect(data.workouts[0].exercises[0].sets[0]).toEqual({
      id: 'ws1', workoutExerciseId: 'we1', position: 0, setType: 'normal', weightKg: 60, reps: 8, durationS: null, distanceM: null, rpe: 8.5, completedAt: '2026-11-29T10:30:00.000Z',
    });
  });
});
```

`src/services/__tests__/coach-api.test.ts`:

```ts
import { linkName, onlineErrorMessage, toCoachLink } from '@/services/online-api';
import { createFakeOnlineApi } from '@/testing/fake-online-api';

describe('vínculos', () => {
  it('converte a linha e monta o nome', () => {
    const link = toCoachLink({ id: 'l1', coach_id: 'c', student_id: 's', status: 'pending', created_at: '2026-11-29 10:00:00+00', other_username: 'aluno_1', other_display_name: 'Ana', i_am_coach: true });
    expect(link).toEqual({ id: 'l1', coachId: 'c', studentId: 's', status: 'pending', createdAt: '2026-11-29T10:00:00.000Z', otherUsername: 'aluno_1', otherDisplayName: 'Ana', iAmCoach: true });
    expect(linkName(link)).toBe('@aluno_1');
    expect(linkName({ otherUsername: null, otherDisplayName: 'Ana' })).toBe('Ana');
    expect(linkName({ otherUsername: null, otherDisplayName: '' })).toBe('Sem nome');
    expect(onlineErrorMessage(Object.assign(new Error('x'), { code: 'P0002' }))).toBe('Não encontrado.');
  });

  it('fake: convidar, aceitar, salvar rotina e encerrar', async () => {
    const api = createFakeOnlineApi();
    api.knownUsers = { aluno_1: { id: 'stu', displayName: 'Ana' } };
    api.students = { stu: { exercises: [], routines: [], routineCoaches: {}, workouts: [] } };
    await expect(api.inviteStudent('ninguem')).rejects.toMatchObject({ code: 'P0002' });
    await api.inviteStudent('aluno_1');
    const [link] = await api.listCoachLinks();
    expect(link).toMatchObject({ studentId: 'stu', status: 'pending', iAmCoach: true, otherUsername: 'aluno_1' });
    await api.respondCoachInvite(link.id, true);
    expect((await api.listCoachLinks())[0].status).toBe('active');
    await api.coachSaveRoutine('stu', { id: 'r1', name: 'Push', notes: '', position: 0, exercises: [] });
    const data = await api.fetchStudentData('stu');
    expect(data.routines.map((r) => r.name)).toEqual(['Push']);
    expect(data.routineCoaches).toEqual({ r1: 'me' });
    await api.coachDeleteRoutine('r1');
    expect((await api.fetchStudentData('stu')).routines).toEqual([]);
    await api.endCoachLink(link.id);
    expect(await api.listCoachLinks()).toEqual([]);
  });
});
```

Run: `npx jest src/services` → Expected: FAIL

- [ ] **Step 2: Cópia do aluno**

`src/services/student-data.ts`:

```ts
import { toCanonicalIso, toCanonicalIsoOrNull } from '@/data/sql/timestamps';
import { byPosition, type Exercise, type RoutineDetail, type SetType, type TrackingType, type WorkoutDetail } from '@/domain/types';

/** Linha crua do PostgREST (`select *`). */
export type PgRow = Record<string, unknown>;

export interface StudentRows {
  exercises: PgRow[];
  routines: PgRow[];
  routineExercises: PgRow[];
  routineSets: PgRow[];
  workouts: PgRow[];
  workoutExercises: PgRow[];
  workoutSets: PgRow[];
}

/** Cópia em memória dos dados de um aluno, lida online pelo treinador (spec §13). */
export interface StudentData {
  /** Catálogo global + personalizados do aluno. */
  exercises: Exercise[];
  routines: RoutineDetail[];
  /** routineId → coachId das rotinas vinculadas. */
  routineCoaches: Record<string, string>;
  /** Só os finalizados. */
  workouts: WorkoutDetail[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const strOrNull = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v));
const int = (v: unknown): number => num(v) ?? 0;
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const ts = (v: unknown): string | null => toCanonicalIsoOrNull(strOrNull(v));

function groupBy(rows: PgRow[], key: string): Map<string, PgRow[]> {
  const map = new Map<string, PgRow[]>();
  for (const r of rows) {
    const k = str(r[key]);
    const bucket = map.get(k);
    if (bucket) bucket.push(r);
    else map.set(k, [r]);
  }
  return map;
}

export function buildStudentData(rows: StudentRows): StudentData {
  const exercises: Exercise[] = rows.exercises.map((r) => ({
    id: str(r.id),
    userId: strOrNull(r.user_id),
    name: str(r.name),
    trackingType: str(r.tracking_type) as TrackingType,
    primaryMuscle: str(r.primary_muscle),
    secondaryMuscles: list(r.secondary_muscles),
    equipment: str(r.equipment),
    archivedAt: ts(r.archived_at),
  }));

  const routineSets = groupBy(rows.routineSets, 'routine_exercise_id');
  const routineExercises = groupBy(rows.routineExercises, 'routine_id');
  const routineCoaches: Record<string, string> = {};
  const routines: RoutineDetail[] = rows.routines
    .map((r) => {
      const id = str(r.id);
      const coach = strOrNull(r.coach_id);
      if (coach) routineCoaches[id] = coach;
      return {
        id,
        name: str(r.name),
        notes: str(r.notes),
        position: int(r.position),
        exercises: (routineExercises.get(id) ?? [])
          .map((re) => ({
            id: str(re.id),
            exerciseId: str(re.exercise_id),
            position: int(re.position),
            supersetGroup: num(re.superset_group),
            restSeconds: num(re.rest_seconds),
            notes: str(re.notes),
            sets: (routineSets.get(str(re.id)) ?? [])
              .map((s) => ({
                id: str(s.id),
                position: int(s.position),
                setType: (str(s.set_type) || 'normal') as SetType,
                targetWeightKg: num(s.target_weight_kg),
                targetReps: num(s.target_reps),
                targetDurationS: num(s.target_duration_s),
                targetDistanceM: num(s.target_distance_m),
              }))
              .sort(byPosition),
          }))
          .sort(byPosition),
      };
    })
    .sort(byPosition);

  const workoutSets = groupBy(rows.workoutSets, 'workout_exercise_id');
  const workoutExercises = groupBy(rows.workoutExercises, 'workout_id');
  const workouts: WorkoutDetail[] = rows.workouts
    .filter((w) => w.finished_at !== null && w.finished_at !== undefined)
    .map((w) => {
      const id = str(w.id);
      return {
        id,
        routineId: strOrNull(w.routine_id),
        name: str(w.name),
        notes: str(w.notes),
        startedAt: toCanonicalIso(str(w.started_at)),
        finishedAt: ts(w.finished_at),
        exercises: (workoutExercises.get(id) ?? [])
          .map((we) => ({
            id: str(we.id),
            workoutId: id,
            exerciseId: str(we.exercise_id),
            position: int(we.position),
            supersetGroup: num(we.superset_group),
            restSeconds: num(we.rest_seconds),
            notes: str(we.notes),
            sets: (workoutSets.get(str(we.id)) ?? [])
              .map((s) => ({
                id: str(s.id),
                workoutExerciseId: str(we.id),
                position: int(s.position),
                setType: (str(s.set_type) || 'normal') as SetType,
                weightKg: num(s.weight_kg),
                reps: num(s.reps),
                durationS: num(s.duration_s),
                distanceM: num(s.distance_m),
                rpe: num(s.rpe),
                completedAt: ts(s.completed_at),
              }))
              .sort(byPosition),
          }))
          .sort(byPosition),
      };
    });

  return { exercises, routines, routineCoaches, workouts };
}
```

Se o TypeScript reclamar do `.sort(byPosition)` por causa da assinatura genérica de `byPosition`, troque por `.sort((a, b) => a.position - b.position)`.

- [ ] **Step 3: OnlineApi**

Em `src/services/online-api.ts`:
1. Acrescente os imports `import type { RoutineDetail } from '@/domain/types';` e `import { buildStudentData, type PgRow, type StudentData } from './student-data';`.
2. Antes de `export interface OnlineApi`, acrescente:
   ```ts
   export type CoachLinkStatus = 'pending' | 'active';

   export interface CoachLink {
     id: string;
     coachId: string;
     studentId: string;
     status: CoachLinkStatus;
     createdAt: string;
     /** `@usuário` da outra pessoa do vínculo (sem `@`), se definido. */
     otherUsername: string | null;
     otherDisplayName: string;
     /** `true` quando o usuário atual é o treinador deste vínculo. */
     iAmCoach: boolean;
   }

   export const toCoachLink = (r: PgRow): CoachLink => ({
     id: String(r.id),
     coachId: String(r.coach_id),
     studentId: String(r.student_id),
     status: r.status === 'active' ? 'active' : 'pending',
     createdAt: toCanonicalIso(String(r.created_at)),
     otherUsername: typeof r.other_username === 'string' ? r.other_username : null,
     otherDisplayName: typeof r.other_display_name === 'string' ? r.other_display_name : '',
     iAmCoach: r.i_am_coach === true,
   });

   export function linkName(l: Pick<CoachLink, 'otherUsername' | 'otherDisplayName'>): string {
     if (l.otherUsername) return `@${l.otherUsername}`;
     return l.otherDisplayName.trim() || 'Sem nome';
   }
   ```
3. Acrescente à `interface OnlineApi`:
   ```ts
     /** Grava o `@usuário` (o servidor apara e põe em minúsculas). 23505 = já existe. */
     setUsername(username: string): Promise<void>;
     listCoachLinks(): Promise<CoachLink[]>;
     /** P0002 = usuário inexistente; 23505 = já convidado; 22023 = a si mesmo. */
     inviteStudent(username: string): Promise<void>;
     respondCoachInvite(linkId: string, accept: boolean): Promise<void>;
     endCoachLink(linkId: string): Promise<void>;
     /** Cópia completa dos dados do aluno (exige vínculo ativo). */
     fetchStudentData(studentId: string): Promise<StudentData>;
     coachSaveRoutine(studentId: string, routine: RoutineDetail): Promise<void>;
     coachDeleteRoutine(routineId: string): Promise<void>;
   ```
4. Antes de `export function supabaseOnlineApi`, acrescente:
   ```ts
   type Page = PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>;

   /** Lê todas as páginas (o PostgREST devolve no máximo 1000 linhas por pedido). */
   async function fetchAll(page: (from: number, to: number) => Page): Promise<PgRow[]> {
     const size = 1000;
     const out: PgRow[] = [];
     for (let from = 0; ; from += size) {
       const { data, error } = await page(from, from + size - 1);
       check(error);
       const rows = (data ?? []) as PgRow[];
       out.push(...rows);
       if (rows.length < size) return out;
     }
   }
   ```
   Se `check` estiver declarado depois desse trecho, mova `fetchAll` para logo depois de `check`.
5. No objeto devolvido por `supabaseOnlineApi`, acrescente:
   ```ts
       async setUsername(username) {
         check((await client.rpc('set_username', { p_username: username })).error);
       },
       async listCoachLinks() {
         const { data, error } = await client.rpc('my_coach_links');
         check(error);
         return ((data ?? []) as PgRow[]).map(toCoachLink);
       },
       async inviteStudent(username) {
         check((await client.rpc('coach_invite', { p_username: username })).error);
       },
       async respondCoachInvite(linkId, accept) {
         check((await client.rpc('coach_respond', { p_link: linkId, p_accept: accept })).error);
       },
       async endCoachLink(linkId) {
         check((await client.rpc('coach_end', { p_link: linkId })).error);
       },
       async fetchStudentData(studentId) {
         const own = (table: string) =>
           fetchAll((from, to) => client.from(table).select('*').eq('user_id', studentId).order('id').range(from, to));
         const [exercises, routines, routineExercises, routineSets, workouts, workoutExercises, workoutSets] = await Promise.all([
           fetchAll((from, to) => client.from('exercises').select('*').or(`user_id.is.null,user_id.eq.${studentId}`).order('id').range(from, to)),
           own('routines'),
           own('routine_exercises'),
           own('routine_sets'),
           fetchAll((from, to) => client.from('workouts').select('*').eq('user_id', studentId).not('finished_at', 'is', null).order('id').range(from, to)),
           own('workout_exercises'),
           own('workout_sets'),
         ]);
         return buildStudentData({ exercises, routines, routineExercises, routineSets, workouts, workoutExercises, workoutSets });
       },
       async coachSaveRoutine(studentId, routine) {
         check((await client.rpc('coach_save_routine', { p_student: studentId, p_routine: routine })).error);
       },
       async coachDeleteRoutine(routineId) {
         check((await client.rpc('coach_delete_routine', { p_id: routineId })).error);
       },
   ```
6. Em `onlineErrorMessage`, antes do `return` final, acrescente `if (code === 'P0002') return 'Não encontrado.';`.

- [ ] **Step 4: Fake**

Em `src/testing/fake-online-api.ts`:
1. Importe `CoachLink` de `@/services/online-api`, `StudentData` de `@/services/student-data` e `RoutineDetail` de `@/domain/types`.
2. Acrescente a `interface FakeOnlineApi`:
   ```ts
     username: string | null;
     /** `@usuário`s já usados por outras pessoas (setUsername falha com 23505). */
     takenUsernames: string[];
     links: CoachLink[];
     /** `@usuário` → pessoa que pode ser convidada. */
     knownUsers: Record<string, { id: string; displayName: string }>;
     /** studentId → cópia devolvida por fetchStudentData. */
     students: Record<string, StudentData>;
   ```
3. No objeto `api`, acrescente os campos iniciais `username: null, takenUsernames: [], links: [], knownUsers: {}, students: {},` e os métodos:
   ```ts
       async setUsername(username) {
         if (api.failWith) throw api.failWith;
         const value = username.trim().toLowerCase();
         if (api.takenUsernames.includes(value)) throw Object.assign(new Error('duplicate'), { code: '23505' });
         api.username = value;
       },
       async listCoachLinks() {
         if (api.failWith) throw api.failWith;
         return api.links.map((l) => ({ ...l }));
       },
       async inviteStudent(username) {
         if (api.failWith) throw api.failWith;
         const value = username.trim().replace(/^@/, '').toLowerCase();
         const user = api.knownUsers[value];
         if (!user) throw Object.assign(new Error('Usuário não encontrado'), { code: 'P0002' });
         if (api.links.some((l) => l.studentId === user.id && l.iAmCoach)) throw Object.assign(new Error('duplicate'), { code: '23505' });
         api.links.push({
           id: `link-${++seq}`, coachId: 'me', studentId: user.id, status: 'pending', createdAt: now().toISOString(),
           otherUsername: value, otherDisplayName: user.displayName, iAmCoach: true,
         });
       },
       async respondCoachInvite(linkId, accept) {
         if (api.failWith) throw api.failWith;
         const link = api.links.find((l) => l.id === linkId && l.status === 'pending');
         if (!link) throw Object.assign(new Error('Convite não encontrado'), { code: 'P0002' });
         if (accept) link.status = 'active';
         else api.links = api.links.filter((l) => l.id !== linkId);
       },
       async endCoachLink(linkId) {
         if (api.failWith) throw api.failWith;
         api.links = api.links.filter((l) => l.id !== linkId);
       },
       async fetchStudentData(studentId) {
         if (api.failWith) throw api.failWith;
         const data = api.students[studentId];
         if (!data) throw Object.assign(new Error('Aluno não encontrado'), { code: '42501' });
         return JSON.parse(JSON.stringify(data)) as StudentData;
       },
       async coachSaveRoutine(studentId, routine: RoutineDetail) {
         if (api.failWith) throw api.failWith;
         const data = api.students[studentId];
         if (!data) throw Object.assign(new Error('sem vínculo'), { code: '42501' });
         data.routines = [...data.routines.filter((r) => r.id !== routine.id), JSON.parse(JSON.stringify(routine)) as RoutineDetail];
         data.routineCoaches[routine.id] = 'me';
       },
       async coachDeleteRoutine(routineId) {
         if (api.failWith) throw api.failWith;
         for (const data of Object.values(api.students)) {
           data.routines = data.routines.filter((r) => r.id !== routineId);
           delete data.routineCoaches[routineId];
         }
       },
   ```

Run: `npx jest src/services && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/services/student-data.ts src/services/online-api.ts src/testing/fake-online-api.ts src/services/__tests__/student-data.test.ts src/services/__tests__/coach-api.test.ts
git commit -m "feat(online): API do treinador (vínculos, cópia do aluno, rotinas)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: `@usuário` no Perfil e rotina vinculada para o aluno

**Goal:**
- O usuário define o `@usuário` no Perfil.
- Na tela inicial, a rotina vinculada mostra "Do treinador" no lugar do botão de editar, e continua podendo ser iniciada.
- A rota de edição recusa rotina vinculada.

**Files:**
- Create: `src/features/trainer/username.ts`, `src/features/trainer/UsernameCard.tsx`
- Modify: `app/(app)/(tabs)/profile.tsx`, `src/features/home/RoutineCard.tsx`, `src/features/home/WorkoutHome.tsx`, `app/(app)/routine/[id].tsx`
- Test: `src/features/trainer/__tests__/UsernameCard.test.tsx`, `src/features/home/__tests__/CoachedRoutine.test.tsx`

**Acceptance Criteria:**
- [ ] `normalizeUsername` tira o `@`, apara e põe em minúsculas. `validateUsername` aceita `^[a-z0-9_]{3,20}$` e devolve "Use de 3 a 20 caracteres: letras minúsculas, números ou _." para o resto.
- [ ] O `UsernameCard` mostra o `@usuário` atual e salva pela `OnlineApi`. Mostra "Nome de usuário salvo." ou "Esse nome de usuário já está em uso." (23505).
- [ ] O Perfil mostra o `UsernameCard` depois das preferências.
- [ ] O `RoutineCard` de uma rotina vinculada mostra "Do treinador", sem o botão "Editar", e mantém "Iniciar rotina".
- [ ] A rota `/routine/[id]` de uma rotina vinculada mostra "Rotina do treinador" e "Só o treinador edita esta rotina.".

**Verify:** `npx jest src/features && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/trainer/__tests__/UsernameCard.test.tsx`:

```tsx
import { fireEvent, screen } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { UsernameCard } from '@/features/trainer/UsernameCard';
import { normalizeUsername, validateUsername } from '@/features/trainer/username';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

describe('@usuário', () => {
  it('normaliza e valida', () => {
    expect(normalizeUsername('  @Ana_1 ')).toBe('ana_1');
    expect(validateUsername('ana_1')).toBeNull();
    expect(validateUsername('an')).toBe('Use de 3 a 20 caracteres: letras minúsculas, números ou _.');
  });

  it('mostra o atual e salva um novo', async () => {
    const online = createFakeOnlineApi();
    await renderWithData(<UsernameCard />, { online, repos: createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, username: 'ana' }) });
    const field = await screen.findByDisplayValue('ana');
    await fireEvent.changeText(field, '@Ana_Silva');
    await fireEvent.press(screen.getByText('Salvar @usuário'));
    expect(await screen.findByText('Nome de usuário salvo.')).toBeTruthy();
    expect(online.username).toBe('ana_silva');
  });

  it('avisa quando já existe', async () => {
    const online = createFakeOnlineApi();
    online.takenUsernames = ['ana'];
    await renderWithData(<UsernameCard />, { online });
    await fireEvent.changeText(await screen.findByLabelText('@usuário'), 'ana');
    await fireEvent.press(screen.getByText('Salvar @usuário'));
    expect(await screen.findByText('Esse nome de usuário já está em uso.')).toBeTruthy();
  });
});
```

`src/features/home/__tests__/CoachedRoutine.test.tsx`:

```tsx
import { screen } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { COACH_ID, coachedRoutine } from '@/data/repositories/contract/coaching-contract';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { WorkoutHome } from '@/features/home/WorkoutHome';
import { renderWithData } from '@/testing/render';

describe('rotina do treinador na tela inicial', () => {
  it('mostra "Do treinador", sem editar, e permite iniciar', async () => {
    const repos = createMemoryRepos({
      userId: USER_ID,
      seedExercises: GLOBAL_EXERCISES,
      seedRoutines: [coachedRoutine('r1', 'Push do treinador')],
      routineCoaches: { r1: COACH_ID },
    });
    await renderWithData(<WorkoutHome onOpenWorkout={jest.fn()} onNewRoutine={jest.fn()} onEditRoutine={jest.fn()} />, { repos });
    expect(await screen.findByText('Do treinador')).toBeTruthy();
    expect(screen.queryByLabelText('Editar Push do treinador')).toBeNull();
    expect(screen.getByLabelText('Iniciar Push do treinador')).toBeTruthy();
  });
});
```

Run: `npx jest src/features/trainer src/features/home` → Expected: FAIL

- [ ] **Step 2: `@usuário`**

`src/features/trainer/username.ts`:

```ts
const USERNAME = /^[a-z0-9_]{3,20}$/;

export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@+/, '').toLowerCase();
}

export function validateUsername(value: string): string | null {
  return USERNAME.test(value) ? null : 'Use de 3 a 20 caracteres: letras minúsculas, números ou _.';
}
```

`src/features/trainer/UsernameCard.tsx`:

```tsx
import { useState } from 'react';
import { useLiveQuery } from '@/data/useLiveQuery';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, TextField } from '@/ui/components';
import { normalizeUsername, validateUsername } from './username';

export function UsernameCard() {
  const api = useOnlineApi();
  const current = useLiveQuery((r) => r.profile.username(), []).data;
  const [saved, setSaved] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  const save = async () => {
    const value = normalizeUsername(draft ?? saved ?? current ?? '');
    const invalid = validateUsername(value);
    if (invalid) {
      setMessage({ text: invalid, tone: 'danger' });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await api.setUsername(value);
      // O perfil local só recebe o valor no próximo sync; até lá, mostra o que acabou de ser salvo.
      setSaved(value);
      setDraft(null);
      setMessage({ text: 'Nome de usuário salvo.', tone: 'success' });
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      setMessage({
        text: code === '23505' ? 'Esse nome de usuário já está em uso.' : code === '23514' ? 'Use de 3 a 20 caracteres: letras minúsculas, números ou _.' : onlineErrorMessage(e),
        tone: 'danger',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <AppText variant="caption" tone="muted">@usuário</AppText>
      <AppText tone="faint">É por ele que um treinador convida você.</AppText>
      <TextField
        label="@usuário"
        accessibilityLabel="@usuário"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="seu_usuario"
        value={draft ?? saved ?? current ?? ''}
        onChangeText={setDraft}
      />
      <Button label="Salvar @usuário" variant="secondary" onPress={() => void save()} loading={busy} />
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
    </Card>
  );
}
```

Em `app/(app)/(tabs)/profile.tsx`:
1. Importe `UsernameCard` de `@/features/trainer/UsernameCard`.
2. Logo antes do bloco `<View style={styles.spaced}>` que contém o `AdminCard`, acrescente:
   ```tsx
      <View style={styles.spaced}>
        <UsernameCard />
      </View>
   ```

- [ ] **Step 3: Rotina vinculada para o aluno**

Em `src/features/home/RoutineCard.tsx`:
1. Acrescente `coached: boolean;` a `RoutineSummary`, com o comentário `/** Rotina vinculada: o treinador edita; o aluno só usa. */`.
2. Troque a linha do `IconButton` de editar por:
   ```tsx
        {routine.coached ? (
          <AppText variant="label" tone="primary">Do treinador</AppText>
        ) : (
          <IconButton icon="create-outline" accessibilityLabel={`Editar ${routine.name}`} onPress={onEdit} color={colors.text} />
        )}
   ```

Em `src/features/home/WorkoutHome.tsx`, em `loadHome`:
1. Depois de `const details = await Promise.all(routines.map((r) => repos.routines.get(r.id)));`, acrescente:
   ```ts
  const coaches = await Promise.all(routines.map((r) => repos.routines.coachOf(r.id)));
  const coachedIds = new Set(routines.filter((_, i) => coaches[i] !== null).map((r) => r.id));
   ```
2. No objeto mapeado de cada rotina, acrescente `coached: coachedIds.has(d.id),`.

Se algum teste existente monta `RoutineSummary` à mão, acrescente `coached: false` nele.

Em `app/(app)/routine/[id].tsx`:
1. Crie `const coach = useLiveQuery((r) => r.routines.coachOf(id), [id]).data;`, depois da leitura da rotina.
2. Troque o JSX condicional por:
   ```tsx
      {coach ? (
        <EmptyState icon="lock-closed-outline" title="Rotina do treinador" message="Só o treinador edita esta rotina." actionLabel="Voltar" onAction={close} />
      ) : initial && coach === null ? (
        <RoutineEditor key={initial.id} initial={initial} isNew={false} onSaved={close} onCancel={close} onDeleted={close} />
      ) : routine.data === null ? (
        <EmptyState icon="alert-circle-outline" title="Rotina não encontrada" message="Ela pode ter sido excluída." actionLabel="Voltar" onAction={close} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
   ```
   `coach === undefined` (carregando) cai no indicador de carregamento.

Run: `npx jest src/features && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/features/trainer/username.ts src/features/trainer/UsernameCard.tsx src/features/trainer/__tests__/UsernameCard.test.tsx "app/(app)/(tabs)/profile.tsx" src/features/home/RoutineCard.tsx src/features/home/WorkoutHome.tsx src/features/home/__tests__/CoachedRoutine.test.tsx "app/(app)/routine/[id].tsx"
git commit -m "feat(trainer): @usuário no Perfil e rotina do treinador para o aluno

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Aba Trainer

**Goal:** Criar a aba Trainer, onde o usuário:
- convida alunos pelo `@usuário`;
- vê os alunos (ativos e aguardando), abre os ativos e encerra vínculos;
- aceita ou recusa os convites recebidos;
- vê e encerra os vínculos com os próprios treinadores.

**Files:**
- Create: `src/features/trainer/TrainerView.tsx`, `app/(app)/(tabs)/trainer.tsx`
- Modify: `app/(app)/(tabs)/_layout.tsx`
- Test: `src/features/trainer/__tests__/TrainerView.test.tsx`

**Acceptance Criteria:**
- [ ] Sem `@usuário`, aparece o aviso "Defina seu @usuário no Perfil para receber convites de treinadores.".
- [ ] "Convidar" envia o convite e mostra "Convite enviado para @x.". Os erros aparecem como:
  - "Usuário não encontrado." (P0002);
  - "Esse aluno já foi convidado." (23505);
  - "Você não pode ser seu próprio aluno." (22023).
- [ ] Em "Meus alunos", cada aluno aparece com o status ("Aluno" ou "Aguardando resposta"). O botão "Abrir" chama `onOpenStudent(id, nome)` e só aparece para alunos ativos. "Encerrar" pede confirmação.
- [ ] Em "Convites recebidos" há "Aceitar" e "Recusar". Depois de aceitar, o treinador passa para "Meus treinadores".
- [ ] A lista é recarregada depois de cada ação e quando a aba ganha foco (`refreshToken`).
- [ ] A aba aparece na barra como "Trainer", com o ícone `people`.

**Verify:** `npx jest src/features/trainer && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/trainer/__tests__/TrainerView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { TrainerView } from '@/features/trainer/TrainerView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

describe('TrainerView', () => {
  it('convida, aguarda e abre o aluno', async () => {
    const online = createFakeOnlineApi();
    online.knownUsers = { ana: { id: 'stu', displayName: 'Ana' } };
    const onOpenStudent = jest.fn();
    await renderWithData(<TrainerView onOpenStudent={onOpenStudent} />, { online });
    expect(await screen.findByText('Defina seu @usuário no Perfil para receber convites de treinadores.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('@usuário do aluno'), 'ninguem');
    await fireEvent.press(screen.getByText('Convidar'));
    expect(await screen.findByText('Usuário não encontrado.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('@usuário do aluno'), '@Ana');
    await fireEvent.press(screen.getByText('Convidar'));
    expect(await screen.findByText('Convite enviado para @ana.')).toBeTruthy();
    expect(screen.getByText('Aguardando resposta')).toBeTruthy();
    expect(screen.queryByLabelText('Abrir @ana')).toBeNull();

    online.links[0].status = 'active';
    await fireEvent.changeText(screen.getByLabelText('@usuário do aluno'), 'ana');
    await fireEvent.press(screen.getByText('Convidar'));
    expect(await screen.findByText('Esse aluno já foi convidado.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Abrir @ana'));
    expect(onOpenStudent).toHaveBeenCalledWith('stu', '@ana');
  });

  it('aceita convite recebido e encerra o vínculo', async () => {
    const online = createFakeOnlineApi();
    online.links = [{ id: 'l1', coachId: 'c', studentId: 'me', status: 'pending', createdAt: '2026-11-29T10:00:00.000Z', otherUsername: 'treinador', otherDisplayName: 'Bruno', iAmCoach: false }];
    await renderWithData(<TrainerView onOpenStudent={jest.fn()} />, { online });
    expect(await screen.findByText('@treinador quer ser seu treinador')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Aceitar @treinador'));
    expect(await screen.findByText('Meus treinadores')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Encerrar @treinador'));
    await fireEvent.press(screen.getByText('Encerrar'));
    await waitFor(() => expect(online.links).toEqual([]));
    expect(await screen.findByText('Vínculo encerrado.')).toBeTruthy();
  });
});
```

Run: `npx jest src/features/trainer/__tests__/TrainerView.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/trainer/TrainerView.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { linkName, onlineErrorMessage, type CoachLink } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, ConfirmDialog, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { normalizeUsername, validateUsername } from './username';

export interface TrainerViewProps {
  onOpenStudent: (studentId: string, name: string) => void;
  /** Muda quando a aba ganha foco: recarrega os vínculos. */
  refreshToken?: number;
}

function inviteErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === 'P0002') return 'Usuário não encontrado.';
  if (code === '23505') return 'Esse aluno já foi convidado.';
  if (code === '22023') return 'Você não pode ser seu próprio aluno.';
  return onlineErrorMessage(e);
}

export function TrainerView({ onOpenStudent, refreshToken = 0 }: TrainerViewProps) {
  const api = useOnlineApi();
  const username = useLiveQuery((r) => r.profile.username(), []).data;
  const [links, setLinks] = useState<CoachLink[] | null>(null);
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);
  const [ending, setEnding] = useState<CoachLink | null>(null);

  const load = useCallback(async () => {
    try {
      setLinks(await api.listCoachLinks());
    } catch (e) {
      setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
      setLinks([]);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const act = async (action: () => Promise<void>, success: string | null, errorText: (e: unknown) => string = onlineErrorMessage) => {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      if (success) setMessage({ text: success, tone: 'success' });
    } catch (e) {
      setMessage({ text: errorText(e), tone: 'danger' });
    } finally {
      setBusy(false);
      await load();
    }
  };

  const sendInvite = () => {
    const name = normalizeUsername(invite);
    if (validateUsername(name)) {
      setMessage({ text: 'Digite o @usuário que o aluno salvou no Perfil (3 a 20 letras minúsculas, números ou _).', tone: 'danger' });
      return;
    }
    void act(async () => {
      await api.inviteStudent(name);
      setInvite('');
    }, `Convite enviado para @${name}.`, inviteErrorMessage);
  };

  const all = links ?? [];
  const received = all.filter((l) => !l.iAmCoach && l.status === 'pending');
  const coaches = all.filter((l) => !l.iAmCoach && l.status === 'active');
  const students = all.filter((l) => l.iAmCoach);

  return (
    <ScreenContainer>
      {username === null ? (
        <Card>
          <AppText tone="muted">Defina seu @usuário no Perfil para receber convites de treinadores.</AppText>
        </Card>
      ) : null}
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}

      {received.length > 0 ? <AppText variant="caption" tone="muted">Convites recebidos</AppText> : null}
      {received.map((l) => (
        <Card key={l.id}>
          <AppText>{`${linkName(l)} quer ser seu treinador`}</AppText>
          <View style={styles.row}>
            <Button label="Aceitar" size="sm" accessibilityLabel={`Aceitar ${linkName(l)}`} disabled={busy} onPress={() => void act(() => api.respondCoachInvite(l.id, true), 'Convite aceito.')} />
            <Button label="Recusar" size="sm" variant="secondary" accessibilityLabel={`Recusar ${linkName(l)}`} disabled={busy} onPress={() => void act(() => api.respondCoachInvite(l.id, false), null)} />
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Meus alunos</AppText>
      <Card>
        <TextField label="Convidar aluno" accessibilityLabel="@usuário do aluno" placeholder="@usuario" autoCapitalize="none" autoCorrect={false} value={invite} onChangeText={setInvite} />
        <Button label="Convidar" icon="person-add-outline" onPress={sendInvite} loading={busy} />
      </Card>
      {links !== null && students.length === 0 ? <AppText tone="muted">Nenhum aluno ainda.</AppText> : null}
      {students.map((l) => (
        <Card key={l.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading">{linkName(l)}</AppText>
              <AppText tone="muted">{l.status === 'active' ? 'Aluno' : 'Aguardando resposta'}</AppText>
            </View>
            {l.status === 'active' ? (
              <Button label="Abrir" size="sm" accessibilityLabel={`Abrir ${linkName(l)}`} onPress={() => onOpenStudent(l.studentId, linkName(l))} />
            ) : null}
            <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Encerrar ${linkName(l)}`} onPress={() => setEnding(l)} />
          </View>
        </Card>
      ))}

      {coaches.length > 0 ? <AppText variant="caption" tone="muted">Meus treinadores</AppText> : null}
      {coaches.map((l) => (
        <Card key={l.id}>
          <View style={styles.row}>
            <AppText variant="heading" style={styles.flex}>{linkName(l)}</AppText>
            <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Encerrar ${linkName(l)}`} onPress={() => setEnding(l)} />
          </View>
        </Card>
      ))}

      <ConfirmDialog
        visible={ending !== null}
        title="Encerrar vínculo?"
        message={
          ending?.iAmCoach
            ? 'O aluno fica com as rotinas que você criou e passa a poder editá-las.'
            : 'As rotinas desse treinador ficam com você e passam a ser editáveis.'
        }
        confirmLabel="Encerrar"
        destructive
        onConfirm={() => {
          const link = ending;
          setEnding(null);
          if (link) void act(() => api.endCoachLink(link.id), 'Vínculo encerrado.');
        }}
        onCancel={() => setEnding(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
```

`app/(app)/(tabs)/trainer.tsx`:

```tsx
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { TrainerView } from '@/features/trainer/TrainerView';

export default function TrainerTab() {
  const router = useRouter();
  const [token, setToken] = useState(0);
  useFocusEffect(useCallback(() => setToken((t) => t + 1), []));
  return (
    <TrainerView
      refreshToken={token}
      onOpenStudent={(studentId, name) => router.push({ pathname: '/student/[studentId]', params: { studentId, name } })}
    />
  );
}
```

A rota `/student/[studentId]` nasce na Task 7. Para o typecheck passar agora, crie `app/(app)/student/[studentId]/index.tsx` como placeholder:

```tsx
import { EmptyState } from '@/ui/components';
export default function StudentScreen() {
  return <EmptyState icon="person-outline" title="Em construção" />;
}
```

Em `app/(app)/(tabs)/_layout.tsx`, antes da aba `profile`, acrescente:

```tsx
      <Tabs.Screen name="trainer" options={{ title: 'Trainer', tabBarIcon: tabIcon('people-outline', 'people') }} />
```

Run: `npx jest src/features/trainer && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/features/trainer/TrainerView.tsx src/features/trainer/__tests__/TrainerView.test.tsx "app/(app)/(tabs)/trainer.tsx" "app/(app)/(tabs)/_layout.tsx" "app/(app)/student/[studentId]/index.tsx"
git commit -m "feat(trainer): aba Trainer com convites e vínculos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Modo somente leitura

**Goal:** Criar `DataState.readOnly`. Com ele ligado, o detalhe do treino e o detalhe do exercício escondem todas as ações de edição, para que a área do aluno reaproveite essas telas.

**Files:**
- Modify: `src/data/DataContext.tsx`, `src/testing/render.tsx`, `src/features/history/HistoryDetailView.tsx`, `src/features/exercises/ExerciseDetailView.tsx`
- Test: `src/features/history/__tests__/ReadOnly.test.tsx`

**Acceptance Criteria:**
- [ ] `DataState` ganha `readOnly?: boolean`. `TestProviders` e `renderWithData` aceitam `readOnly`.
- [ ] Com `readOnly`, o `HistoryDetailView` não mostra "Editar", "Salvar como rotina" nem "Excluir treino", mas mostra os dados.
- [ ] Com `readOnly`, o `ExerciseDetailView` de um exercício personalizado não mostra editar, sugerir, promover nem arquivar, mas mostra o gráfico e os recordes.
- [ ] Sem `readOnly`, nada muda: os testes existentes passam.

**Verify:** `npx jest src/features && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/history/__tests__/ReadOnly.test.tsx`:

```tsx
import { screen } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { HistoryDetailView } from '@/features/history/HistoryDetailView';
import { renderWithData, testRepos } from '@/testing/render';

describe('somente leitura', () => {
  it('detalhe do treino sem ações de edição', async () => {
    const repos = testRepos();
    const id = await finishedWorkout(repos, '2026-11-28T11:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await renderWithData(<HistoryDetailView workoutId={id} onClose={jest.fn()} onDeleted={jest.fn()} onRoutineCreated={jest.fn()} />, { repos, readOnly: true });
    expect(await screen.findByText('Detalhe do treino')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.queryByText('Editar')).toBeNull();
    expect(screen.queryByText('Salvar como rotina')).toBeNull();
    expect(screen.queryByText('Excluir treino')).toBeNull();
  });

  it('detalhe do exercício personalizado sem ações', async () => {
    const repos = testRepos();
    const own = await repos.exercises.create({ name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });
    await renderWithData(<ExerciseDetailView exerciseId={own.id} onClose={jest.fn()} onEdit={jest.fn()} />, { repos, readOnly: true });
    expect(await screen.findByText('Ainda sem recordes')).toBeTruthy();
    for (const label of ['Editar exercício', 'Arquivar exercício', 'Sugerir para o catálogo', 'Promover ao catálogo']) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });
});
```

Run: `npx jest src/features/history/__tests__/ReadOnly.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar**

Em `src/data/DataContext.tsx`, acrescente a `DataState`:

```ts
  /** Dados de outra pessoa (área do aluno): as telas escondem as ações de edição. */
  readOnly?: boolean;
```

Em `src/testing/render.tsx`:
1. Troque `testDataState(repos: Repos): DataState` por `testDataState(repos: Repos, opts: { readOnly?: boolean } = {}): DataState` e acrescente `readOnly: opts.readOnly` ao objeto devolvido.
2. Acrescente `readOnly?: boolean;` a `TestProvidersProps`, desestruture-o em `TestProviders` e use `testDataState(repos, { readOnly })`.
3. Em `renderWithData`, aceite `readOnly?: boolean` nas `opts` e passe `readOnly={opts.readOnly}` a `TestProviders`.

Em `src/features/history/HistoryDetailView.tsx`:
1. Troque `const { repos } = useData();` por `const { repos, readOnly } = useData();`.
2. No `header`, troque a linha do `Button` "Editar/Concluir" por `{readOnly ? null : <Button label={editing ? 'Concluir' : 'Editar'} size="sm" variant={editing ? 'primary' : 'secondary'} onPress={() => setEditing((e) => !e)} />}`.
3. Envolva os botões "Salvar como rotina" e "Excluir treino" com `{readOnly ? null : (<>…</>)}`.

Em `src/features/exercises/ExerciseDetailView.tsx`:
1. Troque `const { repos } = useData();` por `const { repos, readOnly } = useData();`.
2. Troque
   ```tsx
  const isAdmin = role === 'admin';
  const own = exercise.userId !== null;
   ```
   por
   ```tsx
  // Em somente leitura (área do aluno) nenhuma ação aparece.
  const isAdmin = !readOnly && role === 'admin';
  const own = !readOnly && exercise.userId !== null;
   ```
   Assim editar, sugerir, promover e arquivar ficam todos desligados.

Run: `npx jest src/features && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/data/DataContext.tsx src/testing/render.tsx src/features/history/HistoryDetailView.tsx src/features/exercises/ExerciseDetailView.tsx src/features/history/__tests__/ReadOnly.test.tsx
git commit -m "feat(ui): modo somente leitura no detalhe do treino e do exercício

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Área do aluno para o treinador

**Goal:** Ao abrir um aluno, o app carrega a cópia online e a coloca num `DataContext` próprio (memória e `readOnly`). Nele:
- a tela do aluno mostra as rotinas, o histórico e os exercícios treinados;
- o treinador cria e edita as próprias rotinas no aluno pelas RPCs;
- histórico, detalhe do treino e detalhe do exercício são as telas existentes.

**Files:**
- Create: `src/features/trainer/StudentDataProvider.tsx`, `src/features/trainer/student-home.ts`, `src/features/trainer/StudentView.tsx`
- Create: `app/(app)/student/[studentId]/_layout.tsx`, `history.tsx`, `workout/[id].tsx`, `exercise/[id].tsx`, `routine/[id].tsx`, `routine/new.tsx`
- Modify: `app/(app)/student/[studentId]/index.tsx` (substituir inteiro)
- Test: `src/features/trainer/__tests__/student-home.test.ts`, `src/features/trainer/__tests__/StudentView.test.tsx`

**Acceptance Criteria:**
- [ ] O `StudentDataProvider` mostra um indicador de carregamento. Se der erro, mostra "Não foi possível carregar o aluno" com "Tentar de novo".
- [ ] Os repositórios em memória do provider usam a cópia do aluno e o perfil do treinador (unidades), com `readOnly: true`.
- [ ] Neles, `routines.save` e `routines.delete` chamam `coachSaveRoutine` / `coachDeleteRoutine`, e uma rotina salva passa a ter `coachOf = treinador`.
- [ ] `loadStudentHome` devolve:
  - as rotinas, com `mine` = criada pelo treinador e os nomes dos exercícios;
  - o total de treinos finalizados e a data do último;
  - os exercícios com pelo menos uma série concluída, do mais recente para o mais antigo.
- [ ] O `StudentView` mostra o nome do aluno e:
  - em "Rotinas", com "Nova rotina", cada rotina marcada como "Criada por você" (com editar) ou "Do aluno" (sem editar);
  - em "Treinos", o total e "Ver histórico";
  - em "Exercícios treinados", as linhas que abrem o detalhe.
  - "Atualizar" recarrega a cópia.
- [ ] As rotas `/student/[studentId]/…` (index, history, workout/[id], exercise/[id], routine/[id], routine/new) funcionam dentro do provider, com botão de voltar.

**Verify:** `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/trainer/__tests__/student-home.test.ts`:

```ts
import { createMemoryRepos } from '@/data/memory';
import { COACH_ID, coachedRoutine } from '@/data/repositories/contract/coaching-contract';
import { BENCH_ID, GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { loadStudentHome } from '@/features/trainer/student-home';

describe('loadStudentHome', () => {
  it('resume rotinas, treinos e exercícios treinados', async () => {
    const repos = createMemoryRepos({
      userId: 'stu',
      seedExercises: GLOBAL_EXERCISES,
      seedRoutines: [coachedRoutine('r1', 'Push'), { ...coachedRoutine('r2', 'Legs'), position: 1 }],
      routineCoaches: { r1: COACH_ID },
    });
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 60, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, [{ weightKg: 62, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-29T10:00:00.000Z', GLOBAL_EXERCISES[2].id, [{ weightKg: 0, reps: 10, done: false }]);

    const home = await loadStudentHome(repos, COACH_ID);
    expect(home.routines).toEqual([
      { id: 'r1', name: 'Push', mine: true, exerciseNames: ['Supino reto (barra)'] },
      { id: 'r2', name: 'Legs', mine: false, exerciseNames: ['Supino reto (barra)'] },
    ]);
    expect(home.workoutCount).toBe(3);
    expect(home.lastWorkoutAt).toBe('2026-11-29T10:00:00.000Z');
    expect(home.trained).toEqual([{ id: BENCH_ID, name: 'Supino reto (barra)', sessions: 2, lastAt: '2026-11-28T10:00:00.000Z' }]);
  });
});
```

O terceiro treino não tem série concluída, então não entra em `trained`, mas conta em `workoutCount`.

`src/features/trainer/__tests__/StudentView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { coachedRoutine } from '@/data/repositories/contract/coaching-contract';
import { GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { StudentDataProvider } from '@/features/trainer/StudentDataProvider';
import { StudentView } from '@/features/trainer/StudentView';
import { useData } from '@/data/DataContext';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';
import { Button } from '@/ui/components';

const props = { onClose: jest.fn(), onOpenHistory: jest.fn(), onOpenExercise: jest.fn(), onEditRoutine: jest.fn(), onNewRoutine: jest.fn() };

function withStudent() {
  const online = createFakeOnlineApi();
  online.students = {
    stu: {
      exercises: GLOBAL_EXERCISES,
      routines: [coachedRoutine('r1', 'Push'), { ...coachedRoutine('r2', 'Legs'), position: 1 }],
      routineCoaches: { r1: 'me' },
      workouts: [],
    },
  };
  return online;
}

/** Salva uma rotina pelos repositórios do provider, como o RoutineEditor faria. */
function SaveProbe() {
  const { repos } = useData();
  return (
    <>
      <StudentView {...props} />
      <Button label="Salvar teste" onPress={() => void repos.routines.save({ ...coachedRoutine('r3', 'Pull'), position: 2 })} />
    </>
  );
}

describe('área do aluno', () => {
  it('mostra rotinas, marca as do treinador e salva pela API', async () => {
    const online = withStudent();
    await renderWithData(
      <StudentDataProvider studentId="stu" name="@ana" coachId="me">
        <SaveProbe />
      </StudentDataProvider>,
      { online },
    );
    expect(await screen.findByText('@ana')).toBeTruthy();
    expect(screen.getByText('Criada por você')).toBeTruthy();
    expect(screen.getByText('Do aluno')).toBeTruthy();
    expect(screen.getByLabelText('Editar Push')).toBeTruthy();
    expect(screen.queryByLabelText('Editar Legs')).toBeNull();
    expect(screen.getByText('0 treinos finalizados')).toBeTruthy();

    await fireEvent.press(screen.getByText('Salvar teste'));
    await waitFor(() => expect(online.students.stu.routines.map((r) => r.id)).toContain('r3'));
    expect(await screen.findByLabelText('Editar Pull')).toBeTruthy();
  });

  it('erro ao carregar oferece tentar de novo', async () => {
    const online = withStudent();
    online.failWith = new Error('Failed to fetch');
    await renderWithData(
      <StudentDataProvider studentId="stu" name="@ana" coachId="me">
        <StudentView {...props} />
      </StudentDataProvider>,
      { online },
    );
    expect(await screen.findByText('Não foi possível carregar o aluno')).toBeTruthy();
    online.failWith = null;
    await fireEvent.press(screen.getByText('Tentar de novo'));
    expect(await screen.findByText('@ana')).toBeTruthy();
  });
});
```

Run: `npx jest src/features/trainer` → Expected: FAIL

- [ ] **Step 2: Provider e resumo**

`src/features/trainer/StudentDataProvider.tsx`:

```tsx
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { DataContextProvider, useData, type DataState } from '@/data/DataContext';
import { createMemoryRepos } from '@/data/memory';
import type { Repos } from '@/data/repositories/types';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export interface StudentInfo {
  studentId: string;
  name: string;
  /** Id do treinador (usuário atual). */
  coachId: string;
  /** Busca a cópia online de novo. */
  reload: () => void;
}

const StudentContext = createContext<StudentInfo | null>(null);

export function useStudent(): StudentInfo {
  const value = useContext(StudentContext);
  if (!value) throw new Error('useStudent fora de StudentDataProvider');
  return value;
}

export interface StudentDataProviderProps {
  studentId: string;
  name: string;
  coachId: string;
  children: ReactNode;
}

/**
 * Dados de um aluno, lidos online (spec §13) e servidos às telas existentes como repositórios em
 * memória, em modo somente leitura. Só as rotinas gravam, e pelas RPCs do treinador.
 */
export function StudentDataProvider({ studentId, name, coachId, children }: StudentDataProviderProps) {
  const parent = useData();
  const api = useOnlineApi();
  const [state, setState] = useState<{ repos: Repos } | { error: string } | null>(null);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let alive = true;
    setState(null);
    void (async () => {
      try {
        const [data, profile] = await Promise.all([api.fetchStudentData(studentId), parent.repos.profile.get()]);
        const mem = createMemoryRepos({
          userId: studentId,
          seedExercises: data.exercises,
          seedRoutines: data.routines,
          seedWorkouts: data.workouts,
          routineCoaches: data.routineCoaches,
          profile,
        });
        const mine = new Set<string>();
        const repos: Repos = {
          ...mem,
          routines: {
            ...mem.routines,
            async coachOf(id) {
              return mine.has(id) ? coachId : mem.routines.coachOf(id);
            },
            async save(detail) {
              await api.coachSaveRoutine(studentId, detail);
              mine.add(detail.id);
              await mem.routines.save(detail);
            },
            async delete(id) {
              await api.coachDeleteRoutine(id);
              mine.delete(id);
              await mem.routines.delete(id);
            },
          },
        };
        if (alive) setState({ repos });
      } catch (e) {
        if (alive) setState({ error: onlineErrorMessage(e) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [api, parent.repos, studentId, coachId, version]);

  if (state === null) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if ('error' in state) {
    return <EmptyState icon="cloud-offline-outline" title="Não foi possível carregar o aluno" message={state.error} actionLabel="Tentar de novo" onAction={reload} />;
  }
  const value: DataState = { ...parent, repos: state.repos, readOnly: true };
  return (
    <StudentContext.Provider value={{ studentId, name, coachId, reload }}>
      <DataContextProvider value={value}>{children}</DataContextProvider>
    </StudentContext.Provider>
  );
}
```

`src/features/trainer/student-home.ts`:

```ts
import type { Repos } from '@/data/repositories/types';
import { byPosition } from '@/domain/types';

export interface StudentRoutineSummary {
  id: string;
  name: string;
  /** Criada pelo treinador atual (só essas ele edita). */
  mine: boolean;
  exerciseNames: string[];
}

export interface TrainedExercise {
  id: string;
  name: string;
  /** Treinos finalizados com ao menos uma série concluída do exercício. */
  sessions: number;
  lastAt: string;
}

export interface StudentHome {
  routines: StudentRoutineSummary[];
  workoutCount: number;
  lastWorkoutAt: string | null;
  trained: TrainedExercise[];
}

export async function loadStudentHome(repos: Repos, coachId: string): Promise<StudentHome> {
  const [routines, catalog, finished] = await Promise.all([
    repos.routines.list(),
    repos.exercises.list({ includeArchived: true }),
    repos.workouts.listFinished({ limit: 100_000 }),
  ]);
  const names = new Map(catalog.map((e) => [e.id, e.name]));
  const summaries = await Promise.all(
    routines.map(async (r) => {
      const [detail, coach] = await Promise.all([repos.routines.get(r.id), repos.routines.coachOf(r.id)]);
      return {
        id: r.id,
        name: r.name,
        mine: coach === coachId,
        exerciseNames: [...(detail?.exercises ?? [])].sort(byPosition).map((e) => names.get(e.exerciseId) ?? 'Exercício'),
      };
    }),
  );

  const details = await Promise.all(finished.map((w) => repos.workouts.get(w.id)));
  const acc = new Map<string, { sessions: Set<string>; lastAt: string }>();
  for (const w of details) {
    if (!w?.finishedAt) continue;
    for (const we of w.exercises) {
      if (!we.sets.some((s) => s.completedAt !== null)) continue;
      const entry = acc.get(we.exerciseId) ?? { sessions: new Set<string>(), lastAt: w.finishedAt };
      entry.sessions.add(w.id);
      if (w.finishedAt > entry.lastAt) entry.lastAt = w.finishedAt;
      acc.set(we.exerciseId, entry);
    }
  }
  const trained = [...acc]
    .map(([id, e]) => ({ id, name: names.get(id) ?? 'Exercício indisponível', sessions: e.sessions.size, lastAt: e.lastAt }))
    .sort((a, b) => (a.lastAt === b.lastAt ? a.name.localeCompare(b.name, 'pt-BR') : a.lastAt < b.lastAt ? 1 : -1));

  return {
    routines: summaries,
    workoutCount: finished.length,
    lastWorkoutAt: finished[0]?.finishedAt ?? null,
    trained,
  };
}
```

- [ ] **Step 3: Tela do aluno**

`src/features/trainer/StudentView.tsx`:

```tsx
import { Pressable, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { historyDateLabel } from '@/features/history/history-data';
import { AppText, Button, Card, EmptyState, IconButton, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { loadStudentHome } from './student-home';
import { useStudent } from './StudentDataProvider';

export interface StudentViewProps {
  onClose: () => void;
  onOpenHistory: () => void;
  onOpenExercise: (exerciseId: string) => void;
  onEditRoutine: (routineId: string) => void;
  onNewRoutine: () => void;
}

export function StudentView({ onClose, onOpenHistory, onOpenExercise, onEditRoutine, onNewRoutine }: StudentViewProps) {
  const { name, coachId, reload } = useStudent();
  const home = useLiveQuery((r) => loadStudentHome(r, coachId), [coachId]).data;

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>{name}</AppText>
      <IconButton icon="refresh" accessibilityLabel="Atualizar" onPress={reload} />
    </View>
  );

  return (
    <ScreenContainer header={header}>
      <View style={styles.sectionHeader}>
        <AppText variant="caption" tone="muted" style={styles.flex}>Rotinas</AppText>
        <Button label="Nova rotina" icon="add" variant="ghost" size="sm" onPress={onNewRoutine} />
      </View>
      {home && home.routines.length === 0 ? <EmptyState icon="clipboard-outline" title="Nenhuma rotina" message="Crie uma rotina para o aluno usar." /> : null}
      {home?.routines.map((r) => (
        <Card key={r.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading">{r.name}</AppText>
              <AppText variant="label" tone="muted" numberOfLines={2}>{r.exerciseNames.length > 0 ? r.exerciseNames.join(', ') : 'Sem exercícios'}</AppText>
              <AppText variant="label" tone={r.mine ? 'primary' : 'faint'}>{r.mine ? 'Criada por você' : 'Do aluno'}</AppText>
            </View>
            {r.mine ? <IconButton icon="create-outline" accessibilityLabel={`Editar ${r.name}`} onPress={() => onEditRoutine(r.id)} color={colors.text} /> : null}
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Treinos</AppText>
      <Card>
        <AppText variant="heading">{home ? `${home.workoutCount} treinos finalizados` : ' '}</AppText>
        {home?.lastWorkoutAt ? <AppText tone="muted">{`Último: ${historyDateLabel(home.lastWorkoutAt)}`}</AppText> : null}
        <Button label="Ver histórico" variant="secondary" icon="time-outline" onPress={onOpenHistory} />
      </Card>

      <AppText variant="caption" tone="muted">Exercícios treinados</AppText>
      {home && home.trained.length === 0 ? <AppText tone="muted">Nenhuma série concluída ainda.</AppText> : null}
      {home?.trained.map((e) => (
        <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Abrir ${e.name}`} onPress={() => onOpenExercise(e.id)}>
          <Card>
            <AppText variant="heading">{e.name}</AppText>
            <AppText tone="muted">{`${e.sessions} ${e.sessions === 1 ? 'sessão' : 'sessões'} · último ${historyDateLabel(e.lastAt)}`}</AppText>
          </Card>
        </Pressable>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
```

- [ ] **Step 4: Rotas**

`app/(app)/student/[studentId]/_layout.tsx`:

```tsx
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StudentDataProvider } from '@/features/trainer/StudentDataProvider';
import { useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

/** Tudo em /student/[studentId]/… lê a cópia online do aluno (DataContext próprio, somente leitura). */
export default function StudentLayout() {
  const { studentId, name } = useLocalSearchParams<{ studentId: string; name?: string }>();
  // O nome só vem na URL da primeira tela; guarda para as telas internas.
  const [label] = useState(typeof name === 'string' && name ? name : 'Aluno');
  const { user } = useSession();
  if (!user) return null;
  return (
    <StudentDataProvider key={studentId} studentId={studentId} name={label} coachId={user.id}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </StudentDataProvider>
  );
}
```

`app/(app)/student/[studentId]/index.tsx` (substituir inteiro):

```tsx
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StudentView } from '@/features/trainer/StudentView';
import { useStudent } from '@/features/trainer/StudentDataProvider';
import { colors } from '@/ui/theme';

export default function StudentScreen() {
  const router = useRouter();
  const { studentId } = useStudent();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/trainer'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <StudentView
        onClose={close}
        onOpenHistory={() => router.push({ pathname: '/student/[studentId]/history', params: { studentId } })}
        onOpenExercise={(id) => router.push({ pathname: '/student/[studentId]/exercise/[id]', params: { studentId, id } })}
        onEditRoutine={(id) => router.push({ pathname: '/student/[studentId]/routine/[id]', params: { studentId, id } })}
        onNewRoutine={() => router.push({ pathname: '/student/[studentId]/routine/new', params: { studentId } })}
      />
    </SafeAreaView>
  );
}
```

`app/(app)/student/[studentId]/history.tsx`:

```tsx
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HistoryListView } from '@/features/history/HistoryListView';
import { useStudent } from '@/features/trainer/StudentDataProvider';
import { AppText, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

export default function StudentHistoryScreen() {
  const router = useRouter();
  const { studentId, name } = useStudent();
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/student/[studentId]', params: { studentId } }));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
        <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={close} />
        <AppText variant="heading">{`Histórico de ${name}`}</AppText>
      </View>
      <View style={{ flex: 1 }}>
        <HistoryListView onOpen={(id) => router.push({ pathname: '/student/[studentId]/workout/[id]', params: { studentId, id } })} />
      </View>
    </SafeAreaView>
  );
}
```

`app/(app)/student/[studentId]/workout/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HistoryDetailView } from '@/features/history/HistoryDetailView';
import { colors } from '@/ui/theme';

export default function StudentWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const close = () => router.back();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <HistoryDetailView workoutId={id} onClose={close} onDeleted={close} onRoutineCreated={() => undefined} />
    </SafeAreaView>
  );
}
```

`app/(app)/student/[studentId]/exercise/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { colors } from '@/ui/theme';

export default function StudentExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <ExerciseDetailView exerciseId={id} onClose={() => router.back()} />
    </SafeAreaView>
  );
}
```

`app/(app)/student/[studentId]/routine/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import type { RoutineDetail } from '@/domain/types';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { useStudent } from '@/features/trainer/StudentDataProvider';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function StudentRoutineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { coachId } = useStudent();
  const routine = useLiveQuery((r) => r.routines.get(id), [id]);
  const coach = useLiveQuery((r) => r.routines.coachOf(id), [id]).data;
  const [initial, setInitial] = useState<RoutineDetail | null>(null);
  useEffect(() => {
    if (initial === null && routine.data) setInitial(routine.data);
  }, [routine.data, initial]);
  const close = () => router.back();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {coach !== undefined && coach !== coachId && routine.data ? (
        <EmptyState icon="lock-closed-outline" title="Rotina do aluno" message="Só o aluno edita esta rotina." actionLabel="Voltar" onAction={close} />
      ) : initial && coach === coachId ? (
        <RoutineEditor key={initial.id} initial={initial} isNew={false} onSaved={close} onCancel={close} onDeleted={close} />
      ) : routine.data === null ? (
        <EmptyState icon="alert-circle-outline" title="Rotina não encontrada" actionLabel="Voltar" onAction={close} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
    </SafeAreaView>
  );
}
```

`app/(app)/student/[studentId]/routine/new.tsx`:

```tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { emptyRoutine } from '@/features/routines/routine-draft';
import { appNewId } from '@/services/ids';
import { colors } from '@/ui/theme';

export default function StudentNewRoutineScreen() {
  const router = useRouter();
  const [initial] = useState(() => emptyRoutine(appNewId()));
  const close = () => router.back();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <RoutineEditor initial={initial} isNew onSaved={close} onCancel={close} onDeleted={close} />
    </SafeAreaView>
  );
}
```

O `RoutineEditor` mostra "Não foi possível salvar…" quando o `save` falha. Uma falha da RPC (sem rede, vínculo encerrado) cai nesse mesmo caminho, sem código novo.

Run: `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/features/trainer/StudentDataProvider.tsx src/features/trainer/student-home.ts src/features/trainer/StudentView.tsx src/features/trainer/__tests__/student-home.test.ts src/features/trainer/__tests__/StudentView.test.tsx "app/(app)/student"
git commit -m "feat(trainer): área do aluno com rotinas, histórico e progresso

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Implantação e verificação real (manual)

**Goal:** Aplicar as migrations na nuvem e conferir o fluxo completo com duas contas no Opera.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] `npx supabase db push --remote` aplicou as duas migrations.
- [ ] Na conta B (aluno): o `@usuário` foi definido no Perfil.
- [ ] Na conta A (treinador), na aba Trainer: convidou `@B`, e o convite aparece como "Aguardando resposta".
- [ ] Na conta B, na aba Trainer: aceitou o convite, e A aparece em "Meus treinadores".
- [ ] Em A, ao abrir o aluno, a área mostra o histórico, os exercícios treinados e o detalhe do treino sem botões de edição.
- [ ] Em A, "Nova rotina" foi criada e salva no aluno.
- [ ] Em B, a rotina aparece na tela inicial com "Do treinador", sem editar, e inicia um treino normalmente (inclusive offline, depois do sync).
- [ ] Encerrar o vínculo, em qualquer lado, faz a rotina ficar editável para B.

**Verify:** Manual. Registrar o resultado nas notas, na seção "Resultado da verificação do Plano 7".

**Steps:**

- [ ] **Step 1:** `npx.cmd supabase db push --remote`.
- [ ] **Step 2:** `npx expo start --web --clear` e percorra os critérios acima. Use uma janela anônima para a segunda conta.
- [ ] **Step 3:** Registre o resultado e commite:

```bash
git add docs/superpowers/plans/notas-para-plano-2.md
git commit -m "docs: Plano 7 verificado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Cobertura

| Spec §13 (Plano 7) | Onde |
|---|---|
| `@usuário` único | Tasks 0, 2, 3, 4 |
| Convidar, aceitar ou recusar, encerrar | Tasks 0, 3, 5 |
| Rotina vinculada: treinador cria e edita, aluno usa sem editar (RLS) | Tasks 1, 2, 4, 7 |
| Encerrar devolve as rotinas ao aluno | Task 1 |
| Progresso do aluno lido online, telas existentes em somente leitura | Tasks 3, 6, 7 |
| Aba Trainer | Task 5 |
