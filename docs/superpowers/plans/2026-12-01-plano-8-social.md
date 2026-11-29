# App de Treinos — Plano 8: Social

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar o social (spec §13, Plano 8):
- perfil público ou privado;
- seguir pelo `@usuário`, com aprovação quando o perfil é privado;
- aba Feed com os treinos de quem se segue e os próprios;
- curtidas e comentários nos treinos.

**Architecture:**
- **Servidor:** duas migrations testadas com pgTAP.
  - Seguidores: `profiles.is_private`, tabela `follows`, `is_following()`, as RPCs `set_profile_private`, `follow_user`, `respond_follow`, `remove_follow` e `my_follows`, e policies de leitura dos treinos para quem segue.
  - Curtidas e comentários: as tabelas `workout_likes` e `workout_comments`, fechadas ao acesso direto, e as RPCs `feed`, `set_like`, `workout_social`, `list_comments`, `add_comment` e `delete_comment`. Todas conferem `can_view_workout()`.
- **Cliente:** tudo online pela `OnlineApi`. Só `profiles.is_private` sincroniza, para o app mostrar a configuração atual.
  - O Feed é paginado por cursor `(finished_at, id)`.
  - O treino de outra pessoa abre numa tela própria (`SocialWorkoutView`), com as séries, as curtidas e os comentários.
  - O `HistoryDetailView` não é reaproveitado aqui: com um único treino em memória, todo valor apareceria como recorde.

**Tech Stack:** Supabase (Postgres 17, pgTAP), Expo SDK 58 + expo-router, TypeScript, `@supabase/supabase-js`, Jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §13.

---

## Contexto para quem executa

- **Onde:** branch `feat/plano-8-social` (a partir de `feat/plano-7-trainer`), em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Typecheck:** `npx expo customize tsconfig.json && npx tsc --noEmit`. O `customize` regenera os tipos das rotas.
- **Testes JS:** `npx jest`. São 527 passando no início.
- **Testes SQL:**
  - Precisam do Docker. Use `export PATH="/c/Users/Gabriel/AppData/Local/Programs/DockerDesktop/resources/bin:$PATH"` se preciso.
  - Rode `npx supabase db reset && npx supabase test db`.
  - Se o `start` falhar por imagem do PostgREST não encontrada, apague `supabase/.temp/rest-version`.
- **Padrão pgTAP e de funções `security definer`:** igual ao do Plano 7 (`supabase/tests/coach_links.test.sql`). Funções `security definer` ignoram o RLS, então toda checagem de permissão fica dentro delas.
- **Edições em arquivos existentes:** use scripts Python escritos com a ferramenta Write, com `assert old in s` antes de cada troca.
- **Commits:** a mensagem termina com uma linha em branco e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Use `git add` com caminhos explícitos.

## Decisões de detalhe

- O perfil nasce público. Público só dispensa a aprovação: **só quem segue (vínculo aceito) vê os treinos** de alguém.
- Tornar o perfil público aceita os pedidos pendentes. Tornar privado mantém os seguidores atuais.
- O Feed mostra os treinos **finalizados** de quem você segue e os seus próprios (para ver as curtidas e os comentários que você recebeu).
- O volume do cartão do Feed vem do servidor: soma de peso × repetições das séries concluídas que não são aquecimento. O detalhe usa as funções do domínio (`workoutVolume`, `countCompletedSets`).
- Sem notificações push (fora do escopo).

## Estrutura de arquivos

```
supabase/migrations/20261201000000_follows.sql        is_private, follows, is_following, RPCs, leitura por seguidores
supabase/migrations/20261201000100_likes_comments.sql  curtidas, comentários, feed
supabase/tests/follows.test.sql, feed.test.sql
src/data/sql/schema-def.ts, src/data/repositories/types.ts, contract/social-contract.ts
src/data/memory/{store,index,profile}.ts, src/data/sql/profile.ts    ProfileRepo.isPrivate
src/services/social.ts                                 Tipos e conversões (Follow, FeedItem, WorkoutComment)
src/services/online-api.ts, src/testing/fake-online-api.ts
src/features/social/{PeopleView,FeedView,FeedCard,SocialWorkoutView}.tsx, social-errors.ts
app/(app)/(tabs)/feed.tsx, app/(app)/(tabs)/_layout.tsx, app/(app)/social/people.tsx, app/(app)/social/workout/[id].tsx
```

---

### Task 0: Seguidores no servidor

**Goal:** Criar o perfil público ou privado, seguir com aprovação e a leitura dos treinos por quem segue.

**Files:**
- Create: `supabase/migrations/20261201000000_follows.sql`
- Test: `supabase/tests/follows.test.sql`

**Acceptance Criteria:**
- [ ] `follow_user('@usuário')` devolve `active` para perfil público e `pending` para privado.
  - Usuário inexistente falha com P0002.
  - Seguir a si mesmo falha com 22023.
  - Seguir de novo falha com 23505.
- [ ] `respond_follow` só funciona para quem é seguido: aceitar ativa o pedido e recusar o apaga. Qualquer outro usuário recebe P0002.
- [ ] `remove_follow` apaga o vínculo e pode ser chamado por quem segue ou por quem é seguido.
- [ ] `set_profile_private(false)` aceita os pedidos pendentes.
- [ ] `is_following(x)` só é verdadeiro com o vínculo aceito, e só então o usuário lê os treinos, exercícios e séries de `x`.
- [ ] `my_follows()` devolve os vínculos do usuário com o `@usuário` e o nome da outra pessoa, e `i_follow`.

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful.`

**Steps:**

- [ ] **Step 1: Teste (falha)**

`supabase/tests/follows.test.sql`:

```sql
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
```

Run: `npx supabase test db` → Expected: FAIL (coluna `is_private` inexistente)

- [ ] **Step 2: Migration**

`supabase/migrations/20261201000000_follows.sql`:

```sql
-- Social (spec §13, Plano 8): perfil público/privado e seguidores. Online (não sincroniza),
-- exceto profiles.is_private, que o app lê do perfil sincronizado.
alter table public.profiles add column is_private boolean not null default false;

