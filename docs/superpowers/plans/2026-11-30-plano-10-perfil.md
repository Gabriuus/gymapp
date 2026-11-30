# App de Treinos — Plano 10: perfil de quem você segue

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tocar numa pessoa abre o perfil dela: nome, @, números, histórico de treinos paginado e rotinas, com "Copiar para minhas rotinas" (spec §16.2).

**Architecture:**
- **Servidor** (uma migration):
  - `person_profile(p_user)`: dados básicos, números e se quem pergunta pode ver;
  - `person_feed(p_user, cursor, limite)`: o mesmo formato do `feed`, filtrado por pessoa;
  - políticas de leitura das rotinas para seguidores aceitos (`is_following`), como já existe para os treinos.
- **Cliente:**
  - `OnlineApi` ganha `personProfile`, `personFeed` e `personRoutines`; a última reaproveita `buildStudentData`;
  - a cópia da rotina é uma função pura com repositórios (`copyRoutine`): exercícios do catálogo mantêm o id, e os personalizados da pessoa viram personalizados seus (reaproveitando um seu com o mesmo nome e tipo);
  - a paginação com curtida do Feed vira um hook (`usePagedFeed`), usado pelo Feed e pelo perfil.
- **Telas:** `PersonView` na rota `/social/person/[id]`. Abre a partir do nome do autor no Feed e dos nomes na tela Pessoas.

**Tech Stack:** Expo Router, Supabase (RPC `security definer`, RLS, pgTAP), Jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §16.2.

---

## Contexto para quem executa

- **Onde:** branch `feat/plano-10` (a partir da `main`), em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Verificação:**
  - `npx tsc --noEmit` e `npx jest` (583 testes passando no início);
  - banco: `npx supabase db reset && npx supabase test db`, com o Docker Desktop aberto e `npx supabase start`.
- **RNTL v14:** `await render(...)` e `await fireEvent...`. Preferir escrever arquivos com a ferramenta Write; heredoc no Git Bash quebra com aspas e crases.
- **Referências:**
  - **Feed e social:**
    - `supabase/migrations/20261201000100_likes_comments.sql`: função `feed` (L31-55, colunas e cálculo de volume e séries), padrão de `can_view_workout`, grants no fim do arquivo;
    - `supabase/migrations/20261201000000_follows.sql`: `is_following`, `profiles.is_private`, `follows (follower_id, followee_id, status)`, políticas `<t>_follower_select` (L92-101).
  - **Cliente:**
    - `src/services/online-api.ts`: interface `OnlineApi` (L90-111), `fetchStudentData` (L238-251, `fetchAll` + `own(table)`), `feed` (L277-285), `fetchWorkout`;
    - `src/services/social.ts`: `FeedItem`, `toFeedItem`, `personName`, `Follow` (o id da outra pessoa é `iFollow ? followeeId : followerId`);
    - `src/services/student-data.ts`: `buildStudentData(rows)` devolve `{ exercises, routines, routineCoaches, workouts }`;
    - `src/testing/fake-online-api.ts`: `feedItems`, `socialWorkouts`, `failWith`.
  - **Telas:**
    - `src/features/social/FeedView.tsx`: paginação L26-70, a ser extraída;
    - `FeedCard.tsx`: o card todo é um `Pressable` que abre o treino;
    - `PeopleView.tsx`: listas de pedidos, seguindo e seguidores (L95-130);
    - rotas: `app/(app)/(tabs)/feed.tsx`, `app/(app)/social/people.tsx`, `app/(app)/social/workout/[id].tsx` (o padrão de tela com `SafeAreaView`).
  - **Rotinas:**
    - `nextRoutinePosition` em `src/features/routines/routine-draft.ts`;
    - `repos.exercises.create(input)` e `repos.exercises.list()`;
    - `repos.routines.save(detail)`;
    - id novo: `appNewId()` em `src/services/ids.ts`.

---

### Task 0: Servidor — perfil, histórico e rotinas para seguidores

**Goal:** RPCs `person_profile` e `person_feed` e leitura das rotinas por seguidores aceitos, com pgTAP.

**Files:**
- Create: `supabase/migrations/20261203000000_person_profile.sql`, `supabase/tests/person_profile.test.sql`

