# App de Treinos — Plano 5: Ajustes no treino

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar os ajustes da v1.1 (spec §13, Plano 5):
- legenda dos tipos de série;
- nota por exercício no Treino Ativo, com a nota da última sessão como dica;
- nota geral do treino editável no Treino Ativo e no resumo;
- instrução da rotina por exercício, editável no editor e somente leitura no treino;
- edição de exercício personalizado.

**Architecture:** Nada muda no servidor, porque as colunas `notes` já existem e sincronizam.
- Duas operações novas nos repositórios, cada uma com contrato e implementação em memória e em SQL: `stats.lastExerciseNote` e `exercises.update`.
- A instrução da rotina é congelada no início do treino, como já acontece com os alvos.
- O treino deixa de copiar a nota da rotina para `workout_exercises.notes`, que passa a ser só do usuário.

**Tech Stack:** Expo SDK 58, TypeScript, Jest + RNTL v14 (assíncrono), `node:sqlite` nos testes SQL.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §13.

---

## Contexto para quem executa

- **Branch e pasta:** branch `feat/plano-5-ajustes`, em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Typecheck:** `npx expo customize tsconfig.json && npx tsc --noEmit`.
- **Testes:** `npx jest`. São 452 passando no início.
- **Contratos dos repositórios** ficam em `src/data/repositories/contract/`. Cada suíte roda contra a memória (`src/data/memory/__tests__/*.test.ts`) e contra o SQL (`src/data/sql/__tests__/*.test.ts`, com `/** @jest-environment node */`). Veja `src/data/memory/__tests__/catalog.test.ts` e `src/data/sql/__tests__/catalog.test.ts` como modelo de factory.
- **Helpers e utilitários existentes:**
  - `finishedWorkout(repos, finishedAt, exerciseId, sets)` (contract helpers) cria um treino finalizado e devolve o id.
  - `compareDesc`, `clone` e `notFound` estão em `src/data/memory/store.ts`.
  - `tsKey` está em `src/data/sql/timestamps.ts`.
- **Ordem obrigatória:** os commits do Plano 4 vêm antes. Não mexa em `src/data/powersync/*`.
- **Mensagens de commit** terminam com uma linha em branco e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. O `git add` usa caminhos explícitos.

## Estrutura de arquivos

```
src/features/workout/set-type-help.ts              Textos da legenda (puro)
src/features/workout/components/SetTypeLegend.tsx  Botão "?" + modal da legenda
src/data/repositories/types.ts                      + StatsRepo.lastExerciseNote, ExerciseRepo.update, ExercisePatch
src/data/repositories/contract/notes-contract.ts    Contrato de lastExerciseNote
src/data/repositories/contract/exercise-edit-contract.ts  Contrato de exercises.update
src/data/memory/stats.ts, src/data/memory/exercises.ts    Implementações em memória
src/data/sql/stats.ts, src/data/sql/exercises.ts          Implementações SQL
src/domain/routine-copy.ts                          Não copia mais a nota da rotina
src/features/routines/routine-draft.ts              + ação setNotes
src/features/routines/RoutineExerciseCard.tsx       + campo "Instrução"
src/features/workout/active-logic.ts                + snapshotInstructions, notas no ExerciseVM
src/features/workout/start-workout.ts               + cache de instruções
src/features/workout/useActiveWorkout.ts            + notas anteriores, instruções, ações de nota
src/features/workout/components/ExerciseCard.tsx    + instrução e campo de nota
src/features/workout/components/NoteField.tsx       Campo de texto que grava ao sair (reuso)
src/features/workout/components/ActiveWorkoutView.tsx  + nota do treino, legenda e dica
src/features/workout/components/WorkoutSummaryView.tsx + nota do treino
src/features/exercises/exercise-form.ts             + formulário a partir de um exercício
src/features/exercises/NewExerciseView.tsx          + modo edição
src/features/exercises/ExerciseDetailView.tsx       + botão Editar
app/(app)/exercise/edit/[id].tsx                    Rota de edição
```

---

### Task 0: Legenda dos tipos de série

**Goal:** Explicar o que significam o número, A, D e F. A explicação abre por um botão "?" no Treino Ativo e no editor de rotina. Quem ainda não finalizou nenhum treino vê também uma dica fixa.

**Files:**
- Create: `src/features/workout/set-type-help.ts`, `src/features/workout/components/SetTypeLegend.tsx`
- Modify: `src/features/workout/components/ActiveWorkoutView.tsx`, `src/features/routines/RoutineEditor.tsx`
- Test: `src/features/workout/components/__tests__/SetTypeLegend.test.tsx`

**Acceptance Criteria:**
- [ ] `SET_TYPE_HELP` lista 4 entradas em ordem: Normal (badge "1"), Aquecimento (A), Drop set (D) e Até a falha (F), cada uma com uma explicação curta.
- [ ] O botão de acessibilidade "O que significam A, D e F?" abre um modal com as 4 explicações. "Entendi" fecha.
- [ ] O Treino Ativo mostra o botão no lugar do texto de rodapé atual. Sem nenhum treino finalizado, mostra também o cartão de dica.
- [ ] O editor de rotina mostra o botão logo abaixo do campo Nome.

**Verify:** `npx jest src/features/workout src/features/routines` → PASS

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/workout/components/__tests__/SetTypeLegend.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetTypeLegendButton } from '@/features/workout/components/SetTypeLegend';
import { SET_TYPE_HELP } from '@/features/workout/set-type-help';