create table public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references auth.users (id) on delete cascade,
  followee_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'active')),
  created_at timestamptz not null default now(),
  unique (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

-- Acesso só pelas funções abaixo.
alter table public.follows enable row level security;
revoke all on public.follows from anon, authenticated;

create or replace function public.is_following(p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.follows
    where follower_id = (select auth.uid()) and followee_id = p_target and status = 'active');
$$;

create or replace function public.set_profile_private(p_private boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set is_private = p_private where id = (select auth.uid());
  if not p_private then
    update public.follows set status = 'active' where followee_id = (select auth.uid()) and status = 'pending';
  end if;
end $$;

create or replace function public.follow_user(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_target uuid;
  v_private boolean;
  v_status text;
begin
  select id, is_private into v_target, v_private from public.profiles where username = lower(trim(both '@ ' from p_username));
  if v_target is null then
    raise exception 'Usuário não encontrado' using errcode = 'P0002';
  end if;
  if v_target = (select auth.uid()) then
    raise exception 'Você não pode seguir a si mesmo' using errcode = '22023';
  end if;
  v_status := case when v_private then 'pending' else 'active' end;
  insert into public.follows (follower_id, followee_id, status) values ((select auth.uid()), v_target, v_status);
  return v_status;
end $$;

create or replace function public.respond_follow(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_accept then
    update public.follows set status = 'active'
     where id = p_id and followee_id = (select auth.uid()) and status = 'pending';
  else
    delete from public.follows
     where id = p_id and followee_id = (select auth.uid()) and status = 'pending';
  end if;
  if not found then
    raise exception 'Pedido não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.remove_follow(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.follows
   where id = p_id and (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));
  if not found then
    raise exception 'Vínculo não encontrado' using errcode = 'P0002';
  end if;
end $$;

create or replace function public.my_follows()
returns table (id uuid, follower_id uuid, followee_id uuid, status text, created_at timestamptz,
               other_username text, other_display_name text, i_follow boolean)
language sql stable security definer set search_path = '' as $$
  select f.id, f.follower_id, f.followee_id, f.status, f.created_at, p.username, p.display_name,
         f.follower_id = (select auth.uid())
    from public.follows f
    join public.profiles p on p.id = case when f.follower_id = (select auth.uid()) then f.followee_id else f.follower_id end
   where f.follower_id = (select auth.uid()) or f.followee_id = (select auth.uid())
   order by f.created_at;
$$;

-- Quem segue (aceito) lê os treinos e os exercícios personalizados de quem é seguido.
do $$
declare t text;
begin
  foreach t in array array['workouts', 'workout_exercises', 'workout_sets'] loop
    execute format('create policy %I on public.%I for select to authenticated using (public.is_following(user_id))', t || '_follower_select', t);
  end loop;
end $$;
create policy exercises_follower_select on public.exercises for select to authenticated
  using (user_id is not null and public.is_following(user_id));

do $$
declare f text;
begin
  foreach f in array array['is_following(uuid)', 'set_profile_private(boolean)', 'follow_user(text)', 'respond_follow(uuid, boolean)', 'remove_follow(uuid)', 'my_follows()'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
```

Run: `npx supabase db reset && npx supabase test db` → Expected: `All tests successful.`

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261201000000_follows.sql supabase/tests/follows.test.sql
git commit -m "feat(db): seguidores com perfil público ou privado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Feed, curtidas e comentários no servidor

**Goal:** Criar as curtidas e os comentários e a função `feed`, que devolve os treinos finalizados visíveis com o resumo e as contagens.

**Files:**
- Create: `supabase/migrations/20261201000100_likes_comments.sql`
- Test: `supabase/tests/feed.test.sql`

**Acceptance Criteria:**
- [ ] `feed(antes_finished, antes_id, limite)` devolve os treinos finalizados do usuário e de quem ele segue, em `finished_at DESC, id DESC`, paginados pelo cursor.
  - Cada linha traz autor, nome, exercícios em ordem, séries concluídas, volume (peso × repetições das séries concluídas que não são aquecimento), curtidas, comentários e `liked_by_me`.
  - Treinos não finalizados e de quem não é seguido ficam de fora.
- [ ] `set_like(treino, true/false)` é idempotente. Sem acesso ao treino, falha com 42501.
- [ ] `add_comment` grava o texto aparado (1 a 500 caracteres). Sem acesso, falha com 42501.
- [ ] `list_comments` devolve os comentários em ordem, com o autor e `can_delete`. Sem acesso, devolve vazio.
- [ ] `delete_comment` funciona para o autor do comentário ou para o dono do treino. Qualquer outro usuário recebe P0002.
- [ ] `workout_social(treino)` devolve `like_count` e `liked_by_me`.

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful.`

**Steps:**

- [ ] **Step 1: Teste (falha)**

`supabase/tests/feed.test.sql`:

```sql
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
```

Run: `npx supabase test db` → Expected: FAIL

- [ ] **Step 2: Migration**

`supabase/migrations/20261201000100_likes_comments.sql`:

```sql
-- Curtidas e comentários (spec §13, Plano 8). Acesso só pelas funções abaixo.
create table public.workout_likes (
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (workout_id, user_id)
);

create table public.workout_comments (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null references public.workouts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index workout_comments_workout_idx on public.workout_comments (workout_id, created_at);

alter table public.workout_likes enable row level security;
alter table public.workout_comments enable row level security;
revoke all on public.workout_likes, public.workout_comments from anon, authenticated;

-- Treino finalizado do próprio usuário ou de quem ele segue (aceito).
create or replace function public.can_view_workout(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workouts w
    where w.id = p_workout and w.finished_at is not null
      and (w.user_id = (select auth.uid()) or public.is_following(w.user_id)));
$$;

create or replace function public.feed(p_before_finished timestamptz, p_before_id uuid, p_limit int)
returns table (id uuid, user_id uuid, username text, display_name text, name text, notes text,
               started_at timestamptz, finished_at timestamptz, exercise_names text[], completed_sets int,
               volume_kg numeric, like_count int, comment_count int, liked_by_me boolean)
language sql stable security definer set search_path = '' as $$
  select w.id, w.user_id, p.username, p.display_name, w.name, w.notes, w.started_at, w.finished_at,
         coalesce((select array_agg(e.name order by we.position)
                     from public.workout_exercises we join public.exercises e on e.id = we.exercise_id
                    where we.workout_id = w.id), '{}'),
         (select count(*)::int from public.workout_sets s join public.workout_exercises we on we.id = s.workout_exercise_id
           where we.workout_id = w.id and s.completed_at is not null),
         coalesce((select sum(s.weight_kg * s.reps) from public.workout_sets s join public.workout_exercises we on we.id = s.workout_exercise_id
                    where we.workout_id = w.id and s.completed_at is not null and s.set_type <> 'warmup'
                      and s.weight_kg is not null and s.reps is not null), 0),
         (select count(*)::int from public.workout_likes l where l.workout_id = w.id),
         (select count(*)::int from public.workout_comments c where c.workout_id = w.id),
         exists (select 1 from public.workout_likes l where l.workout_id = w.id and l.user_id = (select auth.uid()))
    from public.workouts w
    join public.profiles p on p.id = w.user_id
   where w.finished_at is not null
     and (w.user_id = (select auth.uid()) or public.is_following(w.user_id))
     and (p_before_finished is null or (w.finished_at, w.id) < (p_before_finished, p_before_id))
   order by w.finished_at desc, w.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

create or replace function public.set_like(p_workout uuid, p_liked boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.can_view_workout(p_workout) then
    raise exception 'Treino indisponível' using errcode = '42501';
  end if;
  if p_liked then
    insert into public.workout_likes (workout_id, user_id) values (p_workout, (select auth.uid())) on conflict do nothing;
  else
    delete from public.workout_likes where workout_id = p_workout and user_id = (select auth.uid());
  end if;
end $$;

create or replace function public.workout_social(p_workout uuid)
returns table (like_count int, liked_by_me boolean)
language sql stable security definer set search_path = '' as $$
  select (select count(*)::int from public.workout_likes where workout_id = p_workout),
         exists (select 1 from public.workout_likes where workout_id = p_workout and user_id = (select auth.uid()))
   where public.can_view_workout(p_workout);
$$;

create or replace function public.add_comment(p_workout uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.can_view_workout(p_workout) then
    raise exception 'Treino indisponível' using errcode = '42501';
  end if;
  insert into public.workout_comments (workout_id, user_id, body)
  values (p_workout, (select auth.uid()), trim(p_body)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.list_comments(p_workout uuid)
returns table (id uuid, user_id uuid, username text, display_name text, body text, created_at timestamptz, can_delete boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.user_id, p.username, p.display_name, c.body, c.created_at,
         c.user_id = (select auth.uid()) or w.user_id = (select auth.uid())
    from public.workout_comments c
    join public.workouts w on w.id = c.workout_id
    join public.profiles p on p.id = c.user_id
   where c.workout_id = p_workout and public.can_view_workout(p_workout)
   order by c.created_at, c.id;
$$;

create or replace function public.delete_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.workout_comments c
   where c.id = p_id
     and (c.user_id = (select auth.uid())
          or exists (select 1 from public.workouts w where w.id = c.workout_id and w.user_id = (select auth.uid())));
  if not found then
    raise exception 'Comentário não encontrado' using errcode = 'P0002';
  end if;
end $$;

do $$
declare f text;
begin
  foreach f in array array['can_view_workout(uuid)', 'feed(timestamptz, uuid, int)', 'set_like(uuid, boolean)', 'workout_social(uuid)',
                           'add_comment(uuid, text)', 'list_comments(uuid)', 'delete_comment(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
```

Run: `npx supabase db reset && npx supabase test db` → Expected: `All tests successful.`

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20261201000100_likes_comments.sql supabase/tests/feed.test.sql
git commit -m "feat(db): feed, curtidas e comentários

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Perfil privado nos repositórios

**Goal:** Sincronizar `profiles.is_private` e expor `profile.isPrivate()`.

**Files:**
- Modify: `src/data/sql/schema-def.ts`, `src/data/repositories/types.ts`, `src/data/memory/store.ts`, `src/data/memory/index.ts`, `src/data/memory/profile.ts`, `src/data/sql/profile.ts`
- Create: `src/data/repositories/contract/social-contract.ts`
- Test: `src/data/memory/__tests__/social.test.ts`, `src/data/sql/__tests__/social.test.ts`

**Acceptance Criteria:**
- [ ] `schema-def` ganha `profiles.is_private` (`integer`; o PowerSync entrega booleano como 0/1), e o teste de paridade continua passando.
- [ ] `profile.isPrivate()` devolve `false` sem linha de perfil e `true` quando o perfil é privado.
- [ ] `createMemoryRepos` aceita `isPrivate`, e o contrato passa na memória e no SQL.

**Verify:** `npx jest src/data && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Tipos, contrato e testes (falham)**

Em `src/data/repositories/types.ts`:
- Em `ProfileRepo`, depois de `username()`:
  ```ts
    /** Perfil privado (seguir exige aprovação). Gravado online por `OnlineApi.setPrivate`. */
    isPrivate(): Promise<boolean>;
  ```
- Em `ReposFactory`, acrescente `isPrivate?: boolean;` às opções.

Em `src/data/sql/schema-def.ts`, na tabela `profiles`, acrescente `is_private: 'integer'`.

`src/data/repositories/contract/social-contract.ts`:

```ts
import type { ReposFactory } from '../types';
import { SEED_EXERCISES, USER_ID } from './fixtures';

export function describeSocialContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — perfil privado`, () => {
    it('público por padrão e privado quando sincronizado assim', async () => {
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES })).profile.isPrivate()).toBe(false);
      expect(await (await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES, isPrivate: true })).profile.isPrivate()).toBe(true);
    });
  });
}
```

`src/data/memory/__tests__/social.test.ts`:

```ts
import { createMemoryRepos } from '@/data/memory';
import { describeSocialContract } from '@/data/repositories/contract/social-contract';

describeSocialContract('memória', async ({ userId, seedExercises, isPrivate }) => createMemoryRepos({ userId, seedExercises, isPrivate }));
```

`src/data/sql/__tests__/social.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeSocialContract } from '@/data/repositories/contract/social-contract';

describeSocialContract('sql', async ({ userId, seedExercises: seed, isPrivate }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  if (isPrivate) await db.execute('INSERT INTO profiles (id, is_private) VALUES (?, 1)', [userId]);
  return createSqlRepos({ db, userId });
});
```

Run: `npx jest src/data` → Expected: FAIL

- [ ] **Step 2: Implementar**

- Em `src/data/memory/store.ts`, acrescente a `MemoryStore` `isPrivate?: boolean;`, com o comentário `/** Perfil privado sincronizado (ausente = público). */`.
- Em `src/data/memory/index.ts`, acrescente `isPrivate?: boolean;` a `MemoryReposOptions` e `isPrivate: opts.isPrivate,` ao `store`.
- Em `src/data/memory/profile.ts`, acrescente ao objeto devolvido:
  ```ts
    async isPrivate() {
      return store.isPrivate === true;
    },
  ```
- Em `src/data/sql/profile.ts`, acrescente ao objeto devolvido:
  ```ts
    async isPrivate() {
      const row = await db.getOptional<{ is_private: number | boolean | null }>('SELECT is_private FROM profiles WHERE id = ?', [userId]);
      return row?.is_private === 1 || row?.is_private === true;
    },
  ```

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/data/sql/schema-def.ts src/data/repositories/types.ts src/data/repositories/contract/social-contract.ts src/data/memory/store.ts src/data/memory/index.ts src/data/memory/profile.ts src/data/sql/profile.ts src/data/memory/__tests__/social.test.ts src/data/sql/__tests__/social.test.ts
git commit -m "feat(data): perfil privado sincronizado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: API online do social

**Goal:** Criar os tipos e as conversões do social e estender a `OnlineApi` (Supabase e fake) com seguidores, feed, curtidas, comentários e a leitura de um treino.

**Files:**
- Create: `src/services/social.ts`, `src/features/social/social-errors.ts`
- Modify: `src/services/online-api.ts`, `src/testing/fake-online-api.ts`
- Test: `src/services/__tests__/social.test.ts`

**Acceptance Criteria:**
- [ ] `toFollow`, `toFeedItem` e `toComment` convertem as linhas das RPCs: timestamps canônicos, números convertidos e `authorName` com `@usuário`, o nome ou "Sem nome".
- [ ] A `OnlineApi` ganha `setPrivate`, `followUser`, `respondFollow`, `removeFollow`, `listFollows`, `feed`, `setLike`, `workoutSocial`, `listComments`, `addComment`, `deleteComment` e `fetchWorkout`, implementados no Supabase e no fake.
- [ ] `followErrorMessage` traduz P0002, 23505 e 22023.

**Verify:** `npx jest src/services && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/services/__tests__/social.test.ts`:

```ts
import { followErrorMessage } from '@/features/social/social-errors';
import { toComment, toFeedItem, toFollow } from '@/services/social';
import { createFakeOnlineApi } from '@/testing/fake-online-api';

describe('social: conversões', () => {
  it('follow, feed e comentário', () => {
    expect(toFollow({ id: 'f1', follower_id: 'me', followee_id: 'b', status: 'pending', created_at: '2026-12-01 10:00:00+00', other_username: 'bia', other_display_name: 'Bia', i_follow: true }))
      .toEqual({ id: 'f1', followerId: 'me', followeeId: 'b', status: 'pending', createdAt: '2026-12-01T10:00:00.000Z', name: '@bia', iFollow: true });
    expect(toFeedItem({
      id: 'w1', user_id: 'b', username: null, display_name: 'Bia', name: 'Push', notes: '', started_at: '2026-12-01T10:00:00+00:00', finished_at: '2026-12-01T11:00:00+00:00',
      exercise_names: ['Supino'], completed_sets: 3, volume_kg: '480.00', like_count: 2, comment_count: 1, liked_by_me: false,
    })).toEqual({
      id: 'w1', userId: 'b', authorName: 'Bia', name: 'Push', notes: '', startedAt: '2026-12-01T10:00:00.000Z', finishedAt: '2026-12-01T11:00:00.000Z',
      exerciseNames: ['Supino'], completedSets: 3, volumeKg: 480, likeCount: 2, commentCount: 1, likedByMe: false,
    });
    expect(toComment({ id: 'c1', user_id: 'a', username: 'ana', display_name: '', body: 'Boa!', created_at: '2026-12-01T12:00:00Z', can_delete: true }))
      .toEqual({ id: 'c1', userId: 'a', authorName: '@ana', body: 'Boa!', createdAt: '2026-12-01T12:00:00.000Z', canDelete: true });
  });

  it('mensagens de erro ao seguir', () => {
    expect(followErrorMessage(Object.assign(new Error('x'), { code: 'P0002' }))).toBe('Usuário não encontrado.');
    expect(followErrorMessage(Object.assign(new Error('x'), { code: '23505' }))).toBe('Você já segue ou já pediu para seguir essa pessoa.');
    expect(followErrorMessage(Object.assign(new Error('x'), { code: '22023' }))).toBe('Você não pode seguir a si mesmo.');
  });

  it('fake: seguir, feed, curtir e comentar', async () => {
    const api = createFakeOnlineApi();
    api.knownUsers = { bia: { id: 'b', displayName: 'Bia', isPrivate: true }, caio: { id: 'c', displayName: 'Caio' } };
    expect(await api.followUser('@Caio')).toBe('active');
    expect(await api.followUser('bia')).toBe('pending');
    await expect(api.followUser('caio')).rejects.toMatchObject({ code: '23505' });
    expect((await api.listFollows()).map((f) => `${f.name}:${f.status}`)).toEqual(['@caio:active', '@bia:pending']);

    api.feedItems = [
      { id: 'w1', userId: 'c', authorName: '@caio', name: 'A', notes: '', startedAt: '2026-12-01T09:00:00.000Z', finishedAt: '2026-12-01T10:00:00.000Z', exerciseNames: [], completedSets: 0, volumeKg: 0, likeCount: 0, commentCount: 0, likedByMe: false },
      { id: 'w2', userId: 'c', authorName: '@caio', name: 'B', notes: '', startedAt: '2026-12-02T09:00:00.000Z', finishedAt: '2026-12-02T10:00:00.000Z', exerciseNames: [], completedSets: 0, volumeKg: 0, likeCount: 0, commentCount: 0, likedByMe: false },
    ];
    const first = await api.feed({ limit: 1 });
    expect(first.map((i) => i.name)).toEqual(['B']);
    expect((await api.feed({ limit: 1, before: { finishedAt: first[0].finishedAt, id: first[0].id } })).map((i) => i.name)).toEqual(['A']);

    await api.setLike('w1', true);
    expect(await api.workoutSocial('w1')).toEqual({ likeCount: 1, likedByMe: true });
    await api.addComment('w1', ' Boa! ');
    const [comment] = await api.listComments('w1');
    expect(comment).toMatchObject({ body: 'Boa!', canDelete: true });
    await api.deleteComment(comment.id);
    expect(await api.listComments('w1')).toEqual([]);
  });
});
```

Run: `npx jest src/services/__tests__/social.test.ts` → Expected: FAIL

- [ ] **Step 2: Tipos e conversões**

`src/services/social.ts`:

```ts
import { toCanonicalIso } from '@/data/sql/timestamps';
import type { Exercise, WorkoutDetail } from '@/domain/types';
import type { PgRow } from './student-data';

export type FollowStatus = 'pending' | 'active';

export interface Follow {
  id: string;
  followerId: string;
  followeeId: string;
  status: FollowStatus;
  createdAt: string;
  /** `@usuário` (ou nome) da outra pessoa do vínculo. */
  name: string;
  /** `true` quando o usuário atual é quem segue. */
  iFollow: boolean;
}

export interface FeedItem {
  id: string;
  userId: string;
  authorName: string;
  name: string;
  notes: string;
  startedAt: string;
  finishedAt: string;
  exerciseNames: string[];
  completedSets: number;
  volumeKg: number;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
}

export interface FeedCursor {
  finishedAt: string;
  id: string;
}

export interface WorkoutComment {
  id: string;
  userId: string;
  authorName: string;
  body: string;
  createdAt: string;
  canDelete: boolean;
}

export interface WorkoutSocial {
  likeCount: number;
  likedByMe: boolean;
}

/** Treino de outra pessoa (ou o próprio), lido online, com os exercícios que ele usa. */
export interface SocialWorkout {
  workout: WorkoutDetail;
  exercises: Exercise[];
}

export function personName(username: unknown, displayName: unknown): string {
  if (typeof username === 'string' && username) return `@${username}`;
  return (typeof displayName === 'string' ? displayName.trim() : '') || 'Sem nome';
}

export const toFollow = (r: PgRow): Follow => ({
  id: String(r.id),
  followerId: String(r.follower_id),
  followeeId: String(r.followee_id),
  status: r.status === 'active' ? 'active' : 'pending',
  createdAt: toCanonicalIso(String(r.created_at)),
  name: personName(r.other_username, r.other_display_name),
  iFollow: r.i_follow === true,
});

export const toFeedItem = (r: PgRow): FeedItem => ({
  id: String(r.id),
  userId: String(r.user_id),
  authorName: personName(r.username, r.display_name),
  name: typeof r.name === 'string' ? r.name : '',
  notes: typeof r.notes === 'string' ? r.notes : '',
  startedAt: toCanonicalIso(String(r.started_at)),
  finishedAt: toCanonicalIso(String(r.finished_at)),
  exerciseNames: Array.isArray(r.exercise_names) ? r.exercise_names.map(String) : [],
  completedSets: Number(r.completed_sets ?? 0),
  volumeKg: Number(r.volume_kg ?? 0),
  likeCount: Number(r.like_count ?? 0),
  commentCount: Number(r.comment_count ?? 0),
  likedByMe: r.liked_by_me === true,
});

export const toComment = (r: PgRow): WorkoutComment => ({
  id: String(r.id),
  userId: String(r.user_id),
  authorName: personName(r.username, r.display_name),
  body: typeof r.body === 'string' ? r.body : '',
  createdAt: toCanonicalIso(String(r.created_at)),
  canDelete: r.can_delete === true,
});
```

`src/features/social/social-errors.ts`:

```ts
import { onlineErrorMessage } from '@/services/online-api';

export function followErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === 'P0002') return 'Usuário não encontrado.';
  if (code === '23505') return 'Você já segue ou já pediu para seguir essa pessoa.';
  if (code === '22023') return 'Você não pode seguir a si mesmo.';
  return onlineErrorMessage(e);
}
```

- [ ] **Step 3: OnlineApi**

Em `src/services/online-api.ts`:
1. Importe `import { toComment, toFeedItem, toFollow, type FeedCursor, type FeedItem, type Follow, type FollowStatus, type SocialWorkout, type WorkoutComment, type WorkoutSocial } from './social';`.
2. Acrescente à `interface OnlineApi`:
   ```ts
     setPrivate(isPrivate: boolean): Promise<void>;
     /** Devolve `active` (perfil público) ou `pending` (privado). P0002, 23505, 22023 como em follow_user. */
     followUser(username: string): Promise<FollowStatus>;
     respondFollow(followId: string, accept: boolean): Promise<void>;
     removeFollow(followId: string): Promise<void>;
     listFollows(): Promise<Follow[]>;
     /** Treinos finalizados visíveis, `finishedAt DESC, id DESC`. `before` = último item da página anterior. */
     feed(opts: { limit: number; before?: FeedCursor }): Promise<FeedItem[]>;
     setLike(workoutId: string, liked: boolean): Promise<void>;
     workoutSocial(workoutId: string): Promise<WorkoutSocial>;
     listComments(workoutId: string): Promise<WorkoutComment[]>;
     addComment(workoutId: string, body: string): Promise<void>;
     deleteComment(commentId: string): Promise<void>;
     /** `null` se o treino não existe ou não é visível. */
     fetchWorkout(workoutId: string): Promise<SocialWorkout | null>;
   ```
3. Acrescente ao objeto de `supabaseOnlineApi`:
   ```ts
       async setPrivate(isPrivate) {
         check((await client.rpc('set_profile_private', { p_private: isPrivate })).error);
       },
       async followUser(username) {
         const { data, error } = await client.rpc('follow_user', { p_username: username });
         check(error);
         return data === 'active' ? 'active' : 'pending';
       },
       async respondFollow(followId, accept) {
         check((await client.rpc('respond_follow', { p_id: followId, p_accept: accept })).error);
       },
       async removeFollow(followId) {
         check((await client.rpc('remove_follow', { p_id: followId })).error);
       },
       async listFollows() {
         const { data, error } = await client.rpc('my_follows');
         check(error);
         return ((data ?? []) as PgRow[]).map(toFollow);
       },
       async feed({ limit, before }) {
         const { data, error } = await client.rpc('feed', {
           p_before_finished: before?.finishedAt ?? null,
           p_before_id: before?.id ?? null,
           p_limit: limit,
         });
         check(error);
         return ((data ?? []) as PgRow[]).map(toFeedItem);
       },
       async setLike(workoutId, liked) {
         check((await client.rpc('set_like', { p_workout: workoutId, p_liked: liked })).error);
       },
       async workoutSocial(workoutId) {
         const { data, error } = await client.rpc('workout_social', { p_workout: workoutId });
         check(error);
         const row = ((data ?? []) as PgRow[])[0];
         return { likeCount: Number(row?.like_count ?? 0), likedByMe: row?.liked_by_me === true };
       },
       async listComments(workoutId) {
         const { data, error } = await client.rpc('list_comments', { p_workout: workoutId });
         check(error);
         return ((data ?? []) as PgRow[]).map(toComment);
       },
       async addComment(workoutId, body) {
         check((await client.rpc('add_comment', { p_workout: workoutId, p_body: body })).error);
       },
       async deleteComment(commentId) {
         check((await client.rpc('delete_comment', { p_id: commentId })).error);
       },
       async fetchWorkout(workoutId) {
         const { data: workout, error } = await client.from('workouts').select('*').eq('id', workoutId).not('finished_at', 'is', null).maybeSingle();
         check(error);
         if (!workout) return null;
         const workoutExercises = await fetchAll((from, to) => client.from('workout_exercises').select('*').eq('workout_id', workoutId).order('id').range(from, to));
         const ids = workoutExercises.map((r) => String(r.id));
         const exerciseIds = [...new Set(workoutExercises.map((r) => String(r.exercise_id)))];
         const [workoutSets, exercises] = await Promise.all([
           ids.length === 0 ? Promise.resolve([] as PgRow[]) : fetchAll((from, to) => client.from('workout_sets').select('*').in('workout_exercise_id', ids).order('id').range(from, to)),
           exerciseIds.length === 0 ? Promise.resolve([] as PgRow[]) : fetchAll((from, to) => client.from('exercises').select('*').in('id', exerciseIds).order('id').range(from, to)),
         ]);
         const data = buildStudentData({ exercises, routines: [], routineExercises: [], routineSets: [], workouts: [workout as PgRow], workoutExercises, workoutSets });
         return data.workouts[0] ? { workout: data.workouts[0], exercises: data.exercises } : null;
       },
   ```

- [ ] **Step 4: Fake**

Em `src/testing/fake-online-api.ts`:
1. Importe `import type { FeedItem, Follow, SocialWorkout, WorkoutComment } from '@/services/social';`.
2. Troque o tipo de `knownUsers` para `Record<string, { id: string; displayName: string; isPrivate?: boolean }>`.
3. Acrescente a `FakeOnlineApi`:
   ```ts
     isPrivate: boolean;
     follows: Follow[];
     feedItems: FeedItem[];
     /** workoutId → comentários. */
     comments: Record<string, WorkoutComment[]>;
     /** workoutId → treino devolvido por fetchWorkout. */
     socialWorkouts: Record<string, SocialWorkout>;
   ```
4. Acrescente os campos iniciais `isPrivate: false, follows: [], feedItems: [], comments: {}, socialWorkouts: {},` e os métodos:
   ```ts
       async setPrivate(isPrivate) {
         if (api.failWith) throw api.failWith;
         api.isPrivate = isPrivate;
         if (!isPrivate) for (const f of api.follows) if (!f.iFollow) f.status = 'active';
       },
       async followUser(username) {
         if (api.failWith) throw api.failWith;
         const value = username.trim().replace(/^@/, '').toLowerCase();
         const user = api.knownUsers[value];
         if (!user) throw Object.assign(new Error('Usuário não encontrado'), { code: 'P0002' });
         if (api.follows.some((f) => f.iFollow && f.followeeId === user.id)) throw Object.assign(new Error('duplicate'), { code: '23505' });
         const status = user.isPrivate ? 'pending' : 'active';
         api.follows.push({ id: `follow-${++seq}`, followerId: 'me', followeeId: user.id, status, createdAt: now().toISOString(), name: `@${value}`, iFollow: true });
         return status;
       },
       async respondFollow(followId, accept) {
         if (api.failWith) throw api.failWith;
         const f = api.follows.find((x) => x.id === followId && !x.iFollow && x.status === 'pending');
         if (!f) throw Object.assign(new Error('Pedido não encontrado'), { code: 'P0002' });
         if (accept) f.status = 'active';
         else api.follows = api.follows.filter((x) => x.id !== followId);
       },
       async removeFollow(followId) {
         if (api.failWith) throw api.failWith;
         api.follows = api.follows.filter((x) => x.id !== followId);
       },
       async listFollows() {
         if (api.failWith) throw api.failWith;
         return api.follows.map((f) => ({ ...f }));
       },
       async feed({ limit, before }) {
         if (api.failWith) throw api.failWith;
         const key = (i: { finishedAt: string; id: string }) => `${i.finishedAt}|${i.id}`;
         return [...api.feedItems]
           .sort((a, b) => (key(a) < key(b) ? 1 : -1))
           .filter((i) => !before || key(i) < key(before))
           .slice(0, limit)
           .map((i) => ({ ...i }));
       },
       async setLike(workoutId, liked) {
         if (api.failWith) throw api.failWith;
         let item = api.feedItems.find((i) => i.id === workoutId);
         if (!item) {
           item = { id: workoutId, userId: 'x', authorName: 'x', name: '', notes: '', startedAt: now().toISOString(), finishedAt: now().toISOString(), exerciseNames: [], completedSets: 0, volumeKg: 0, likeCount: 0, commentCount: 0, likedByMe: false };
           api.feedItems.push(item);
         }
         if (item.likedByMe !== liked) item.likeCount += liked ? 1 : -1;
         item.likedByMe = liked;
       },
       async workoutSocial(workoutId) {
         if (api.failWith) throw api.failWith;
         const item = api.feedItems.find((i) => i.id === workoutId);
         return { likeCount: item?.likeCount ?? 0, likedByMe: item?.likedByMe ?? false };
       },
       async listComments(workoutId) {
         if (api.failWith) throw api.failWith;
         return (api.comments[workoutId] ?? []).map((c) => ({ ...c }));
       },
       async addComment(workoutId, body) {
         if (api.failWith) throw api.failWith;
         const list = (api.comments[workoutId] ??= []);
         list.push({ id: `comment-${++seq}`, userId: 'me', authorName: '@eu', body: body.trim(), createdAt: new Date(now().getTime() + seq).toISOString(), canDelete: true });
         const item = api.feedItems.find((i) => i.id === workoutId);
         if (item) item.commentCount += 1;
       },
       async deleteComment(commentId) {
         if (api.failWith) throw api.failWith;
         for (const [workoutId, list] of Object.entries(api.comments)) {
           if (list.some((c) => c.id === commentId)) {
             api.comments[workoutId] = list.filter((c) => c.id !== commentId);
             const item = api.feedItems.find((i) => i.id === workoutId);
             if (item) item.commentCount -= 1;
           }
         }
       },
       async fetchWorkout(workoutId) {
         if (api.failWith) throw api.failWith;
         const found = api.socialWorkouts[workoutId];
         return found ? (JSON.parse(JSON.stringify(found)) as SocialWorkout) : null;
       },
   ```

Run: `npx jest src/services && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/services/social.ts src/features/social/social-errors.ts src/services/online-api.ts src/testing/fake-online-api.ts src/services/__tests__/social.test.ts
git commit -m "feat(online): API do social (seguidores, feed, curtidas, comentários)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Tela Pessoas

**Goal:** Criar a tela onde o usuário:
- liga e desliga o perfil privado;
- segue pelo `@usuário`;
- responde aos pedidos recebidos;
- deixa de seguir alguém ou remove um seguidor.

**Files:**
- Create: `src/features/social/PeopleView.tsx`, `app/(app)/social/people.tsx`
- Test: `src/features/social/__tests__/PeopleView.test.tsx`

**Acceptance Criteria:**
- [ ] O chip "Perfil privado" mostra o valor atual (sincronizado ou recém-salvo) e alterna pela `OnlineApi`.
- [ ] "Seguir" mostra "Agora você segue @x." (perfil público) ou "Pedido enviado para @x." (privado). Os erros vêm de `followErrorMessage`.
- [ ] Em "Pedidos para seguir você" há "Aceitar" e "Recusar".
- [ ] Em "Seguindo", cada pessoa aparece com o status ("Pedido pendente" quando for o caso) e o botão "Deixar de seguir".
- [ ] Em "Seguidores", cada pessoa tem o botão "Remover".
- [ ] A lista é recarregada depois de cada ação.

**Verify:** `npx jest src/features/social && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/social/__tests__/PeopleView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { PeopleView } from '@/features/social/PeopleView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

describe('PeopleView', () => {
  it('segue perfis público e privado e deixa de seguir', async () => {
    const online = createFakeOnlineApi();
    online.knownUsers = { caio: { id: 'c', displayName: 'Caio' }, bia: { id: 'b', displayName: 'Bia', isPrivate: true } };
    await renderWithData(<PeopleView onClose={jest.fn()} />, { online });

    await fireEvent.changeText(await screen.findByLabelText('@usuário para seguir'), 'caio');
    await fireEvent.press(screen.getByText('Seguir'));
    expect(await screen.findByText('Agora você segue @caio.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('@usuário para seguir'), '@bia');
    await fireEvent.press(screen.getByText('Seguir'));
    expect(await screen.findByText('Pedido enviado para @bia.')).toBeTruthy();
    expect(screen.getByText('Pedido pendente')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('@usuário para seguir'), 'ninguem');
    await fireEvent.press(screen.getByText('Seguir'));
    expect(await screen.findByText('Usuário não encontrado.')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Deixar de seguir @caio'));
    await waitFor(() => expect(online.follows.map((f) => f.name)).toEqual(['@bia']));
  });

  it('pedidos recebidos, seguidores e perfil privado', async () => {
    const online = createFakeOnlineApi();
    online.follows = [
      { id: 'f1', followerId: 'x', followeeId: 'me', status: 'pending', createdAt: '2026-12-01T10:00:00.000Z', name: '@xico', iFollow: false },
      { id: 'f2', followerId: 'y', followeeId: 'me', status: 'active', createdAt: '2026-12-01T10:00:00.000Z', name: '@yara', iFollow: false },
    ];
    await renderWithData(<PeopleView onClose={jest.fn()} />, { online });
    await fireEvent.press(await screen.findByLabelText('Aceitar @xico'));
    await waitFor(() => expect(online.follows[0].status).toBe('active'));
    await fireEvent.press(await screen.findByLabelText('Remover @yara'));
    await waitFor(() => expect(online.follows.map((f) => f.name)).toEqual(['@xico']));
    await fireEvent.press(screen.getByLabelText('Perfil privado'));
    await waitFor(() => expect(online.isPrivate).toBe(true));
  });
});
```

Run: `npx jest src/features/social` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/social/PeopleView.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { normalizeUsername, validateUsername } from '@/features/trainer/username';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { Follow } from '@/services/social';
import { AppText, Button, Card, Chip, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { followErrorMessage } from './social-errors';

export function PeopleView({ onClose }: { onClose?: () => void }) {
  const api = useOnlineApi();
  const syncedPrivate = useLiveQuery((r) => r.profile.isPrivate(), []).data;
  const [privateOverride, setPrivateOverride] = useState<boolean | null>(null);
  const [follows, setFollows] = useState<Follow[] | null>(null);
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);

  const load = useCallback(async () => {
    try {
      setFollows(await api.listFollows());
    } catch (e) {
      setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
      setFollows([]);
    }
  }, [api]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (action: () => Promise<string | null>, errorText: (e: unknown) => string = onlineErrorMessage) => {
    setBusy(true);
    setMessage(null);
    try {
      const success = await action();
      if (success) setMessage({ text: success, tone: 'success' });
    } catch (e) {
      setMessage({ text: errorText(e), tone: 'danger' });
    } finally {
      setBusy(false);
      await load();
    }
  };

  const follow = () => {
    const name = normalizeUsername(username);
    if (validateUsername(name)) {
      setMessage({ text: 'Digite o @usuário da pessoa (3 a 20 letras minúsculas, números ou _).', tone: 'danger' });
      return;
    }
    void act(async () => {
      const status = await api.followUser(name);
      setUsername('');
      return status === 'active' ? `Agora você segue @${name}.` : `Pedido enviado para @${name}.`;
    }, followErrorMessage);
  };

  const isPrivate = privateOverride ?? syncedPrivate ?? false;
  const togglePrivate = () =>
    void act(async () => {
      await api.setPrivate(!isPrivate);
      setPrivateOverride(!isPrivate);
      return !isPrivate ? 'Perfil privado: novos seguidores precisam da sua aprovação.' : 'Perfil público: os pedidos pendentes foram aceitos.';
    });

  const all = follows ?? [];
  const requests = all.filter((f) => !f.iFollow && f.status === 'pending');
  const following = all.filter((f) => f.iFollow);
  const followers = all.filter((f) => !f.iFollow && f.status === 'active');

  const header = onClose ? (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading">Pessoas</AppText>
    </View>
  ) : undefined;

  return (
    <ScreenContainer header={header}>
      <Card>
        <Chip label="Perfil privado" accessibilityLabel="Perfil privado" selected={isPrivate} onPress={togglePrivate} />
        <AppText tone="faint">
          {isPrivate ? 'Quem quiser seguir você precisa da sua aprovação.' : 'Qualquer pessoa pode seguir você e ver seus treinos.'}
        </AppText>
      </Card>

      <Card>
        <TextField label="Seguir alguém" accessibilityLabel="@usuário para seguir" placeholder="@usuario" autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername} />
        <Button label="Seguir" icon="person-add-outline" onPress={follow} loading={busy} />
      </Card>
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}

      {requests.length > 0 ? <AppText variant="caption" tone="muted">Pedidos para seguir você</AppText> : null}
      {requests.map((f) => (
        <Card key={f.id}>
          <AppText variant="heading">{f.name}</AppText>
          <View style={styles.row}>
            <Button label="Aceitar" size="sm" accessibilityLabel={`Aceitar ${f.name}`} disabled={busy} onPress={() => void act(async () => { await api.respondFollow(f.id, true); return null; })} />
            <Button label="Recusar" size="sm" variant="secondary" accessibilityLabel={`Recusar ${f.name}`} disabled={busy} onPress={() => void act(async () => { await api.respondFollow(f.id, false); return null; })} />
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Seguindo</AppText>
      {follows !== null && following.length === 0 ? <AppText tone="muted">Você ainda não segue ninguém.</AppText> : null}
      {following.map((f) => (
        <Card key={f.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading">{f.name}</AppText>
              {f.status === 'pending' ? <AppText tone="muted">Pedido pendente</AppText> : null}
            </View>
            <IconButton icon="person-remove-outline" color={colors.danger} accessibilityLabel={`Deixar de seguir ${f.name}`} onPress={() => void act(async () => { await api.removeFollow(f.id); return null; })} />
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Seguidores</AppText>
      {follows !== null && followers.length === 0 ? <AppText tone="muted">Ninguém segue você ainda.</AppText> : null}
      {followers.map((f) => (
        <Card key={f.id}>
          <View style={styles.row}>
            <AppText variant="heading" style={styles.flex}>{f.name}</AppText>
            <IconButton icon="close-circle-outline" color={colors.danger} accessibilityLabel={`Remover ${f.name}`} onPress={() => void act(async () => { await api.removeFollow(f.id); return null; })} />
          </View>
        </Card>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
```

`app/(app)/social/people.tsx`:

```tsx
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PeopleView } from '@/features/social/PeopleView';
import { colors } from '@/ui/theme';

export default function PeopleScreen() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <PeopleView onClose={close} />
    </SafeAreaView>
  );
}
```

Run: `npx jest src/features/social && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/features/social/PeopleView.tsx src/features/social/__tests__/PeopleView.test.tsx "app/(app)/social/people.tsx"
git commit -m "feat(social): tela Pessoas (seguir, pedidos, perfil privado)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Aba Feed

**Goal:** Criar a aba Feed com os cartões dos treinos, curtir direto do cartão, carregar mais páginas e o acesso à tela Pessoas.

**Files:**
- Create: `src/features/social/FeedCard.tsx`, `src/features/social/FeedView.tsx`, `app/(app)/(tabs)/feed.tsx`
- Modify: `app/(app)/(tabs)/_layout.tsx`
- Test: `src/features/social/__tests__/FeedView.test.tsx`

**Acceptance Criteria:**
- [ ] O cartão mostra:
  - o autor e a data (`historyDateLabel`);
  - o nome do treino ("Treino" se vazio);
  - "duração · volume · N séries", nas unidades do usuário;
  - os exercícios;
  - as curtidas e os comentários.
- [ ] Tocar no cartão chama `onOpenWorkout(id, autor)`.
- [ ] O coração alterna a curtida na hora e chama `setLike`. Se der erro, volta ao estado anterior e mostra a mensagem.
- [ ] "Carregar mais" aparece quando a última página veio cheia e busca a próxima pelo cursor.
- [ ] Com o feed vazio, aparece "Seu feed está vazio", com o botão "Encontrar pessoas". O botão "Pessoas" fica sempre no topo.
- [ ] O feed é recarregado quando a aba ganha foco. A aba aparece como "Feed", com o ícone `newspaper`, logo depois de "Treino".

**Verify:** `npx jest src/features/social && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/social/__tests__/FeedView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { FeedView } from '@/features/social/FeedView';
import type { FeedItem } from '@/services/social';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const item = (id: string, finishedAt: string, extra: Partial<FeedItem> = {}): FeedItem => ({
  id, userId: 'b', authorName: '@bia', name: `Treino ${id}`, notes: '', startedAt: '2026-12-01T09:00:00.000Z', finishedAt,
  exerciseNames: ['Supino reto (barra)', 'Prancha'], completedSets: 6, volumeKg: 1200, likeCount: 0, commentCount: 2, likedByMe: false, ...extra,
});

describe('FeedView', () => {
  it('mostra o cartão, curte e abre o treino', async () => {
    const online = createFakeOnlineApi();
    online.feedItems = [item('w1', '2026-12-01T10:00:00.000Z')];
    const onOpenWorkout = jest.fn();
    await renderWithData(<FeedView onOpenWorkout={onOpenWorkout} onOpenPeople={jest.fn()} />, { online });
    expect(await screen.findByText('Treino w1')).toBeTruthy();
    expect(screen.getByText('@bia')).toBeTruthy();
    expect(screen.getByText('1:00:00 · 1.200 kg · 6 séries')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra), Prancha')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Curtir treino de @bia'));
    expect(await screen.findByLabelText('Descurtir treino de @bia')).toBeTruthy();
    await waitFor(() => expect(online.feedItems[0]).toMatchObject({ likeCount: 1, likedByMe: true }));

    await fireEvent.press(screen.getByLabelText('Abrir treino de @bia'));
    expect(onOpenWorkout).toHaveBeenCalledWith('w1', '@bia');
  });

  it('carrega mais páginas', async () => {
    const online = createFakeOnlineApi();
    online.feedItems = [item('w1', '2026-12-01T10:00:00.000Z'), item('w2', '2026-12-02T10:00:00.000Z')];
    await renderWithData(<FeedView onOpenWorkout={jest.fn()} onOpenPeople={jest.fn()} pageSize={1} />, { online });
    expect(await screen.findByText('Treino w2')).toBeTruthy();
    expect(screen.queryByText('Treino w1')).toBeNull();
    await fireEvent.press(screen.getByText('Carregar mais'));
    expect(await screen.findByText('Treino w1')).toBeTruthy();
  });

  it('vazio leva a Pessoas', async () => {
    const onOpenPeople = jest.fn();
    await renderWithData(<FeedView onOpenWorkout={jest.fn()} onOpenPeople={onOpenPeople} />);
    expect(await screen.findByText('Seu feed está vazio')).toBeTruthy();
    await fireEvent.press(screen.getByText('Encontrar pessoas'));
    expect(onOpenPeople).toHaveBeenCalled();
  });
});
```

A linha "1:00:00 · 1.200 kg · 6 séries" usa `formatDuration(3600)` e `formatWeight(1200, 'metric')`. Se o formato real dessas funções for outro (por exemplo "60 min" ou "1200 kg"), ajuste só o texto esperado no teste, conferindo em `src/domain/units.ts`.

Run: `npx jest src/features/social/__tests__/FeedView.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/social/FeedCard.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { UnitSystem } from '@/domain/types';
import { formatDuration, formatWeight } from '@/domain/units';
import { historyDateLabel } from '@/features/history/history-data';
import type { FeedItem } from '@/services/social';
import { AppText, Card, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

export function feedStatsLine(item: Pick<FeedItem, 'startedAt' | 'finishedAt' | 'volumeKg' | 'completedSets'>, unit: UnitSystem): string {
  const seconds = Math.max(0, Math.round((new Date(item.finishedAt).getTime() - new Date(item.startedAt).getTime()) / 1000));
  return `${formatDuration(seconds)} · ${formatWeight(item.volumeKg, unit)} · ${item.completedSets} ${item.completedSets === 1 ? 'série' : 'séries'}`;
}

export interface FeedCardProps {
  item: FeedItem;
  unit: UnitSystem;
  onOpen: () => void;
  onToggleLike: () => void;
}

export function FeedCard({ item, unit, onOpen, onToggleLike }: FeedCardProps) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir treino de ${item.authorName}`} onPress={onOpen}>
      <Card>
        <View style={styles.row}>
          <AppText variant="heading" style={styles.flex}>{item.authorName}</AppText>
          <AppText tone="faint">{historyDateLabel(item.finishedAt)}</AppText>
        </View>
        <AppText variant="title">{item.name || 'Treino'}</AppText>
        <AppText tone="muted" tabular>{feedStatsLine(item, unit)}</AppText>
        {item.exerciseNames.length > 0 ? <AppText tone="muted" numberOfLines={2}>{item.exerciseNames.join(', ')}</AppText> : null}
        <View style={styles.row}>
          <IconButton
            icon={item.likedByMe ? 'heart' : 'heart-outline'}
            color={item.likedByMe ? colors.danger : colors.textMuted}
            accessibilityLabel={`${item.likedByMe ? 'Descurtir' : 'Curtir'} treino de ${item.authorName}`}
            onPress={onToggleLike}
          />
          <AppText tone="muted" tabular>{String(item.likeCount)}</AppText>
          <Ionicons name="chatbubble-outline" size={18} color={colors.textMuted} />
          <AppText tone="muted" tabular>{String(item.commentCount)}</AppText>
        </View>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
```

`src/features/social/FeedView.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { FeedItem } from '@/services/social';
import { AppText, Button, EmptyState, ScreenContainer } from '@/ui/components';
import { spacing } from '@/ui/theme';
import { FeedCard } from './FeedCard';

export interface FeedViewProps {
  onOpenWorkout: (workoutId: string, authorName: string) => void;
  onOpenPeople: () => void;
  /** Muda quando a aba ganha foco: recarrega a primeira página. */
  refreshToken?: number;
  pageSize?: number;
}

export function FeedView({ onOpenWorkout, onOpenPeople, refreshToken = 0, pageSize = 20 }: FeedViewProps) {
  const api = useOnlineApi();
  const unit = useLiveQuery((r) => r.profile.get(), []).data?.unitSystem ?? 'metric';
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFirst = useCallback(async () => {
    try {
      setError(null);
      const page = await api.feed({ limit: pageSize });
      setItems(page);
      setHasMore(page.length === pageSize);
    } catch (e) {
      setError(onlineErrorMessage(e));
      setItems((current) => current ?? []);
    }
  }, [api, pageSize]);

  useEffect(() => {
    void loadFirst();
  }, [loadFirst, refreshToken]);

  const loadMore = async () => {
    const last = items?.[items.length - 1];
    if (!last) return;
    setLoadingMore(true);
    try {
      const page = await api.feed({ limit: pageSize, before: { finishedAt: last.finishedAt, id: last.id } });
      setItems((current) => [...(current ?? []), ...page]);
      setHasMore(page.length === pageSize);
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const toggleLike = async (item: FeedItem) => {
    const liked = !item.likedByMe;
    const patch = (likedByMe: boolean, delta: number) =>
      setItems((current) => (current ?? []).map((i) => (i.id === item.id ? { ...i, likedByMe, likeCount: i.likeCount + delta } : i)));
    patch(liked, liked ? 1 : -1);
    try {
      await api.setLike(item.id, liked);
    } catch (e) {
      patch(item.likedByMe, liked ? -1 : 1);
      setError(onlineErrorMessage(e));
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.top}>
        <Button label="Pessoas" icon="people-outline" variant="secondary" size="sm" onPress={onOpenPeople} />
      </View>
      {error ? <AppText tone="danger">{error}</AppText> : null}
      {items !== null && items.length === 0 && !error ? (
        <EmptyState icon="newspaper-outline" title="Seu feed está vazio" message="Siga pessoas para ver os treinos delas aqui." actionLabel="Encontrar pessoas" onAction={onOpenPeople} />
      ) : null}
      {(items ?? []).map((item) => (
        <FeedCard key={item.id} item={item} unit={unit} onOpen={() => onOpenWorkout(item.id, item.authorName)} onToggleLike={() => void toggleLike(item)} />
      ))}
      {hasMore ? <Button label="Carregar mais" variant="secondary" onPress={() => void loadMore()} loading={loadingMore} /> : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
```

`app/(app)/(tabs)/feed.tsx`:

```tsx
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FeedView } from '@/features/social/FeedView';

export default function FeedTab() {
  const router = useRouter();
  const [token, setToken] = useState(0);
  useFocusEffect(useCallback(() => setToken((t) => t + 1), []));
  return (
    <FeedView
      refreshToken={token}
      onOpenWorkout={(id, author) => router.push({ pathname: '/social/workout/[id]', params: { id, author } })}
      onOpenPeople={() => router.push('/social/people')}
    />
  );
}
```

A rota `/social/workout/[id]` nasce na Task 6. Para o typecheck passar agora, crie `app/(app)/social/workout/[id].tsx` como placeholder:

```tsx
import { EmptyState } from '@/ui/components';
export default function SocialWorkoutScreen() {
  return <EmptyState icon="barbell-outline" title="Em construção" />;
}
```

Em `app/(app)/(tabs)/_layout.tsx`, logo depois da aba `index`, acrescente:

```tsx
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: tabIcon('newspaper-outline', 'newspaper') }} />
```

Run: `npx jest src/features/social && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/features/social/FeedCard.tsx src/features/social/FeedView.tsx src/features/social/__tests__/FeedView.test.tsx "app/(app)/(tabs)/feed.tsx" "app/(app)/(tabs)/_layout.tsx" "app/(app)/social/workout/[id].tsx"
git commit -m "feat(social): aba Feed com curtidas e paginação

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Treino com curtidas e comentários

**Goal:** Ao abrir um treino do Feed, mostrar o resumo, os exercícios com as séries concluídas, a curtida e os comentários, com as opções de comentar e apagar comentários.

**Files:**
- Create: `src/features/social/SocialWorkoutView.tsx`
- Modify: `app/(app)/social/workout/[id].tsx` (substituir inteiro)
- Test: `src/features/social/__tests__/SocialWorkoutView.test.tsx`

**Acceptance Criteria:**
- [ ] A tela mostra:
  - o autor, o nome do treino, a data e as notas;
  - "duração · volume · N séries", calculado pelo domínio;
  - para cada exercício, o nome e as séries concluídas, com A, D ou F para aquecimento, drop e falha.
- [ ] O coração alterna a curtida e mostra a contagem ("1 curtida", "2 curtidas").
- [ ] "Comentar" envia o texto (1 a 500 caracteres) e recarrega a lista. O ícone de lixeira aparece só quando `canDelete` e apaga o comentário.
- [ ] Um treino inexistente ou sem acesso mostra "Treino indisponível". Uma falha de rede mostra a mensagem de `onlineErrorMessage`.

**Verify:** `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/social/__tests__/SocialWorkoutView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID, GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import type { WorkoutDetail } from '@/domain/types';
import { SocialWorkoutView } from '@/features/social/SocialWorkoutView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const workout: WorkoutDetail = {
  id: 'w1', routineId: null, name: 'Push da Bia', notes: 'Dia bom', startedAt: '2026-12-01T10:00:00.000Z', finishedAt: '2026-12-01T11:00:00.000Z',
  exercises: [{
    id: 'we1', workoutId: 'w1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '',
    sets: [
      { id: 's1', workoutExerciseId: 'we1', position: 0, setType: 'warmup', weightKg: 20, reps: 10, durationS: null, distanceM: null, rpe: null, completedAt: '2026-12-01T10:10:00.000Z' },
      { id: 's2', workoutExerciseId: 'we1', position: 1, setType: 'normal', weightKg: 60, reps: 8, durationS: null, distanceM: null, rpe: null, completedAt: '2026-12-01T10:20:00.000Z' },
      { id: 's3', workoutExerciseId: 'we1', position: 2, setType: 'normal', weightKg: 60, reps: 8, durationS: null, distanceM: null, rpe: null, completedAt: null },
    ],
  }],
};

describe('SocialWorkoutView', () => {
  it('mostra o treino, curte, comenta e apaga', async () => {
    const online = createFakeOnlineApi();
    online.socialWorkouts = { w1: { workout, exercises: GLOBAL_EXERCISES } };
    await renderWithData(<SocialWorkoutView workoutId="w1" authorName="@bia" onClose={jest.fn()} />, { online });
    expect(await screen.findByText('Push da Bia')).toBeTruthy();
    expect(screen.getByText('@bia')).toBeTruthy();
    expect(screen.getByText('Dia bom')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.getByText(/2 séries$/)).toBeTruthy();
    // Só as séries concluídas: o aquecimento (A) e a primeira normal (1).
    expect(screen.getAllByText(/^(A|1) \d/)).toHaveLength(2);

    await fireEvent.press(screen.getByLabelText('Curtir'));
    expect(await screen.findByText('1 curtida')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Escrever comentário'), 'Mandou bem!');
    await fireEvent.press(screen.getByText('Comentar'));
    expect(await screen.findByText('Mandou bem!')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Apagar comentário de @eu'));
    await waitFor(() => expect(screen.queryByText('Mandou bem!')).toBeNull());
  });

  it('treino indisponível', async () => {
    await renderWithData(<SocialWorkoutView workoutId="nada" authorName="@bia" onClose={jest.fn()} />);
    expect(await screen.findByText('Treino indisponível')).toBeTruthy();
  });
});
```

Run: `npx jest src/features/social/__tests__/SocialWorkoutView.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/social/SocialWorkoutView.tsx`:

```tsx
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { countCompletedSets, workoutVolume } from '@/domain/metrics';
import { byPosition, type SetType } from '@/domain/types';
import { formatDuration, formatWeight } from '@/domain/units';
import { historyDateLabel } from '@/features/history/history-data';
import { formatSetValues } from '@/features/workout/set-fields';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { SocialWorkout, WorkoutComment, WorkoutSocial } from '@/services/social';
import { AppText, Button, Card, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

const BADGE: Record<SetType, string | null> = { normal: null, warmup: 'A', drop: 'D', failure: 'F' };

export interface SocialWorkoutViewProps {
  workoutId: string;
  authorName: string;
  onClose: () => void;
}

export function SocialWorkoutView({ workoutId, authorName, onClose }: SocialWorkoutViewProps) {
  const api = useOnlineApi();
  const unit = useLiveQuery((r) => r.profile.get(), []).data?.unitSystem ?? 'metric';
  const [data, setData] = useState<SocialWorkout | null | undefined>(undefined);
  const [social, setSocial] = useState<WorkoutSocial>({ likeCount: 0, likedByMe: false });
  const [comments, setComments] = useState<WorkoutComment[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSocial = useCallback(async () => {
    const [s, c] = await Promise.all([api.workoutSocial(workoutId), api.listComments(workoutId)]);
    setSocial(s);
    setComments(c);
  }, [api, workoutId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const w = await api.fetchWorkout(workoutId);
        if (!alive) return;
        setData(w);
        if (w) await loadSocial();
      } catch (e) {
        if (alive) {
          setError(onlineErrorMessage(e));
          setData(null);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [api, workoutId, loadSocial]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await loadSocial();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>Treino</AppText>
    </View>
  );

  if (data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (data === null) {
    return (
      <ScreenContainer header={header}>
        {error ? <AppText tone="danger">{error}</AppText> : null}
        <EmptyState icon="lock-closed-outline" title="Treino indisponível" message="Ele pode ter sido excluído ou você não segue mais essa pessoa." actionLabel="Voltar" onAction={onClose} />
      </ScreenContainer>
    );
  }

  const { workout, exercises } = data;
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const durationS = workout.finishedAt ? Math.max(0, Math.round((new Date(workout.finishedAt).getTime() - new Date(workout.startedAt).getTime()) / 1000)) : 0;
  const volume = workoutVolume(workout, (id) => byId.get(id)?.trackingType);
  const sets = countCompletedSets(workout);
  const body = draft.trim();

  return (
    <ScreenContainer header={header}>
      <View style={styles.titleBlock}>
        <AppText variant="heading">{authorName}</AppText>
        <AppText variant="title">{workout.name || 'Treino'}</AppText>
        <AppText tone="muted">{historyDateLabel(workout.finishedAt ?? workout.startedAt)}</AppText>
        <AppText tone="muted" tabular>{`${formatDuration(durationS)} · ${formatWeight(volume, unit)} · ${sets} ${sets === 1 ? 'série' : 'séries'}`}</AppText>
        {workout.notes ? <AppText>{workout.notes}</AppText> : null}
      </View>

      {[...workout.exercises].sort(byPosition).map((we) => {
        const exercise = byId.get(we.exerciseId);
        let n = 0;
        return (
          <Card key={we.id}>
            <AppText variant="heading">{exercise?.name ?? 'Exercício indisponível'}</AppText>
            {[...we.sets].sort(byPosition).filter((s) => s.completedAt !== null).map((s) => {
              const badge = BADGE[s.setType] ?? String(++n);
              return (
                <AppText key={s.id} tone={s.setType === 'warmup' ? 'muted' : 'default'} tabular>
                  {`${badge}  ${exercise ? formatSetValues(exercise.trackingType, s, unit) : '—'}`}
                </AppText>
              );
            })}
          </Card>
        );
      })}

      <View style={styles.row}>
        <IconButton
          icon={social.likedByMe ? 'heart' : 'heart-outline'}
          color={social.likedByMe ? colors.danger : colors.textMuted}
          accessibilityLabel={social.likedByMe ? 'Descurtir' : 'Curtir'}
          onPress={() => void run(() => api.setLike(workoutId, !social.likedByMe))}
        />
        <AppText tone="muted">{`${social.likeCount} ${social.likeCount === 1 ? 'curtida' : 'curtidas'}`}</AppText>
      </View>

      <AppText variant="caption" tone="muted">Comentários</AppText>
      {comments.length === 0 ? <AppText tone="muted">Nenhum comentário ainda.</AppText> : null}
      {comments.map((c) => (
        <Card key={c.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="label" tone="primary">{c.authorName}</AppText>
              <AppText>{c.body}</AppText>
              <AppText tone="faint">{historyDateLabel(c.createdAt)}</AppText>
            </View>
            {c.canDelete ? (
              <IconButton icon="trash-outline" color={colors.danger} accessibilityLabel={`Apagar comentário de ${c.authorName}`} onPress={() => void run(() => api.deleteComment(c.id))} />
            ) : null}
          </View>
        </Card>
      ))}
      {error ? <AppText tone="danger">{error}</AppText> : null}
      <TextField label="Comentário" accessibilityLabel="Escrever comentário" value={draft} onChangeText={setDraft} multiline maxLength={500} />
      <Button
        label="Comentar"
        icon="send"
        disabled={body.length === 0}
        loading={busy}
        onPress={() =>
          void run(async () => {
            await api.addComment(workoutId, body);
            setDraft('');
          })
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  titleBlock: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
```

Se `countCompletedSets` e `workoutVolume` não forem exportados de `@/domain/metrics`, importe-os de onde `src/features/workout/summary.ts` os importa.

`app/(app)/social/workout/[id].tsx` (substituir inteiro):

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SocialWorkoutView } from '@/features/social/SocialWorkoutView';
import { colors } from '@/ui/theme';

export default function SocialWorkoutScreen() {
  const { id, author } = useLocalSearchParams<{ id: string; author?: string }>();
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/feed'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <SocialWorkoutView workoutId={id} authorName={typeof author === 'string' && author ? author : 'Treino'} onClose={close} />
    </SafeAreaView>
  );
}
```

Run: `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 3: Commit**

```bash
git add src/features/social/SocialWorkoutView.tsx src/features/social/__tests__/SocialWorkoutView.test.tsx "app/(app)/social/workout/[id].tsx"
git commit -m "feat(social): treino com curtidas e comentários

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Implantação e verificação real (manual)

**Goal:** Aplicar as migrations na nuvem e conferir o social com duas contas no Opera.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] `npx supabase db push --remote` aplicou as duas migrations.
- [ ] Com B em perfil público, A segue `@B` em Pessoas e o treino finalizado de B aparece no Feed de A.
- [ ] A curte e comenta o treino. B vê a curtida e o comentário no próprio treino, pelo Feed de B, e consegue apagar o comentário.
- [ ] B liga "Perfil privado", e uma terceira conta (ou A, depois de deixar de seguir) precisa de aprovação. B aceita e o treino passa a aparecer para quem pediu.
- [ ] Deixar de seguir tira os treinos da pessoa do Feed.

**Verify:** Manual. Registrar o resultado nas notas, na seção "Resultado da verificação do Plano 8".

**Steps:**

- [ ] **Step 1:** `npx.cmd supabase db push --remote`.
- [ ] **Step 2:** `npx expo start --web --clear` e percorra os critérios acima. Use uma janela anônima para a segunda conta.
- [ ] **Step 3:** Registre o resultado e commite:

```bash
git add docs/superpowers/plans/notas-para-plano-2.md
git commit -m "docs: Plano 8 verificado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Cobertura

| Spec §13 (Plano 8) | Onde |
|---|---|
| Perfil público ou privado | Tasks 0, 2, 3, 4 |
| Seguir, com aprovação se privado | Tasks 0, 3, 4 |
| Aba Feed com os treinos de quem se segue, online | Tasks 1, 3, 5 |
| Curtidas e comentários; o autor e o dono do treino apagam o comentário | Tasks 1, 3, 5, 6 |
| Sem notificações push | Fora do escopo |