**Acceptance Criteria:**
- [ ] `person_profile(p_user)` devolve uma linha com:
  - `user_id`, `username`, `display_name`, `is_private`;
  - `can_view` (a própria pessoa, ou um seguidor aceito);
  - `follow_status` (`'active'`, `'pending'` ou null, do ponto de vista de quem pergunta);
  - `workout_count` (treinos finalizados, só quando `can_view`, senão null);
  - `follower_count` e `following_count` (vínculos ativos).
  - Usuário inexistente: zero linhas.
- [ ] `person_feed(p_user, p_before_finished, p_before_id, p_limit)` tem as mesmas colunas e ordem do `feed`, só da pessoa. Devolve vazio quando quem pergunta não pode ver.
- [ ] Seguidor aceito lê `routines`, `routine_exercises` e `routine_sets` de quem segue. Pedido pendente ou terceiro não lê.
- [ ] Execução das funções: só `authenticated`.
- [ ] O pgTAP cobre:
  - perfil próprio;
  - seguidor aceito (números e histórico);
  - pendente (`can_view` falso, `workout_count` null, histórico vazio);
  - leitura de rotinas por seguidor e não por pendente.

**Verify:** `npx supabase db reset && npx supabase test db` → PASS.

**Steps:**

- [ ] **Step 1: Migration** — `supabase/migrations/20261203000000_person_profile.sql`:
  ```sql
  -- Perfil de quem você segue (spec §16.2).

  -- Seguidor aceito lê as rotinas de quem segue (para ver e copiar), como já lê os treinos.
  do $$
  declare t text;
  begin
    foreach t in array array['routines', 'routine_exercises', 'routine_sets'] loop
      execute format('create policy %I on public.%I for select to authenticated using (public.is_following(user_id))', t || '_follower_select', t);
    end loop;
  end $$;

  create or replace function public.person_profile(p_user uuid)
  returns table (user_id uuid, username text, display_name text, is_private boolean, can_view boolean,
                 follow_status text, workout_count int, follower_count int, following_count int)
  language sql stable security definer set search_path = '' as $$
    with me as (select (select auth.uid()) as id),
    target as (
      select p.*, (p.id = (select id from me) or public.is_following(p.id)) as visible
        from public.profiles p where p.id = p_user
    )
    select t.id, t.username, t.display_name, t.is_private, t.visible,
           (select f.status from public.follows f where f.follower_id = (select id from me) and f.followee_id = t.id),
           case when t.visible then (select count(*)::int from public.workouts w where w.user_id = t.id and w.finished_at is not null) end,
           (select count(*)::int from public.follows f where f.followee_id = t.id and f.status = 'active'),
           (select count(*)::int from public.follows f where f.follower_id = t.id and f.status = 'active')
      from target t;
  $$;
  ```
  Para `person_feed`, copiar a função `feed` inteira de `20261201000100_likes_comments.sql` (L31-55) com estas mudanças:
  - nome `public.person_feed`;
  - primeiro parâmetro novo `p_user uuid`;
  - no `where`, trocar a condição de visibilidade por:
    ```sql
       and w.user_id = p_user
       and (p_user = (select auth.uid()) or public.is_following(p_user))
    ```
  No fim, os grants:
  ```sql
  revoke execute on function public.person_profile(uuid) from public, anon;
  grant execute on function public.person_profile(uuid) to authenticated;
  revoke execute on function public.person_feed(uuid, timestamptz, uuid, int) from public, anon;
  grant execute on function public.person_feed(uuid, timestamptz, uuid, int) to authenticated;
  ```

- [ ] **Step 2: pgTAP** — `supabase/tests/person_profile.test.sql`, no molde de `supabase/tests/follows.test.sql` (que já cria usuários, perfis com `username` e vínculos). Usuários:
  - A, que segue B (ativo);
  - C, com pedido pendente para B.

  B tem um treino finalizado e uma rotina com um exercício e uma série. Os testes:
  1. Como A:
     - `person_profile(B)` tem `can_view = true`, `workout_count = 1`, `follower_count = 1` e `follow_status = 'active'`;
     - `count(*) from person_feed(B, null, null, 20)` = 1;
     - `count(*) from public.routines where user_id = B` = 1;
     - `count(*) from public.routine_sets where user_id = B` = 1.
  2. Como C:
     - `can_view = false` e `workout_count is null`;
     - `follow_status = 'pending'`;
     - `person_feed` vazio;
     - `count(*)` de rotinas de B = 0.
  3. Como B: `person_profile(B)` tem `can_view = true` e `following_count = 0`.
  4. Para um uuid inexistente: `person_profile` não devolve linhas.

  Ajustar o `plan(N)`.