describe('legenda dos tipos de série', () => {
  it('tem as quatro entradas em ordem', () => {
    expect(SET_TYPE_HELP.map((h) => h.badge)).toEqual(['1', 'A', 'D', 'F']);
    expect(SET_TYPE_HELP.map((h) => h.title)).toEqual(['Normal', 'Aquecimento', 'Drop set', 'Até a falha']);
  });

  it('abre e fecha o modal', async () => {
    await render(<SetTypeLegendButton />);
    expect(screen.queryByText('Aquecimento')).toBeNull();
    await fireEvent.press(screen.getByLabelText('O que significam A, D e F?'));
    expect(screen.getByText('Aquecimento')).toBeTruthy();
    expect(screen.getByText(/Não conta para volume nem recordes/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Entendi'));
    expect(screen.queryByText('Aquecimento')).toBeNull();
  });
});
```

Run: `npx jest src/features/workout/components/__tests__/SetTypeLegend.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/workout/set-type-help.ts`:

```ts
import type { SetType } from '@/domain/types';

export interface SetTypeHelp {
  type: SetType;
  badge: string;
  title: string;
  description: string;
}

export const SET_TYPE_HELP: SetTypeHelp[] = [
  { type: 'normal', badge: '1', title: 'Normal', description: 'Série de trabalho. O número é a ordem da série no exercício.' },
  { type: 'warmup', badge: 'A', title: 'Aquecimento', description: 'Série leve para preparar o movimento. Não conta para volume nem recordes.' },
  { type: 'drop', badge: 'D', title: 'Drop set', description: 'Logo após a série anterior, reduz a carga e continua sem descanso.' },
  { type: 'failure', badge: 'F', title: 'Até a falha', description: 'Série levada até não conseguir fazer mais uma repetição com boa execução.' },
];
```

`src/features/workout/components/SetTypeLegend.tsx`:

```tsx
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { SET_TYPE_HELP } from '../set-type-help';
import { SetBadge } from './SetBadge';

export function SetTypeLegendButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="O que significam A, D e F?"
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <AppText variant="label" tone="primary">O que significam A, D e F?</AppText>
      </Pressable>
      {open ? (
        <Modal transparent animationType="fade" visible onRequestClose={() => setOpen(false)}>
          <View style={styles.backdrop}>
            <View style={styles.sheet} accessibilityViewIsModal>
              <AppText variant="title">Tipos de série</AppText>
              {SET_TYPE_HELP.map((h) => (
                <View key={h.type} style={styles.row}>
                  <SetBadge label={h.badge} setType={h.type} />
                  <View style={styles.text}>
                    <AppText variant="heading">{h.title}</AppText>
                    <AppText tone="muted">{h.description}</AppText>
                  </View>
                </View>
              ))}
              <AppText tone="faint">Toque no número da série para trocar o tipo; segure para remover.</AppText>
              <Button label="Entendi" onPress={() => setOpen(false)} fullWidth />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'center', paddingVertical: spacing.xs },
  pressed: { opacity: 0.7 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.xl, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  text: { flex: 1, gap: 2 },
});
```

- [ ] **Step 3: Colocar nas telas**

Em `src/features/workout/components/ActiveWorkoutView.tsx`:
- importe `import { useLiveQuery } from '@/data/useLiveQuery';`, `import { Card } from '@/ui/components';` (junto aos imports do kit) e `import { SetTypeLegendButton } from './SetTypeLegend';`;
- dentro do componente, antes do primeiro `return`, adicione `const firstTime = useLiveQuery(async (r) => (await r.workouts.listFinished({ limit: 1 })).length === 0, []);`;
- substitua a linha
  ```tsx
  <AppText variant="label" tone="faint" center>Toque no número da série para mudar o tipo; segure para remover.</AppText>
  ```
  por
  ```tsx
  <SetTypeLegendButton />
  ```
- logo depois de `<ScreenContainer>`, antes do `EmptyState`, insira:
  ```tsx
  {firstTime.data ? (
    <Card>
      <AppText variant="heading">Dica</AppText>
      <AppText tone="muted">Toque no ✓ para concluir a série com os valores mostrados. Toque no número da série para marcar aquecimento (A), drop set (D) ou falha (F).</AppText>
    </Card>
  ) : null}
  ```

Os hooks precisam ser chamados antes de qualquer `return` condicional do componente. Ponha o `useLiveQuery` junto aos outros hooks do topo.

Em `src/features/routines/RoutineEditor.tsx`, importe `import { SetTypeLegendButton } from '@/features/workout/components/SetTypeLegend';` e insira `<SetTypeLegendButton />` logo depois do `TextField` do nome da rotina.

Run: `npx jest src/features/workout src/features/routines` → Expected: PASS. Se algum teste existente do Treino Ativo procurava o texto antigo de rodapé, atualize-o para procurar o rótulo `'O que significam A, D e F?'`.

- [ ] **Step 4: Commit**

```bash
git add src/features/workout/set-type-help.ts src/features/workout/components/SetTypeLegend.tsx src/features/workout/components/__tests__/SetTypeLegend.test.tsx src/features/workout/components/ActiveWorkoutView.tsx src/features/routines/RoutineEditor.tsx
git commit -m "feat(treino): legenda dos tipos de série e dica do primeiro treino

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Inclua no `git add` os testes existentes que precisaram mudar.

---

### Task 1: `stats.lastExerciseNote`

**Goal:** Obter a nota mais recente que o usuário escreveu para um exercício, para mostrá-la como dica no próximo treino.

**Files:**
- Modify: `src/data/repositories/types.ts`, `src/data/memory/stats.ts`, `src/data/sql/stats.ts`
- Create: `src/data/repositories/contract/notes-contract.ts`
- Test: `src/data/memory/__tests__/notes.test.ts`, `src/data/sql/__tests__/notes.test.ts`

**Acceptance Criteria:**
- [ ] A função percorre os treinos finalizados do mais recente para o mais antigo, por `finishedAt DESC, id DESC`, e devolve a primeira nota não vazia (aparada) de uma ocorrência do exercício.
- [ ] Ignora treinos em andamento e o `excludeWorkoutId`. Sem nota, devolve `null`.
- [ ] O contrato passa na memória e no SQL.

**Verify:** `npx jest src/data` → PASS

**Steps:**

- [ ] **Step 1: Interface**

Em `src/data/repositories/types.ts`, dentro de `interface StatsRepo`, depois de `lastWorkoutSets`:

```ts
  /**
   * Nota não vazia (aparada) mais recente do usuário para o exercício: percorre os treinos finalizados
   * por `finishedAt DESC, id DESC` e, em cada um, as ocorrências por position. `null` se não houver.
   */
  lastExerciseNote(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<string | null>;
```

- [ ] **Step 2: Contrato e testes (falham)**

`src/data/repositories/contract/notes-contract.ts`:

```ts
import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, PULLUP_ID, SEED_EXERCISES, USER_ID } from './fixtures';
import { finishedWorkout } from './helpers';

async function noteOn(repos: Repos, workoutId: string, note: string) {
  const w = await repos.workouts.get(workoutId);
  await repos.workouts.updateExercise(w!.exercises[0].id, { notes: note });
}

export function describeNotesContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — notas por exercício`, () => {
    let repos: Repos;
    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('devolve a nota mais recente não vazia', async () => {
      const a = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
      const b = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
      await noteOn(repos, a, 'banco 3');
      await noteOn(repos, b, '   ');
      expect(await repos.stats.lastExerciseNote(BENCH_ID)).toBe('banco 3');
      await noteOn(repos, b, '  pegada fechada ');
      expect(await repos.stats.lastExerciseNote(BENCH_ID)).toBe('pegada fechada');
      expect(await repos.stats.lastExerciseNote(BENCH_ID, { excludeWorkoutId: b })).toBe('banco 3');
    });

    it('ignora treino em andamento e outros exercícios', async () => {
      const open = await repos.workouts.start({ name: 'Aberto', routineId: null, exercises: [{ exerciseId: BENCH_ID, notes: 'em andamento' }] });
      expect(open.exercises[0].notes).toBe('em andamento');
      const other = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', PULLUP_ID, [{ weightKg: 0, reps: 10, done: true }]);
      await noteOn(repos, other, 'elástico azul');
      expect(await repos.stats.lastExerciseNote(BENCH_ID)).toBeNull();
      expect(await repos.stats.lastExerciseNote(PULLUP_ID)).toBe('elástico azul');
    });
  });
}
```

`src/data/memory/__tests__/notes.test.ts`:

```ts
import { createMemoryRepos } from '@/data/memory';
import { describeNotesContract } from '@/data/repositories/contract/notes-contract';

describeNotesContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
```

`src/data/sql/__tests__/notes.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeNotesContract } from '@/data/repositories/contract/notes-contract';

describeNotesContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});
```

Run: `npx jest src/data` → Expected: FAIL (função inexistente e erro de tipo)

- [ ] **Step 3: Implementar**

Em `src/data/memory/stats.ts`, dentro do objeto devolvido, depois de `lastWorkoutSets`, use os helpers `finishedAsc` e `occurrences` que já existem no arquivo:

```ts
    async lastExerciseNote(exerciseId, opts = {}) {
      for (const w of finishedAsc(opts.excludeWorkoutId).reverse()) {
        const note = occurrences(w, exerciseId)
          .map((e) => e.notes.trim())
          .find((n) => n !== '');
        if (note) return note;
      }
      return null;
    },
```

Em `src/data/sql/stats.ts`, dentro do objeto devolvido, depois de `lastWorkoutSets`:

```ts
    async lastExerciseNote(exerciseId, opts = {}) {
      const exclude = opts.excludeWorkoutId ?? null;
      const row = await db.getOptional<{ notes: string }>(
        `SELECT we.notes FROM workout_exercises we
         JOIN workouts w ON w.id = we.workout_id
         WHERE w.user_id = ? AND we.user_id = w.user_id AND we.exercise_id = ? AND w.finished_at IS NOT NULL
           AND (? IS NULL OR w.id <> ?) AND TRIM(COALESCE(we.notes, '')) <> ''
         ORDER BY ${tsKey('w.finished_at')} DESC, w.id DESC, we.position, we.id
         LIMIT 1`,
        [userId, exerciseId, exclude, exclude],
      );
      return row ? row.notes.trim() : null;
    },
```

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/data/repositories/types.ts src/data/repositories/contract/notes-contract.ts src/data/memory/stats.ts src/data/sql/stats.ts src/data/memory/__tests__/notes.test.ts src/data/sql/__tests__/notes.test.ts
git commit -m "feat(data): última nota do usuário por exercício

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `exercises.update`

**Goal:** Editar um exercício personalizado do próprio usuário.

**Files:**
- Modify: `src/data/repositories/types.ts`, `src/data/memory/exercises.ts`, `src/data/sql/exercises.ts`
- Create: `src/data/repositories/contract/exercise-edit-contract.ts`
- Test: `src/data/memory/__tests__/exercise-edit.test.ts`, `src/data/sql/__tests__/exercise-edit.test.ts`

**Acceptance Criteria:**
- [ ] `update(id, patch)` altera nome (aparado), tipo, músculo principal, músculos secundários e equipamento. `undefined` mantém o valor atual. Chaves fora da lista são ignoradas.
- [ ] Rejeita exercício do catálogo global, de outro usuário ou com id desconhecido. Rejeita nome vazio sem alterar nada.
- [ ] Notifica os assinantes, e o contrato passa na memória e no SQL.

**Verify:** `npx jest src/data` → PASS

**Steps:**

- [ ] **Step 1: Interface**

Em `src/data/repositories/types.ts`, antes de `export interface ExerciseRepo`:

```ts
/** Ver "Patches" no topo: `undefined` mantém. Chaves fora deste tipo são ignoradas. */
export type ExercisePatch = Partial<Pick<Exercise, 'name' | 'trackingType' | 'primaryMuscle' | 'secondaryMuscles' | 'equipment'>>;
```

Dentro de `interface ExerciseRepo`, depois de `create`:

```ts
  /**
   * Edita um exercício do usuário (o Plano 6 estende ao admin no catálogo). Nome é aparado e não pode
   * ficar vazio. Rejeita catálogo global, outro usuário ou id desconhecido.
   */
  update(id: string, patch: ExercisePatch): Promise<void>;
```

- [ ] **Step 2: Contrato e testes (falham)**

`src/data/repositories/contract/exercise-edit-contract.ts`:

```ts
import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, OTHER_USER_EXERCISE, SEED_EXERCISES, USER_ID } from './fixtures';
import { eventually } from './helpers';

export function describeExerciseEditContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — editar exercício`, () => {
    let repos: Repos;
    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    const create = () =>
      repos.exercises.create({ name: 'Remada Pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra' });

    it('altera campos e mantém os omitidos', async () => {
      const e = await create();
      await repos.exercises.update(e.id, { name: '  Remada Pendlay (pausa) ', secondaryMuscles: ['biceps', 'lombar'], primaryMuscle: undefined });
      expect(await repos.exercises.get(e.id)).toEqual({ ...e, name: 'Remada Pendlay (pausa)', secondaryMuscles: ['biceps', 'lombar'] });
      await repos.exercises.update(e.id, { trackingType: 'duration', equipment: 'halteres' });
      expect(await repos.exercises.get(e.id)).toMatchObject({ trackingType: 'duration', equipment: 'halteres', primaryMuscle: 'costas' });
    });

    it('ignora chaves extras', async () => {
      const e = await create();
      const forged = { name: 'Novo', id: 'x', userId: 'y', archivedAt: '2026-01-01T00:00:00.000Z' };
      await repos.exercises.update(e.id, forged);
      expect(await repos.exercises.get(e.id)).toEqual({ ...e, name: 'Novo' });
    });

    it('rejeita catálogo, outro usuário, desconhecido e nome vazio', async () => {
      const e = await create();
      await expect(repos.exercises.update(BENCH_ID, { name: 'x' })).rejects.toThrow();
      await expect(repos.exercises.update(OTHER_USER_EXERCISE.id, { name: 'x' })).rejects.toThrow();
      await expect(repos.exercises.update('nao-existe', { name: 'x' })).rejects.toThrow();
      await expect(repos.exercises.update(e.id, { name: '   ' })).rejects.toThrow();
      expect((await repos.exercises.get(e.id))?.name).toBe('Remada Pendlay');
    });

    it('notifica assinantes', async () => {
      const e = await create();
      let calls = 0;
      const off = repos.subscribe(() => calls++);
      await repos.exercises.update(e.id, { name: 'Outro' });
      await eventually(() => calls > 0);
      off();
    });
  });
}
```

`src/data/memory/__tests__/exercise-edit.test.ts`:

```ts
import { createMemoryRepos } from '@/data/memory';
import { describeExerciseEditContract } from '@/data/repositories/contract/exercise-edit-contract';

describeExerciseEditContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
```

`src/data/sql/__tests__/exercise-edit.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeExerciseEditContract } from '@/data/repositories/contract/exercise-edit-contract';

describeExerciseEditContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});
```

Run: `npx jest src/data` → Expected: FAIL

- [ ] **Step 3: Implementar**

Em `src/data/memory/exercises.ts`, importe `ExercisePatch` junto aos tipos de `../repositories/types` e, depois de `create`, adicione:

```ts
    async update(id, patch: ExercisePatch) {
      const found = store.exercises.find((e) => e.id === id && visible(e));
      if (!found) throw notFound('Exercício', id);
      if (found.userId === null) throw new Error('Exercícios do catálogo não podem ser editados');
      const name = patch.name === undefined ? undefined : patch.name.trim();
      if (name === '') throw new Error('Nome do exercício não pode ficar vazio');
      if (name !== undefined) found.name = name;
      if (patch.trackingType !== undefined) found.trackingType = patch.trackingType;
      if (patch.primaryMuscle !== undefined) found.primaryMuscle = patch.primaryMuscle;
      if (patch.secondaryMuscles !== undefined) found.secondaryMuscles = [...patch.secondaryMuscles];
      if (patch.equipment !== undefined) found.equipment = patch.equipment;
      store.changed();
    },
```

Em `src/data/sql/exercises.ts`, importe `ExercisePatch` e, depois de `create`, adicione:

```ts
    async update(id, patch: ExercisePatch) {
      const row = await db.getOptional<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE id = ? AND ${visible}`, [id, userId]);
      if (!row) throw notFound('Exercício', id);
      if (row.user_id === null) throw new Error('Exercícios do catálogo não podem ser editados');
      const name = patch.name === undefined ? undefined : patch.name.trim();
      if (name === '') throw new Error('Nome do exercício não pode ficar vazio');
      const sets: string[] = [];
      const params: SqlParam[] = [];
      const put = (column: string, value: SqlParam) => {
        sets.push(`${column} = ?`);
        params.push(value);
      };
      if (name !== undefined) put('name', name);
      if (patch.trackingType !== undefined) put('tracking_type', patch.trackingType);
      if (patch.primaryMuscle !== undefined) put('primary_muscle', patch.primaryMuscle);
      if (patch.secondaryMuscles !== undefined) put('secondary_muscles', JSON.stringify(patch.secondaryMuscles));
      if (patch.equipment !== undefined) put('equipment', patch.equipment);
      if (sets.length === 0) return;
      await db.execute(`UPDATE exercises SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, [...params, id, userId]);
    },
```

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/data/repositories/types.ts src/data/repositories/contract/exercise-edit-contract.ts src/data/memory/exercises.ts src/data/sql/exercises.ts src/data/memory/__tests__/exercise-edit.test.ts src/data/sql/__tests__/exercise-edit.test.ts
git commit -m "feat(data): editar exercício personalizado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Instrução da rotina e notas na lógica do treino

**Goal:** Separar a instrução da rotina da nota do usuário e levar as duas, mais a nota anterior, para o modelo do Treino Ativo, com ações para gravar a nota do exercício e a nota do treino.

**Files:**
- Modify: `src/domain/routine-copy.ts`, `src/domain/__tests__/routine-copy.test.ts`
- Modify: `src/features/routines/routine-draft.ts`, `src/features/routines/RoutineExerciseCard.tsx`
- Modify: `src/features/workout/active-logic.ts`, `src/features/workout/start-workout.ts`, `src/features/workout/useActiveWorkout.ts`
- Test: `src/features/routines/__tests__/routine-draft.test.ts` (acrescentar), `src/features/workout/__tests__/active-logic.test.ts` (acrescentar), `src/features/workout/__tests__/useActiveWorkout.test.tsx` (acrescentar)

**Acceptance Criteria:**
- [ ] `workoutExercisesFromRoutine` passa `notes: ''`, e a nota da rotina não vira mais a nota do exercício no treino.
- [ ] O rascunho de rotina tem a ação `setNotes`, e o cartão de exercício da rotina tem o campo "Instrução".
- [ ] `snapshotInstructions(routine, workout)` casa a k-ésima ocorrência do exercício, como `snapshotTargets`, e só inclui instruções não vazias.
- [ ] O `ExerciseVM` ganha `note` (do treino), `previousNote` (de `lastExerciseNote`) e `instruction` (congelada no início).
- [ ] O hook expõe `actions.updateExerciseNote(workoutExerciseId, text)` e `actions.updateWorkoutNotes(text)`. Os dois gravam só quando o texto mudou.

**Verify:** `npx jest src/domain src/features && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Rotina não copia nota (teste primeiro)**

Em `src/domain/__tests__/routine-copy.test.ts`, na expectativa de `workoutExercisesFromRoutine`, troque `notes: 'leve'` por `notes: ''` no objeto do exercício `fly`. Rode e veja falhar. Depois, em `src/domain/routine-copy.ts`, dentro de `workoutExercisesFromRoutine`, troque `notes: e.notes,` por:

```ts
    // A nota da rotina é instrução (somente leitura no treino); a nota do treino é do usuário.
    notes: '',
```

Não mude `routineFromWorkout`: ao salvar um treino como rotina, a nota do usuário vira a instrução.

- [ ] **Step 2: Ação `setNotes` no rascunho (teste primeiro)**

Acrescente a `src/features/routines/__tests__/routine-draft.test.ts`:

```ts
it('setNotes altera a instrução do exercício', () => {
  const state = routineDraftReducer(emptyRoutine('r1'), addExercisesAction(['e1'], (() => { let n = 0; return () => `id-${++n}`; })(), 1));
  const reId = state.exercises[0].id;
  const next = routineDraftReducer(state, { type: 'setNotes', routineExerciseId: reId, notes: 'Descer em 3 s' });
  expect(next.exercises[0].notes).toBe('Descer em 3 s');
  expect(state.exercises[0].notes).toBe('');
});
```

Importe `addExercisesAction`, `emptyRoutine` e `routineDraftReducer` de `@/features/routines/routine-draft` se o arquivo ainda não importar.

Em `src/features/routines/routine-draft.ts`, acrescente ao tipo `DraftAction`:

```ts
  | { type: 'setNotes'; routineExerciseId: string; notes: string }
```

e ao `switch` do reducer, antes de `case 'toggleSupersetWithNext':`:

```ts
    case 'setNotes':
      return mapExercise(state, action.routineExerciseId, (e) => ({ ...e, notes: action.notes }));
```

Em `src/features/routines/RoutineExerciseCard.tsx`, importe `TextField` junto aos componentes do kit. Insira antes do `<Button label="Adicionar série" …/>`:

```tsx
      <TextField
        label="Instrução"
        placeholder="Ex.: descer em 3 s, banco no 3"
        accessibilityLabel={`Instrução de ${name}`}
        value={re.notes}
        onChangeText={(notes) => dispatch({ type: 'setNotes', routineExerciseId: re.id, notes })}
        multiline
      />
```

- [ ] **Step 3: Lógica pura (testes primeiro)**

Acrescente a `src/features/workout/__tests__/active-logic.test.ts`. Reaproveite as fixtures do arquivo, se já houver um `workout` e uma `routine` de exemplo. Senão, use estas:

```ts
import { buildExerciseVMs, snapshotInstructions } from '@/features/workout/active-logic';
import type { RoutineDetail, WorkoutDetail } from '@/domain/types';

describe('instruções e notas', () => {
  const routine: RoutineDetail = {
    id: 'r', name: 'R', notes: '', position: 0,
    exercises: [
      { id: 're1', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: 'Pausa no peito', sets: [] },
      { id: 're2', exerciseId: 'bench', position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
    ],
  };
  const workout: WorkoutDetail = {
    id: 'w', routineId: 'r', name: 'R', notes: '', startedAt: '2026-11-29T10:00:00.000Z', finishedAt: null,
    exercises: [
      { id: 'we1', workoutId: 'w', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: 'minha nota', sets: [] },
      { id: 'we2', workoutId: 'w', exerciseId: 'bench', position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
    ],
  };

  it('snapshotInstructions casa a k-ésima ocorrência e ignora vazias', () => {
    expect(snapshotInstructions(routine, workout)).toEqual({ we1: 'Pausa no peito' });
    expect(snapshotInstructions(null, workout)).toEqual({});
  });

  it('VM traz nota, nota anterior e instrução', () => {
    const vms = buildExerciseVMs({
      workout,
      exercisesById: new Map(),
      previousSets: {},
      targets: {},
      previousNotes: { bench: 'banco 3' },
      instructions: { we1: 'Pausa no peito' },
    });
    expect(vms.map((v) => [v.note, v.previousNote, v.instruction])).toEqual([
      ['minha nota', 'banco 3', 'Pausa no peito'],
      ['', 'banco 3', null],
    ]);
  });
});
```

Em `src/features/workout/active-logic.ts`:

1. Acrescente ao `ExerciseVM`:
   ```ts
     /** Nota do usuário neste treino. */
     note: string;
     /** Última nota do usuário para este exercício em outro treino (dica). */
     previousNote: string | null;
     /** Instrução da rotina, congelada no início do treino (somente leitura). */
     instruction: string | null;
   ```
2. Acrescente ao `BuildInput`:
   ```ts
     /** Por id de exercício do catálogo. */
     previousNotes?: Record<string, string | null>;
     /** Por id de exercício do treino. */
     instructions?: Record<string, string>;
   ```
3. Em `buildExerciseVMs`, desestruture também `previousNotes = {}` e `instructions = {}`. No objeto devolvido, depois de `trackingType,`, acrescente:
   ```ts
         note: we.notes,
         previousNote: previousNotes[we.exerciseId] ?? null,
         instruction: instructions[we.id] ?? null,
   ```
4. Exporte a função:
   ```ts
   /** Instruções da rotina por exercício do treino (mesmo casamento de `snapshotTargets`). */
   export function snapshotInstructions(routine: RoutineDetail | null, workout: WorkoutDetail): Record<string, string> {
     if (!routine) return {};
     const pools = new Map<string, RoutineExercise[]>();
     for (const re of [...routine.exercises].sort(byPosition)) pools.set(re.exerciseId, [...(pools.get(re.exerciseId) ?? []), re]);
     const used = new Map<string, number>();
     const out: Record<string, string> = {};
     for (const we of orderedExercises(workout)) {
       const k = used.get(we.exerciseId) ?? 0;
       used.set(we.exerciseId, k + 1);
       const note = pools.get(we.exerciseId)?.[k]?.notes.trim();
       if (note) out[we.id] = note;
     }
     return out;
   }
   ```

Em `src/features/workout/start-workout.ts`, acrescente o cache paralelo ao dos alvos e use-o no início por rotina:

```ts
const instructionsByWorkout = new Map<string, Record<string, string>>();

export async function loadInstructions(repos: Repos, workout: WorkoutDetail): Promise<Record<string, string>> {
  const cached = instructionsByWorkout.get(workout.id);
  if (cached) return cached;
  const routine = workout.routineId ? await repos.routines.get(workout.routineId) : null;
  const instructions = snapshotInstructions(routine, workout);
  instructionsByWorkout.set(workout.id, instructions);
  return instructions;
}
```

Importe `snapshotInstructions` de `./active-logic`. Em `startRoutineWorkout`, depois de `rememberTargets(...)`, acrescente `instructionsByWorkout.set(workout.id, snapshotInstructions(routine, workout));`. Em `forgetTargets`, acrescente `instructionsByWorkout.delete(workoutId);`.

- [ ] **Step 4: Hook (teste primeiro)**

Acrescente a `src/features/workout/__tests__/useActiveWorkout.test.tsx` um caso no padrão dos existentes. Use o mesmo `renderHook` e o mesmo wrapper com `testRepos`:

```tsx
it('expõe notas e grava a nota do exercício e do treino só quando mudam', async () => {
  const repos = testRepos();
  const prev = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
  const prevWorkout = await repos.workouts.get(prev);
  await repos.workouts.updateExercise(prevWorkout!.exercises[0].id, { notes: 'banco 3' });
  const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{}] }] });
  const { result } = await mount(repos, w.id, createFakeRestNotifier());
  await waitFor(() => expect(result.current.exercises[0]?.previousNote).toBe('banco 3'));

  const spy = jest.spyOn(repos.workouts, 'updateExercise');
  await act(() => result.current.actions.updateExerciseNote(w.exercises[0].id, 'pegada fechada'));
  await act(() => result.current.actions.updateExerciseNote(w.exercises[0].id, 'pegada fechada'));
  await waitFor(() => expect(result.current.exercises[0].note).toBe('pegada fechada'));
  expect(spy).toHaveBeenCalledTimes(1);

  await act(() => result.current.actions.updateWorkoutNotes('Dia pesado'));
  expect((await repos.workouts.get(w.id))?.notes).toBe('Dia pesado');
});
```

`mount(repos, workoutId, notifier)` é o helper do próprio arquivo, e `createFakeRestNotifier`, `finishedWorkout` e `BENCH_ID` já estão importados nele.

Em `src/features/workout/useActiveWorkout.ts`:
1. Acrescente a `ActiveData` os campos `previousNotes: Record<string, string | null>` e `instructions: Record<string, string>`.
2. Crie, junto aos outros caches, `const noteCache = useRef(new Map<string, string | null>());`.
3. No `useLiveQuery`:
   - troque o `Promise.all` para carregar também as instruções: `const [profile, rest, targets, instructions] = await Promise.all([r.profile.get(), r.restTimer.get(), loadTargets(r, workout), loadInstructions(r, workout)]);`;
   - dentro do laço `for (const id of ids)` que preenche os caches, acrescente: `if (!noteCache.current.has(id)) noteCache.current.set(id, await r.stats.lastExerciseNote(id, { excludeWorkoutId: workoutId }));`;
   - monte `const previousNotes: Record<string, string | null> = {};` com `previousNotes[id] = noteCache.current.get(id) ?? null;` no segundo laço;
   - inclua `previousNotes, instructions` no objeto devolvido.
4. Importe `loadInstructions` de `./start-workout`.
5. Acrescente a `ActiveWorkoutActions`:
   ```ts
     /** Grava a nota do exercício (só se mudou). */
     updateExerciseNote(workoutExerciseId: string, text: string): Promise<void>;
     /** Grava a nota geral do treino (só se mudou). */
     updateWorkoutNotes(text: string): Promise<void>;
   ```
6. Implemente as duas junto às outras ações. `data` é o resultado atual do live query:
   ```ts
     updateExerciseNote: async (workoutExerciseId, text) => {
       const current = data?.workout.exercises.find((e) => e.id === workoutExerciseId)?.notes;
       if (current === undefined || current === text) return;
       await repos.workouts.updateExercise(workoutExerciseId, { notes: text });
     },
     updateWorkoutNotes: async (text) => {
       if (!data || data.workout.notes === text) return;
       await repos.workouts.update(workoutId, { notes: text });
     },
   ```

Siga o padrão do arquivo. Se as ações forem montadas num objeto com `useMemo` ou funções nomeadas, encaixe estas duas do mesmo jeito.

Run: `npx jest src/domain src/features && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/domain/routine-copy.ts src/domain/__tests__/routine-copy.test.ts src/features/routines/routine-draft.ts src/features/routines/RoutineExerciseCard.tsx src/features/routines/__tests__/routine-draft.test.ts src/features/workout/active-logic.ts src/features/workout/start-workout.ts src/features/workout/useActiveWorkout.ts src/features/workout/__tests__/active-logic.test.ts src/features/workout/__tests__/useActiveWorkout.test.tsx
git commit -m "feat(treino): instrução da rotina separada da nota do usuário e ações de nota

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Notas na tela do treino e no resumo

**Goal:** Campo de nota em cada exercício, com a instrução da rotina e a nota anterior visíveis, e nota geral do treino no Treino Ativo e no resumo.

**Files:**
- Create: `src/features/workout/components/NoteField.tsx`
- Modify: `src/features/workout/components/ExerciseCard.tsx`, `src/features/workout/components/ActiveWorkoutView.tsx`, `src/features/workout/components/WorkoutSummaryView.tsx`
- Test: `src/features/workout/components/__tests__/NoteField.test.tsx`, `src/features/workout/components/__tests__/ActiveWorkoutView.test.tsx` (acrescentar), `src/features/workout/components/__tests__/WorkoutSummaryView.test.tsx` (acrescentar)

**Acceptance Criteria:**
- [ ] O `NoteField` mostra o valor salvo, guarda um rascunho enquanto o campo tem foco e chama `onCommit(texto)` ao sair, só se o texto mudou. O placeholder é configurável.
- [ ] O `ExerciseCard` mostra a instrução (ícone de informação + texto) quando houver. O campo "Anotação de {exercício}" usa como placeholder `Última vez: {previousNote}` ou `Anotação`.
- [ ] O Treino Ativo tem o campo "Notas do treino" acima dos exercícios.
- [ ] O resumo tem o campo "Notas do treino" editável, que grava com `workouts.update`.