- [ ] **Step 3: Verificar e commitar.** Rodar `npx supabase db reset && npx supabase test db`. Esperado: PASS. Depois:
  ```bash
  git add supabase && git commit -m "feat(social): perfil, histórico e rotinas de quem você segue (servidor)"
  ```

---

### Task 1: OnlineApi — perfil, histórico e rotinas da pessoa

**Goal:** Tipos e métodos novos na `OnlineApi`, na implementação do Supabase e na falsa, com conversão testada.

**Files:**
- Modify: `src/services/social.ts`, `src/services/online-api.ts`, `src/testing/fake-online-api.ts`
- Test: `src/services/__tests__/social.test.ts` (já existe)

**Acceptance Criteria:**
- [ ] `PersonProfile`: `{ userId, name, username, isPrivate, canView, followStatus: 'active' | 'pending' | null, workoutCount: number | null, followerCount, followingCount }`, com `toPersonProfile(row)`. O `name` usa `personName`.
- [ ] `OnlineApi`:
  - `personProfile(userId)` devolve `PersonProfile | null`;
  - `personFeed(userId, { limit, before? })` devolve `FeedItem[]`;
  - `personRoutines(userId)` devolve `{ routines: RoutineDetail[]; exercises: Exercise[] }` (os personalizados da pessoa).
- [ ] A falsa guarda `people: Record<string, PersonProfile>`, `personFeedItems: Record<string, FeedItem[]>` e `personRoutineData: Record<string, { routines; exercises }>`, e respeita `failWith`.

**Verify:** `npx jest src/services && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — em `src/services/__tests__/social.test.ts`:
  ```ts
  it('converte o perfil da pessoa', () => {
    expect(toPersonProfile({
      user_id: 'b', username: 'bia', display_name: 'Bia', is_private: true, can_view: false,
      follow_status: 'pending', workout_count: null, follower_count: 3, following_count: 1,
    })).toEqual({
      userId: 'b', name: '@bia', username: 'bia', isPrivate: true, canView: false,
      followStatus: 'pending', workoutCount: null, followerCount: 3, followingCount: 1,
    });
  });
  ```

- [ ] **Step 2: Tipos** — em `src/services/social.ts`:
  ```ts
  export interface PersonProfile {
    userId: string;
    name: string;
    username: string | null;
    isPrivate: boolean;
    /** A própria pessoa ou seguidor aceito: pode ver histórico e rotinas. */
    canView: boolean;
    /** Vínculo de quem está olhando com a pessoa. */
    followStatus: FollowStatus | null;
    /** null quando `canView` é falso. */
    workoutCount: number | null;
    followerCount: number;
    followingCount: number;
  }

  export const toPersonProfile = (r: PgRow): PersonProfile => ({
    userId: String(r.user_id),
    name: personName(r.username, r.display_name),
    username: typeof r.username === 'string' && r.username ? r.username : null,
    isPrivate: r.is_private === true,
    canView: r.can_view === true,
    followStatus: r.follow_status === 'active' || r.follow_status === 'pending' ? r.follow_status : null,
    workoutCount: r.workout_count === null || r.workout_count === undefined ? null : Number(r.workout_count),
    followerCount: Number(r.follower_count ?? 0),
    followingCount: Number(r.following_count ?? 0),
  });
  ```

- [ ] **Step 3: Interface e Supabase** — em `src/services/online-api.ts`, na interface:
  ```ts
    personProfile(userId: string): Promise<PersonProfile | null>;
    /** Treinos finalizados da pessoa (mesma ordem e cursor do feed). Vazio se não puder ver. */
    personFeed(userId: string, opts: { limit: number; before?: FeedCursor }): Promise<FeedItem[]>;
    /** Rotinas da pessoa e os exercícios personalizados dela (o catálogo já está no aparelho). */
    personRoutines(userId: string): Promise<{ routines: RoutineDetail[]; exercises: Exercise[] }>;
  ```
  Na implementação:
  ```ts
      async personProfile(userId) {
        const { data, error } = await client.rpc('person_profile', { p_user: userId });
        check(error);
        const row = ((data ?? []) as PgRow[])[0];
        return row ? toPersonProfile(row) : null;
      },
      async personFeed(userId, { limit, before }) {
        const { data, error } = await client.rpc('person_feed', {
          p_user: userId, p_before_finished: before?.finishedAt ?? null, p_before_id: before?.id ?? null, p_limit: limit,
        });
        check(error);
        return ((data ?? []) as PgRow[]).map(toFeedItem);
      },
      async personRoutines(userId) {
        const own = (table: string) =>
          fetchAll((from, to) => client.from(table).select('*').eq('user_id', userId).order('id').range(from, to));
        const [exercises, routines, routineExercises, routineSets] = await Promise.all([
          own('exercises'), own('routines'), own('routine_exercises'), own('routine_sets'),
        ]);
        const data = buildStudentData({ exercises, routines, routineExercises, routineSets, workouts: [], workoutExercises: [], workoutSets: [] });
        return { routines: data.routines, exercises: data.exercises };
      },
  ```
  Seguir o formato real de `feed` (L277-285) para os nomes de parâmetros e o `check`.

- [ ] **Step 4: Falsa** — em `src/testing/fake-online-api.ts`:
  - campos `people: {}`, `personFeedItems: {}` e `personRoutineData: {}` (tipados na interface `FakeOnlineApi`);
  - os métodos:
    ```ts
        async personProfile(userId) {
          if (api.failWith) throw api.failWith;
          return api.people[userId] ?? null;
        },
        async personFeed(userId, { limit, before }) {
          if (api.failWith) throw api.failWith;
          const key = (i: { finishedAt: string; id: string }) => `${i.finishedAt}|${i.id}`;
          return [...(api.personFeedItems[userId] ?? [])]
            .sort((a, b) => (key(a) < key(b) ? 1 : -1))
            .filter((i) => !before || key(i) < key(before))
            .slice(0, limit);
        },
        async personRoutines(userId) {
          if (api.failWith) throw api.failWith;
          return JSON.parse(JSON.stringify(api.personRoutineData[userId] ?? { routines: [], exercises: [] }));
        },
    ```

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest src/services && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src && git commit -m "feat(social): API de perfil, histórico e rotinas da pessoa"
  ```

---

### Task 2: Copiar rotina de outra pessoa

**Goal:** `copyRoutine(repos, source, sourceExercises, newId)` cria uma rotina sua, independente, e resolve os exercícios personalizados da outra pessoa.

**Files:**
- Create: `src/features/social/copy-routine.ts`
- Test: `src/features/social/__tests__/copy-routine.test.ts`

**Acceptance Criteria:**
- [ ] A rotina nova tem ids novos (rotina, exercícios e séries), o mesmo nome, anotações, alvos (inclusive a faixa), instruções, superséries e descanso. A posição vai para o fim das suas rotinas.
- [ ] Exercício do catálogo (`userId === null`) mantém o id.
- [ ] Exercício personalizado da outra pessoa:
  - usa um personalizado seu, não arquivado, com o mesmo nome (sem diferenciar maiúsculas nem espaços nas pontas) e o mesmo `trackingType`;
  - se não houver, cria um com os mesmos dados (nome, tipo, músculos, equipamento);
  - dois usos do mesmo exercício criam um só.
- [ ] Exercício não encontrado em `sourceExercises` (nem no catálogo local) é pulado.
- [ ] Devolve o id da rotina nova.

**Verify:** `npx jest src/features/social && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — `src/features/social/__tests__/copy-routine.test.ts`:
  ```ts
  import { BENCH_ID } from '@/data/repositories/contract/fixtures';
  import type { Exercise, RoutineDetail } from '@/domain/types';
  import { copyRoutine } from '@/features/social/copy-routine';
  import { testRepos } from '@/testing/render';

  const theirs: Exercise = {
    id: 'their-ex', userId: 'other', name: 'Remada Pendlay', trackingType: 'weight_reps',
    primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra', archivedAt: null,
  };
  const source: RoutineDetail = {
    id: 'r-other', name: 'Pull', notes: 'Foco nas costas', position: 3,
    exercises: [
      { id: 'x1', exerciseId: BENCH_ID, position: 0, supersetGroup: 1, restSeconds: 90, notes: 'Pausa', sets: [
        { id: 's1', position: 0, setType: 'normal', targetWeightKg: 60, targetReps: 8, targetRepsMax: 12, targetDurationS: null, targetDistanceM: null },
      ] },
      { id: 'x2', exerciseId: 'their-ex', position: 1, supersetGroup: 1, restSeconds: null, notes: '', sets: [] },
      { id: 'x3', exerciseId: 'their-ex', position: 2, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
      { id: 'x4', exerciseId: 'sumiu', position: 3, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
    ],
  };

  function ids() {
    let n = 0;
    return () => `novo-${++n}`;
  }

  describe('copyRoutine', () => {
    it('copia com ids novos, mantém o catálogo e cria o personalizado uma vez', async () => {
      const repos = testRepos();
      await repos.routines.save({ id: 'mine', name: 'Minha', notes: '', position: 0, exercises: [] });
      const id = await copyRoutine(repos, source, [theirs], ids());
      const copy = (await repos.routines.get(id))!;
      expect(copy.id).not.toBe('r-other');
      expect(copy).toMatchObject({ name: 'Pull', notes: 'Foco nas costas', position: 1 });
      expect(copy.exercises).toHaveLength(3);
      expect(copy.exercises[0]).toMatchObject({ exerciseId: BENCH_ID, supersetGroup: 1, restSeconds: 90, notes: 'Pausa' });
      expect(copy.exercises[0].sets[0]).toMatchObject({ targetReps: 8, targetRepsMax: 12, targetWeightKg: 60 });
      expect(copy.exercises[0].sets[0].id).not.toBe('s1');
      const mine = (await repos.exercises.list()).filter((e) => e.userId !== null);
      expect(mine.map((e) => e.name)).toEqual(['Remada Pendlay']);
      expect(copy.exercises[1].exerciseId).toBe(mine[0].id);
      expect(copy.exercises[2].exerciseId).toBe(mine[0].id);
    });

    it('reaproveita um personalizado seu com o mesmo nome e tipo', async () => {
      const repos = testRepos();
      const existing = await repos.exercises.create({ name: ' remada pendlay ', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });
      const id = await copyRoutine(repos, source, [theirs], ids());
      const copy = (await repos.routines.get(id))!;
      expect(copy.exercises[1].exerciseId).toBe(existing.id);
      expect((await repos.exercises.list()).filter((e) => e.userId !== null)).toHaveLength(1);
    });
  });
  ```
  Se `repos.exercises.create` normalizar o nome com `trim`, o segundo teste continua valendo: a comparação ignora maiúsculas e espaços nas pontas.

- [ ] **Step 2: Implementação** — `src/features/social/copy-routine.ts`:
  ```ts
  import type { Repos } from '@/data/repositories/types';
  import { byPosition, type Exercise, type RoutineDetail } from '@/domain/types';
  import { nextRoutinePosition } from '@/features/routines/routine-draft';

  const key = (e: Pick<Exercise, 'name' | 'trackingType'>) => `${e.name.trim().toLowerCase()}|${e.trackingType}`;

  /**
   * Copia a rotina de outra pessoa para as suas (spec §16.2). A cópia é independente. Exercícios do
   * catálogo mantêm o id; os personalizados da outra pessoa viram seus (reaproveita um com o mesmo
   * nome e tipo, ou cria). Exercício que não dá para resolver é pulado. Devolve o id da rotina nova.
   */
  export async function copyRoutine(repos: Repos, source: RoutineDetail, sourceExercises: Exercise[], newId: () => string): Promise<string> {
    const local = await repos.exercises.list();
    const localById = new Map(local.map((e) => [e.id, e]));
    const mineByKey = new Map(local.filter((e) => e.userId !== null && !e.archivedAt).map((e) => [key(e), e.id]));
    const theirsById = new Map(sourceExercises.map((e) => [e.id, e]));
    const resolved = new Map<string, string | null>();

    const resolve = async (exerciseId: string): Promise<string | null> => {
      if (resolved.has(exerciseId)) return resolved.get(exerciseId)!;
      let id: string | null = null;
      const known = localById.get(exerciseId);
      if (known && known.userId === null) id = known.id;
      else {
        const theirs = theirsById.get(exerciseId);
        if (theirs) {
          id = mineByKey.get(key(theirs)) ?? null;
          if (!id) {
            const created = await repos.exercises.create({
              name: theirs.name.trim(), trackingType: theirs.trackingType, primaryMuscle: theirs.primaryMuscle,
              secondaryMuscles: theirs.secondaryMuscles, equipment: theirs.equipment,
            });
            id = created.id;
            mineByKey.set(key(theirs), id);
          }
        }
      }
      resolved.set(exerciseId, id);
      return id;
    };

    const exercises = [];
    for (const re of [...source.exercises].sort(byPosition)) {
      const exerciseId = await resolve(re.exerciseId);
      if (!exerciseId) continue;
      exercises.push({
        ...re,
        id: newId(),
        exerciseId,
        position: exercises.length,
        sets: [...re.sets].sort(byPosition).map((s) => ({ ...s, id: newId() })),
      });
    }
    const id = newId();
    await repos.routines.save({
      id,
      name: source.name,
      notes: source.notes,
      position: nextRoutinePosition(await repos.routines.list()),
      exercises,
    });
    return id;
  }
  ```
  Conferir se as superséries precisam ser normalizadas depois de pular um exercício. Se o `save` exigir grupos contíguos, aplicar `normalizeDraft` de `routine-draft.ts` no objeto antes de salvar.

- [ ] **Step 3: Verificar e commitar.** Rodar `npx jest src/features/social && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src/features/social && git commit -m "feat(social): copiar rotina de outra pessoa"
  ```

---

### Task 3: Tela de perfil da pessoa

**Goal:** `PersonView` com cabeçalho, números, abas "Treinos" e "Rotinas", e a rota `/social/person/[id]`. A paginação com curtida do Feed vira o hook `usePagedFeed`, reaproveitado aqui.

**Files:**
- Create:
  - `src/features/social/usePagedFeed.ts`, `src/features/social/PersonView.tsx`;
  - `app/(app)/social/person/[id].tsx`.
- Modify: `src/features/social/FeedView.tsx` (usar o hook)
- Test: `src/features/social/__tests__/PersonView.test.tsx`, `src/features/social/__tests__/FeedView.test.tsx` (continua passando)

**Acceptance Criteria:**
- [ ] `usePagedFeed(fetchPage, pageSize, refreshToken)` devolve `{ items, hasMore, loadingMore, error, loadMore, toggleLike }`, com o comportamento atual do Feed (primeira página, "Carregar mais" e curtida otimista com desfazer no erro).
- [ ] Os testes do `FeedView` continuam passando sem mudança.
- [ ] O `PersonView`:
  - mostra o nome, "@usuário" (se houver) e "N treinos · N seguidores · N seguindo" (sem treinos quando `workoutCount` é null);
  - sem `canView`:
    - mostra "Perfil privado. Siga para ver os treinos e as rotinas.";
    - mostra "Seguir" (se `followStatus` for null e houver `username`), que chama `followUser(username)`;
    - mostra "Pedido enviado" quando `followStatus === 'pending'`;
  - com `canView`, as abas (chips) "Treinos" e "Rotinas":
    - **Treinos:** os `FeedCard` da pessoa, paginados; tocar abre o treino;
    - **Rotinas:** um card por rotina (nome, anotações e exercícios resumidos como "Supino reto (barra) · 3 séries") e o botão "Copiar para minhas rotinas", que mostra "Rotina copiada para as suas." e fica desabilitado durante a cópia;
  - na própria pessoa, a aba Rotinas não mostra o botão de copiar;
  - erros online aparecem com `onlineErrorMessage`.

**Verify:** `npx jest src/features/social && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Hook** — `src/features/social/usePagedFeed.ts`: mover para cá a lógica de `FeedView` (L21-70: `items`, `hasMore`, `loadingMore`, `error`, `loadFirst`, `loadMore`, `toggleLike`). Ela passa a receber `fetchPage: (opts: { limit: number; before?: FeedCursor }) => Promise<FeedItem[]>` (memoizado pelo chamador), `pageSize` e `refreshToken`. Em `FeedView`, usar:
  ```ts
  const fetchPage = useCallback((opts: { limit: number; before?: FeedCursor }) => api.feed(opts), [api]);
  const { items, hasMore, loadingMore, error, loadMore, toggleLike } = usePagedFeed(fetchPage, pageSize, refreshToken);
  ```
  Rodar `npx jest src/features/social/__tests__/FeedView.test.tsx`. Esperado: PASS.

- [ ] **Step 2: Teste do perfil (falha)** — `src/features/social/__tests__/PersonView.test.tsx`, usando `renderWithData(ui, { online })` com `createFakeOnlineApi()`:
  1. **Privado e não seguido:**
     - `api.people.b = { userId: 'b', name: '@bia', username: 'bia', isPrivate: true, canView: false, followStatus: null, workoutCount: null, followerCount: 2, followingCount: 0 }`;
     - espera o texto do perfil privado e "2 seguidores · 0 seguindo";
     - pressionar "Seguir" chama `followUser('bia')` (`jest.spyOn(api, 'followUser')`) e passa a mostrar "Pedido enviado".
  2. **Seguido:**
     - `canView: true`, `workoutCount: 1` e um `FeedItem` em `api.personFeedItems.b`;
     - espera "1 treino · 2 seguidores · 0 seguindo" e o nome do treino;
     - tocar no card chama `onOpenWorkout(id, '@bia')`.
  3. **Rotinas:**
     - `api.personRoutineData.b = { routines: [rotina com BENCH_ID e 3 séries], exercises: [] }`;
     - pressionar o chip "Rotinas" mostra "Supino reto (barra) · 3 séries";
     - pressionar "Copiar para minhas rotinas" mostra "Rotina copiada para as suas.";
     - `repos.routines.list()` passa a ter 1 rotina.

  Montar os `FeedItem` e as rotinas com os campos completos dos tipos. Ver `FeedView.test.tsx` para um `FeedItem` de exemplo.

- [ ] **Step 3: Tela** — `src/features/social/PersonView.tsx`. Props `{ userId, onClose, onOpenWorkout(workoutId, authorName) }`. Estrutura:
  - **Carregamento:**
    - `useOnlineApi()`, `useData()` (repos), `useSession()` (`user.id`, para saber se é a própria pessoa);
    - `useLiveQuery((r) => r.exercises.list(), [])` para os nomes do catálogo;
    - estado `profile` (carregado com `personProfile` num `useEffect`), `tab: 'treinos' | 'rotinas'`, `routines` (carregado na primeira vez que a aba Rotinas abre), `message` e `busyId`.
  - **Topo:** `ScreenContainer`, com o `header` igual ao de `SocialWorkoutView` (`IconButton` "Voltar" e o nome).
  - **Linha de números:**
    ```ts
    const stats = [
      profile.workoutCount !== null ? `${profile.workoutCount} ${profile.workoutCount === 1 ? 'treino' : 'treinos'}` : null,
      `${profile.followerCount} ${profile.followerCount === 1 ? 'seguidor' : 'seguidores'}`,
      `${profile.followingCount} seguindo`,
    ].filter(Boolean).join(' · ');
    ```
  - **Aba Treinos:**
    - `usePagedFeed(useCallback((o) => api.personFeed(userId, o), [api, userId]), 20, 0)`;
    - `FeedCard` para cada item;
    - "Carregar mais".
  - **Aba Rotinas:** cada rotina num `Card` com:
    - nome (`heading`), anotações (`muted`);
    - uma linha por exercício: `${nome} · ${n} ${n === 1 ? 'série' : 'séries'}`, com o nome vindo do catálogo local ou de `exercises` da resposta, e "Exercício indisponível" se não achar;
    - o botão de copiar, que chama `copyRoutine(repos, routine, data.exercises, appNewId)`.
  - **Seguir:** `api.followUser(profile.username)`, depois atualizar `followStatus` com o retorno (`'active'` recarrega o perfil inteiro para abrir o conteúdo).

- [ ] **Step 4: Rota** — `app/(app)/social/person/[id].tsx`, no molde de `app/(app)/social/workout/[id].tsx`:
  ```tsx
  import { useLocalSearchParams, useRouter } from 'expo-router';
  import { SafeAreaView } from 'react-native-safe-area-context';
  import { PersonView } from '@/features/social/PersonView';
  import { colors } from '@/ui/theme';

  export default function PersonScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const close = () => (router.canGoBack() ? router.back() : router.replace('/feed'));
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        <PersonView
          userId={id}
          onClose={close}
          onOpenWorkout={(workoutId, author) => router.push({ pathname: '/social/workout/[id]', params: { id: workoutId, author } })}
        />
      </SafeAreaView>
    );
  }
  ```
  Depois de criar a rota, rodar `npx expo customize tsconfig.json` para regenerar as rotas tipadas, se o `tsc` acusar o caminho.

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest src/features/social && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src app && git commit -m "feat(social): tela de perfil com treinos e rotinas"
  ```

---

### Task 4: Abrir o perfil a partir do Feed e de Pessoas

**Goal:** O nome do autor no `FeedCard` e os nomes nas listas de Pessoas levam ao perfil.

**Files:**
- Modify:
  - `src/features/social/FeedCard.tsx`, `src/features/social/FeedView.tsx`, `src/features/social/PersonView.tsx` (repassar);
  - `src/features/social/PeopleView.tsx`;
  - `app/(app)/(tabs)/feed.tsx`, `app/(app)/social/people.tsx`.
- Test: `src/features/social/__tests__/FeedView.test.tsx`, `src/features/social/__tests__/PeopleView.test.tsx`

**Acceptance Criteria:**
- [ ] `FeedCard` recebe `onOpenAuthor?: () => void`. Quando presente, o nome do autor vira um `Pressable` com o rótulo `Abrir perfil de <nome>`. Tocar no resto do card continua abrindo o treino.
- [ ] `FeedView` recebe `onOpenPerson(userId)` e o passa como `onOpenAuthor={() => onOpenPerson(item.userId)}`. No `PersonView`, os cards não recebem `onOpenAuthor`.
- [ ] Em `PeopleView`, o nome de cada pessoa em "Seguindo" e "Seguidores" vira um `Pressable` com o rótulo `Abrir perfil de <nome>`, que chama `onOpenPerson(id da outra pessoa)`. Pedidos recebidos não viram link.
- [ ] As rotas ligam `onOpenPerson` a `router.push({ pathname: '/social/person/[id]', params: { id } })`.

**Verify:** `npx jest src/features/social && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Testes (falham).**
  - `FeedView.test.tsx`: no primeiro caso, depois de renderizar, `await fireEvent.press(screen.getByLabelText('Abrir perfil de @bia'))`, ajustando ao autor do item usado. Espera `onOpenPerson` chamado com o `userId` do item. A renderização passa a receber `onOpenPerson={jest.fn()}` em todos os casos.
  - `PeopleView.test.tsx`: com um vínculo ativo em que o usuário segue (ver o primeiro teste), pressionar `Abrir perfil de <nome>` chama `onOpenPerson` com o `followeeId`.

- [ ] **Step 2: Implementação.**
  - `FeedCard.tsx`, trocar o título do autor por:
    ```tsx
            {onOpenAuthor ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Abrir perfil de ${item.authorName}`} onPress={onOpenAuthor} style={styles.flex}>
                <AppText variant="heading" tone="primary">{item.authorName}</AppText>
              </Pressable>
            ) : (
              <AppText variant="heading" style={styles.flex}>{item.authorName}</AppText>
            )}
    ```
  - `FeedView.tsx`: a prop `onOpenPerson: (userId: string) => void`, repassada a cada `FeedCard`.
  - `PeopleView.tsx`:
    - a prop `onOpenPerson: (userId: string) => void`;
    - nas listas "Seguindo" e "Seguidores", envolver o `AppText` do nome num `Pressable` com o rótulo acima, chamando `onOpenPerson(f.iFollow ? f.followeeId : f.followerId)`.
  - Rotas:
    - `feed.tsx`: `onOpenPerson={(id) => router.push({ pathname: '/social/person/[id]', params: { id } })}`;
    - `people.tsx`: o mesmo.

- [ ] **Step 3: Verificar e commitar.** Rodar `npx jest && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src app && git commit -m "feat(social): abrir o perfil pelo Feed e por Pessoas"
  ```

---

### Task 5: Publicar e verificar (manual)

**Goal:** Migration na nuvem, site publicado e teste do dono.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] Com aprovação do dono, `npx supabase db push --remote` aplicou:
  - a migration do Plano 10;
  - a `20261202000200_powersync_grants.sql`, que entra no histórico (já tinha sido rodada à mão e repetir não muda nada).
- [ ] Branch mesclada na `main` e publicada, com aprovação do dono. O deploy passou.
- [ ] No site, com duas contas:
  - o nome no Feed abre o perfil, com números, treinos (que abrem o detalhe) e rotinas;
  - "Copiar para minhas rotinas" cria a rotina, que aparece em Treino;
  - perfil privado não seguido mostra o aviso e "Seguir";
  - Pessoas abre o perfil.

**Verify:** Manual. Registrar nas notas, na seção "Resultado da verificação do Plano 10".