**Verify:** `npx jest src/features/workout && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste do campo (falha)**

`src/features/workout/components/__tests__/NoteField.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { NoteField } from '@/features/workout/components/NoteField';

describe('NoteField', () => {
  it('grava ao sair só se mudou', async () => {
    const onCommit = jest.fn();
    await render(<NoteField value="banco 3" accessibilityLabel="Nota" placeholder="Anotação" onCommit={onCommit} />);
    const input = screen.getByLabelText('Nota');
    await fireEvent(input, 'focus');
    await fireEvent(input, 'blur');
    expect(onCommit).not.toHaveBeenCalled();
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, 'banco 4');
    await fireEvent(input, 'blur');
    expect(onCommit).toHaveBeenCalledWith('banco 4');
  });
});
```

Run: `npx jest src/features/workout/components/__tests__/NoteField.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar o campo**

`src/features/workout/components/NoteField.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';
import { colors, radii, spacing, typography } from '@/ui/theme';

export interface NoteFieldProps {
  value: string;
  accessibilityLabel: string;
  placeholder: string;
  onCommit: (text: string) => void;
}

/** Texto livre que grava ao sair do campo e só se mudou (o rascunho não é sobrescrito pelo sync). */
export function NoteField({ value, accessibilityLabel, placeholder, onCommit }: NoteFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
      value={draft ?? value}
      multiline
      onFocus={() => setDraft(value)}
      onChangeText={setDraft}
      onBlur={() => {
        const text = draft ?? value;
        setDraft(null);
        if (text !== value) onCommit(text);
      }}
      style={styles.input}
    />
  );
}

const styles = StyleSheet.create({
  input: { ...typography.body, color: colors.text, backgroundColor: colors.surfaceAlt, borderRadius: radii.control, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minHeight: 40 },
});
```

- [ ] **Step 3: Testes das telas (falham)**

Acrescente a `src/features/workout/components/__tests__/ActiveWorkoutView.test.tsx`, no padrão dos testes existentes (mesmo helper de montagem e mesmos callbacks):

```tsx
it('mostra instrução, nota anterior e grava as notas', async () => {
  const repos = testRepos();
  await repos.routines.save({
    id: 'r1', name: 'Push', notes: '', position: 0,
    exercises: [{ id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: 'Pausa no peito', sets: [] }],
  });
  const prev = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
  await repos.workouts.updateExercise((await repos.workouts.get(prev))!.exercises[0].id, { notes: 'banco 3' });
  const w = await startRoutineWorkout(repos, 'r1');
  await renderWithData(<ActiveWorkoutView workoutId={w.id} onMinimize={jest.fn()} onFinished={jest.fn()} onDiscarded={jest.fn()} />, { repos });

  expect(await screen.findByText('Pausa no peito')).toBeTruthy();
  const note = screen.getByLabelText('Anotação de Supino reto (barra)');
  expect(note.props.placeholder).toBe('Última vez: banco 3');
  await fireEvent(note, 'focus');
  await fireEvent.changeText(note, 'banco 4');
  await fireEvent(note, 'blur');
  const general = screen.getByLabelText('Notas do treino');
  await fireEvent(general, 'focus');
  await fireEvent.changeText(general, 'Dia pesado');
  await fireEvent(general, 'blur');
  await waitFor(async () => {
    const saved = await repos.workouts.get(w.id);
    expect(saved?.exercises[0].notes).toBe('banco 4');
    expect(saved?.notes).toBe('Dia pesado');
  });
});
```

As props de `ActiveWorkoutView` são `workoutId`, `onFinished`, `onDiscarded`, `onMinimize` e `now?`. Acrescente ao arquivo de teste os imports de `finishedWorkout`, `BENCH_ID` e `startRoutineWorkout` que ainda não existirem.

Acrescente a `src/features/workout/components/__tests__/WorkoutSummaryView.test.tsx`:

```tsx
it('edita as notas do treino no resumo', async () => {
  const repos = testRepos();
  const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
  await renderWithData(<WorkoutSummaryView workoutId={id} onDone={jest.fn()} />, { repos });
  const field = await screen.findByLabelText('Notas do treino');
  await fireEvent(field, 'focus');
  await fireEvent.changeText(field, 'Ótimo treino');
  await fireEvent(field, 'blur');
  await waitFor(async () => expect((await repos.workouts.get(id))?.notes).toBe('Ótimo treino'));
});
```

Run: `npx jest src/features/workout` → Expected: FAIL nos dois casos novos

- [ ] **Step 4: Ligar nas telas**

Em `src/features/workout/components/ExerciseCard.tsx`:
1. Acrescente a `ExerciseCardProps`: `onUpdateNote: (text: string) => void;` e desestruture a prop.
2. Importe `import { NoteField } from './NoteField';`.
3. Logo depois do bloco `{menuOpen ? (...) : null}`, insira:
   ```tsx
      {vm.instruction ? (
        <View style={styles.instruction}>
          <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
          <AppText tone="muted" style={styles.instructionText}>{vm.instruction}</AppText>
        </View>
      ) : null}
      <NoteField
        value={vm.note}
        accessibilityLabel={`Anotação de ${vm.name}`}
        placeholder={vm.previousNote ? `Última vez: ${vm.previousNote}` : 'Anotação'}
        onCommit={onUpdateNote}
      />
   ```
4. No `StyleSheet`, acrescente `instruction: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }` e `instructionText: { flex: 1 }`.

Em `src/features/workout/components/ActiveWorkoutView.tsx`:
1. Importe `import { NoteField } from './NoteField';`.
2. No `ExerciseCard`, passe `onUpdateNote={(text) => run(actions.updateExerciseNote(id, text))}`.
3. Logo depois da dica do primeiro treino (Task 0), antes do `EmptyState`, insira:
   ```tsx
        <NoteField value={workout.notes} accessibilityLabel="Notas do treino" placeholder="Notas do treino (como você está, o que ajustar…)" onCommit={(text) => run(actions.updateWorkoutNotes(text))} />
   ```

Em `src/features/workout/components/WorkoutSummaryView.tsx`:
1. Importe `useData` de `@/data/DataContext` e `NoteField` de `./NoteField`.
2. No topo do componente, acrescente `const { repos } = useData();`.
3. A nota precisa do texto atual do treino, mas o `WorkoutSummary` não o carrega. Acrescente `notes: string` à interface `WorkoutSummary` em `src/features/workout/summary.ts` e `notes: workout.notes,` ao objeto devolvido por `computeSummary`.
4. Logo antes do cabeçalho `Recordes`, insira:
   ```tsx
      <NoteField value={s.notes} accessibilityLabel="Notas do treino" placeholder="Notas do treino" onCommit={(text) => void repos.workouts.update(s.workoutId, { notes: text })} />
   ```
5. Acrescente `src/features/workout/summary.ts` ao commit.

Run: `npx jest src/features && npx tsc --noEmit` → Expected: PASS, sem erros. Se testes do `summary` compararem o objeto inteiro com `toEqual`, acrescente `notes: ''` às expectativas.

- [ ] **Step 5: Commit**

```bash
git add src/features/workout/components/NoteField.tsx src/features/workout/components/__tests__/NoteField.test.tsx src/features/workout/components/ExerciseCard.tsx src/features/workout/components/ActiveWorkoutView.tsx src/features/workout/components/WorkoutSummaryView.tsx src/features/workout/summary.ts src/features/workout/components/__tests__/ActiveWorkoutView.test.tsx src/features/workout/components/__tests__/WorkoutSummaryView.test.tsx
git commit -m "feat(treino): notas por exercício e do treino no Treino Ativo e no resumo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Inclua no `git add` os testes de `summary` que tenham sido ajustados.

---

### Task 5: Editar exercício personalizado

**Goal:** Abrir o formulário de exercício em modo edição a partir do detalhe, para exercícios do usuário, travando a troca de tipo quando já há séries registradas.

**Files:**
- Modify: `src/features/exercises/exercise-form.ts`, `src/features/exercises/NewExerciseView.tsx`, `src/features/exercises/ExerciseDetailView.tsx`
- Create: `app/(app)/exercise/edit/[id].tsx`
- Test: `src/features/exercises/__tests__/exercise-form.test.ts` (acrescentar), `src/features/exercises/__tests__/EditExercise.test.tsx`

**Acceptance Criteria:**
- [ ] `formFromExercise(e)` monta o formulário. `validateExerciseForm(form, existing, { ignoreId })` não acusa duplicidade com o próprio exercício.
- [ ] Com `initial`, o `NewExerciseView` mostra "Editar exercício" e o botão "Salvar", e grava com `exercises.update`, chamando `onCreated(id)` no fim.
- [ ] Se o exercício tiver séries concluídas (`stats.completedSets` não vazio), os chips de tipo ficam desabilitados, com o aviso "O tipo não pode mudar porque já há séries registradas".
- [ ] O detalhe mostra "Editar exercício" só para exercícios do usuário, e o botão chama `onEdit`.

**Verify:** `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

Acrescente a `src/features/exercises/__tests__/exercise-form.test.ts`:

```ts
import { formFromExercise } from '@/features/exercises/exercise-form';

describe('edição', () => {
  it('monta o formulário e ignora o próprio nome', () => {
    const form = formFromExercise({ id: 'e1', userId: 'u', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra', archivedAt: null });
    expect(form).toEqual({ name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra' });
    expect(validateExerciseForm(form, [{ id: 'e1', name: 'Remada' }], { ignoreId: 'e1' })).toEqual({});
    expect(validateExerciseForm(form, [{ id: 'e2', name: 'remada' }], { ignoreId: 'e1' })).toEqual({ name: 'Já existe um exercício com esse nome' });
  });
});
```

`src/features/exercises/__tests__/EditExercise.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { renderWithData, testRepos } from '@/testing/render';

const make = (repos: ReturnType<typeof testRepos>) =>
  repos.exercises.create({ name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });

describe('editar exercício', () => {
  it('salva as mudanças', async () => {
    const repos = testRepos();
    const e = await make(repos);
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView initial={e} onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    expect(await screen.findByText('Editar exercício')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Nome do exercício'), 'Remada curvada');
    await fireEvent.press(screen.getByLabelText('Equipamento: Halteres'));
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(e.id));
    expect(await repos.exercises.get(e.id)).toMatchObject({ name: 'Remada curvada', equipment: 'halteres' });
  });

  it('trava o tipo quando já há séries', async () => {
    const repos = testRepos();
    const e = await make(repos);
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', e.id, [{ weightKg: 60, reps: 8, done: true }]);
    await renderWithData(<NewExerciseView initial={e} onCreated={jest.fn()} onCancel={jest.fn()} />, { repos });
    expect(await screen.findByText('O tipo não pode mudar porque já há séries registradas')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Tipo: Duração'));
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(async () => expect((await repos.exercises.get(e.id))?.trackingType).toBe('weight_reps'));
  });

  it('detalhe oferece editar só para exercício próprio', async () => {
    const repos = testRepos();
    const e = await make(repos);
    const onEdit = jest.fn();
    await renderWithData(<ExerciseDetailView exerciseId={e.id} onClose={jest.fn()} onEdit={onEdit} />, { repos });
    await fireEvent.press(await screen.findByText('Editar exercício'));
    expect(onEdit).toHaveBeenCalledWith(e.id);
  });
});
```

Run: `npx jest src/features/exercises` → Expected: FAIL

- [ ] **Step 2: Formulário**

Em `src/features/exercises/exercise-form.ts`:

1. Importe `Exercise` junto a `TrackingType`.
2. Troque a assinatura de `validateExerciseForm` para:
   ```ts
   export function validateExerciseForm(form: ExerciseForm, existing: { id?: string; name: string }[], opts: { ignoreId?: string } = {}): ExerciseFormErrors {
   ```
3. Na checagem de duplicidade, filtre o próprio exercício: `existing.some((e) => (opts.ignoreId === undefined || e.id !== opts.ignoreId) && normalizeSearch(e.name) === normalizeSearch(name))`.
4. Acrescente:
   ```ts
   export const formFromExercise = (e: Exercise): ExerciseForm => ({
     name: e.name,
     trackingType: e.trackingType,
     primaryMuscle: e.primaryMuscle,
     secondaryMuscles: [...e.secondaryMuscles],
     equipment: e.equipment,
   });
   ```

- [ ] **Step 3: Modo edição**

Em `src/features/exercises/NewExerciseView.tsx`:
1. Acrescente a `NewExerciseViewProps`: `initial?: Exercise;`. Importe `Exercise` de `@/domain/types` e `useLiveQuery` de `@/data/useLiveQuery`. Importe também `formFromExercise`.
2. Estado inicial: `useState(() => (initial ? formFromExercise(initial) : emptyExerciseForm()))`.
3. Trava do tipo: `const locked = useLiveQuery(async (r) => (initial ? (await r.stats.completedSets(initial.id)).length > 0 : false), [initial?.id]).data === true;`.
4. Em `create()`, troque a validação por `validateExerciseForm(form, await repos.exercises.list(), { ignoreId: initial?.id })`. Troque a gravação por:
   ```ts
      const fields = {
        name: form.name.trim(),
        trackingType: form.trackingType as TrackingType,
        primaryMuscle: form.primaryMuscle as string,
        secondaryMuscles: form.secondaryMuscles.filter((m) => m !== form.primaryMuscle),
        equipment: form.equipment as string,
      };
      if (initial) {
        await repos.exercises.update(initial.id, locked ? { ...fields, trackingType: undefined } : fields);
        onCreated(initial.id);
      } else {
        onCreated((await repos.exercises.create(fields)).id);
      }
   ```
   A mensagem de falha passa a ser `initial ? 'Não foi possível salvar o exercício.' : 'Não foi possível criar o exercício.'`.
5. O título do cabeçalho passa a ser `{initial ? 'Editar exercício' : 'Novo exercício'}`, e o rótulo do botão, `initial ? 'Salvar' : 'Criar'`.
6. Na seção "Tipo", o `onPress` de cada chip vira `() => !locked && setForm((f) => ({ ...f, trackingType: t }))`. Depois dos chips, dentro da mesma seção, acrescente `{locked ? <AppText tone="faint">O tipo não pode mudar porque já há séries registradas</AppText> : null}`. O `Section` aceita `children`, então coloque o aviso como último filho.

Em `src/features/exercises/ExerciseDetailView.tsx`:
1. Acrescente a `ExerciseDetailViewProps`: `onEdit?: (exerciseId: string) => void;` e desestruture a prop.
2. Logo antes do botão "Arquivar exercício", dentro da mesma condição de exercício próprio não arquivado, acrescente:
   ```tsx
        {onEdit ? <Button label="Editar exercício" variant="secondary" icon="create-outline" onPress={() => onEdit(exercise.id)} /> : null}
   ```
   A condição existente é `exercise.userId !== null && exercise.archivedAt === null`. Agrupe os dois botões num fragmento `<>...</>` dentro dela.

- [ ] **Step 4: Rotas**

`app/(app)/exercise/edit/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function EditExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const exercise = useLiveQuery((r) => r.exercises.get(id), [id]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {exercise.data === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : exercise.data === null || exercise.data.userId === null ? (
        <EmptyState icon="alert-circle-outline" title="Exercício não editável" actionLabel="Voltar" onAction={close} />
      ) : (
        <NewExerciseView key={exercise.data.id} initial={exercise.data} onCancel={close} onCreated={close} />
      )}
    </SafeAreaView>
  );
}
```

Em `app/(app)/exercise/[id].tsx`, passe `onEdit={(exerciseId) => router.push({ pathname: '/exercise/edit/[id]', params: { id: exerciseId } })}` ao `ExerciseDetailView`.

Run: `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/features/exercises/exercise-form.ts src/features/exercises/NewExerciseView.tsx src/features/exercises/ExerciseDetailView.tsx src/features/exercises/__tests__/exercise-form.test.ts src/features/exercises/__tests__/EditExercise.test.tsx "app/(app)/exercise/edit/[id].tsx" "app/(app)/exercise/[id].tsx"
git commit -m "feat(exercicios): editar exercício personalizado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Verificação na web (manual)

**Goal:** Conferir os ajustes no Chrome ou no Opera com dados reais.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] O "O que significam A, D e F?" abre a legenda no Treino Ativo e no editor de rotina.
- [ ] Uma instrução escrita na rotina aparece no Treino Ativo como texto somente leitura.
- [ ] Uma nota no exercício aparece como "Última vez: …" no treino seguinte daquele exercício.
- [ ] A nota do treino grava no Treino Ativo e no resumo e aparece no Histórico.
- [ ] Editar um exercício personalizado funciona, e o tipo fica travado se ele já tiver séries.

**Verify:** Manual. Registrar o resultado nas notas, na seção "Resultado da verificação do Plano 5".

**Steps:**

- [ ] **Step 1:** `npx expo start --web --clear` e abrir `http://localhost:8081` no Chrome ou no Opera.
- [ ] **Step 2:** Percorrer os critérios acima.
- [ ] **Step 3:** Registrar o resultado e commitar:

```bash
git add docs/superpowers/plans/notas-para-plano-2.md
git commit -m "docs: Plano 5 verificado na web

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Cobertura

| Spec §13 (Plano 5) | Onde |
|---|---|
| Legenda dos tipos de série | Task 0 |
| Nota por exercício + nota anterior | Tasks 1, 3, 4 |
| Nota geral no Treino Ativo e no resumo | Tasks 3, 4 |
| Instrução da rotina somente leitura, sem cópia | Tasks 3, 4 |
| Editar exercício personalizado, tipo travado com séries | Tasks 2, 5 |
