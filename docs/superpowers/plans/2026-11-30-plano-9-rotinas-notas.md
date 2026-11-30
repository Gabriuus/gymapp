# App de Treinos — Plano 9: faixa de repetições, nota da rotina e nota fixa do exercício

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Séries de rotina com faixa de repetições ("8-12"), anotação geral da rotina e uma nota pessoal fixa por exercício (spec §16.1).

**Architecture:**
- **Faixa de repetições:** coluna nova `routine_sets.target_reps_max`. O `targetReps` existente vira o mínimo.
  - O editor ganha uma célula de texto própria para reps, que entende "10" e "8-12".
  - No treino, a dica (placeholder) do campo de reps mostra a faixa quando não há valor anterior.
- **Nota da rotina:** usa o `Routine.notes`, que já existe do banco ao repositório. Faltam a ação no rascunho, o campo no editor e o bloco no topo do treino.
- **Nota fixa do exercício:**
  - tabela nova `exercise_notes`, sincronizada pelo stream `user_data`, com repositório `ExerciseNoteRepo` (memória e SQL) e suíte de contrato;
  - o id é determinístico por (usuário, exercício), para que dois aparelhos escrevam a mesma linha (o upload faz upsert por id);
  - aparece no detalhe do exercício (editável) e no cartão do exercício durante o treino.

**Tech Stack:** Expo SDK 58, TypeScript, PowerSync (SQLite), Supabase Postgres + RLS + pgTAP, Jest + RNTL v14.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` §16.1.

---

## Contexto para quem executa

- **Onde:** branch `feat/plano-9` (a partir da `main`), em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, com Git Bash.
- **Verificação:**
  - `npx tsc --noEmit` e `npx jest` (564 testes passando no início).
  - Banco: `npx supabase start` com o Docker Desktop aberto, depois `npx supabase db reset && npx supabase test db`. Se a imagem do PostgREST não existir, apagar `supabase/.temp/rest-version`.
- **RNTL v14:** `render` e `fireEvent` são assíncronos (`await render(...)`, `await fireEvent.press(...)`). O RNTL junta espaços repetidos no texto.
- **Heredoc no Git Bash:** scripts com aspas e crases quebram o heredoc. Prefira escrever arquivos com a ferramenta Write.
- **Mapa do código** (levantado para este plano):
  - **Tipos** (`src/domain/types.ts`): `RoutineSet` L57-65 (`targetReps`), `Routine` L77-82 (já com `notes`).
  - **Repositórios:**
    - interface em `src/data/repositories/types.ts`: `RoutineRepo` L85-98, `Repos` L215-230;
    - SQL de rotinas em `src/data/sql/routines.ts`: `RS_COLS` L8, colunas da série L100-103;
    - linhas em `src/data/sql/rows.ts`: `RoutineSetRow` L15-18, `toRoutineSet` L61-69;
    - memória em `src/data/memory/index.ts` e `store.ts`.
  - **Contratos:** `src/data/repositories/contract/`. O de rotina fica em `catalog-contract.ts`, e `notes-contract.ts` serve de modelo para suíte nova. Executores: `src/data/memory/__tests__/notes.test.ts` e `src/data/sql/__tests__/notes.test.ts`.
  - **Teste de SQL exato:** `src/data/sql/__tests__/routines.test.ts` L48 e L131 confere o SQL das escritas de `routine_sets`.
  - **Schema local:**
    - `src/data/sql/schema-def.ts`: `TABLES` L9-35, `INDEXES` L51-59.
    - `src/data/powersync/__tests__/schema-parity.test.ts` exige que cada coluna local exista numa migration, no formato `create table public.X (` … `\n);` ou `alter table public.X add column`.
  - **Sync:** `powersync/sync-config.yaml`, stream `user_data` L12-19.
  - **Editor:**
    - `src/features/routines/routine-draft.ts`: ações L8-19, `addSet` copia alvos L97-101;
    - `RoutineExerciseCard.tsx`: `TARGET_OF` L15-20, células L87-98;
    - `RoutineEditor.tsx`: campo Nome L81-87.
  - **Treino:**
    - `src/domain/prefill.ts`: `targetValues`, `placeholderFor`;
    - `src/features/workout/active-logic.ts`: `snapshotTargets`, `SetRowVM`, `buildExerciseVMs`;
    - `src/features/workout/start-workout.ts`: `startRoutineWorkout`, `loadTargets`, `loadInstructions`;
    - `src/features/workout/useActiveWorkout.ts`: tipo `ActiveData` L18-27, live query L88-109;
    - `components/SetRow.tsx`: campo de reps L105-115;
    - `components/ExerciseCard.tsx`: instrução L62-67;
    - `components/ActiveWorkoutView.tsx`.
  - **Treinador:** `coach_save_routine` em `supabase/migrations/20261130000100_coached_routines.sql` L69-105 (as séries em L101-104). Também `src/services/student-data.ts`, mapeamento das séries L80-88.
  - **Detalhe do exercício:** `src/features/exercises/ExerciseDetailView.tsx`, com `readOnly` em L66-70 e título em L102-105.

---

### Task 0: Faixa de repetições nos dados

**Goal:** `RoutineSet.targetRepsMax` do banco ao app: migration (coluna e `coach_save_routine`), schema local, repositório SQL, dados do aluno e cópia treino↔rotina.

**Files:**
- Create: `supabase/migrations/20261202000000_rep_range.sql`
- Modify:
  - `src/domain/types.ts`, `src/domain/routine-copy.ts`;
  - `src/data/sql/schema-def.ts`, `src/data/sql/rows.ts`, `src/data/sql/routines.ts`;
  - `src/services/student-data.ts`, `src/features/routines/routine-draft.ts` (`emptySet` e `addSet`);
  - `src/data/repositories/contract/catalog-contract.ts`, `src/data/sql/__tests__/routines.test.ts`, `src/services/__tests__/student-data.test.ts`;
  - `supabase/tests/coached_routines.test.sql`.

**Acceptance Criteria:**
- [ ] `RoutineSet` tem `targetRepsMax: number | null`. Todo lugar que cria um `RoutineSet` preenche o campo (`null` quando não há faixa).
- [ ] A migration:
  - adiciona `target_reps_max integer`, com check `target_reps_max is null or (target_reps is not null and target_reps_max > target_reps)`;
  - recria `coach_save_routine` gravando `(s ->> 'targetRepsMax')::int`.
- [ ] O contrato de `RoutineRepo` (memória e SQL) faz ida e volta de uma série com `targetReps: 8, targetRepsMax: 12`.
- [ ] `buildStudentData` lê `target_reps_max`.
- [ ] O pgTAP do treinador grava e lê a faixa.
- [ ] O teste de paridade passa.

**Verify:** `npx jest src/data src/services src/features/routines && npx tsc --noEmit` → PASS; `npx supabase db reset && npx supabase test db` → PASS.

**Steps:**

- [ ] **Step 1: Contrato (falha).** Em `catalog-contract.ts`, no fixture `routine()` (L5-13), trocar a série por `{ ..., targetReps: 8, targetRepsMax: 12, ... }`. O teste de ida e volta (`get` devolve exatamente o `detail` salvo) passa a cobrir a faixa. Acrescentar `targetRepsMax: null` em toda série criada nos demais testes do arquivo. Rodar `npx jest src/data`. Esperado: o `tsc` do Jest acusa o campo desconhecido, ou o SQL devolve o objeto sem o campo, e o teste falha.

- [ ] **Step 2: Tipo e cópias.**
  - `src/domain/types.ts`, em `RoutineSet`, depois de `targetReps`:
    ```ts
      /** Máximo da faixa ("8-12" → targetReps 8, targetRepsMax 12). Null quando o alvo é um número só. */
      targetRepsMax: number | null;
    ```
  - `src/domain/routine-copy.ts` (`routineFromWorkout`, L32): `targetReps: s.reps, targetRepsMax: null,`.
  - `src/features/routines/routine-draft.ts`: em `emptySet`, `targetRepsMax: null`; em `addSet` (L97-101), copiar `targetRepsMax: last.targetRepsMax` junto com os outros alvos.
  - Rodar `npx tsc --noEmit` e corrigir cada lugar que cria `RoutineSet` sem o campo (fixtures de teste incluídas) com `targetRepsMax: null`.

- [ ] **Step 3: Migration** — `supabase/migrations/20261202000000_rep_range.sql`:
  1. Primeira linha, no formato que o teste de paridade lê:
     ```sql
     -- Faixa de repetições nas séries da rotina (spec §16.1): target_reps é o mínimo.
     alter table public.routine_sets add column target_reps_max integer
       check (target_reps_max is null or (target_reps is not null and target_reps_max > target_reps));
     ```
  2. Copiar de `20261130000100_coached_routines.sql` a definição inteira de `create or replace function public.coach_save_routine` (L69-105). Na inserção de `routine_sets` (L101-104), acrescentar a coluna `target_reps_max` depois de `target_reps` e o valor `(s ->> 'targetRepsMax')::int` depois de `(s ->> 'targetReps')::int`.
  3. Copiar também os `grant`/`revoke` dessa função (L138-145), para a assinatura ficar igual.

- [ ] **Step 4: Schema local e SQL.**
  - `schema-def.ts` (`routine_sets`): `target_reps_max: 'integer'` depois de `target_reps`.
  - `rows.ts`: `target_reps_max: number | null` em `RoutineSetRow`, e `targetRepsMax: r.target_reps_max` em `toRoutineSet`.
  - `routines.ts`: acrescentar `target_reps_max` em `RS_COLS` (L8) depois de `target_reps`, e `target_reps_max: s.targetRepsMax,` nas colunas da série (L100-103).
  - `src/data/sql/__tests__/routines.test.ts`: atualizar o `INSERT INTO routine_sets (...)` esperado em L131 (coluna nova e um `?` a mais) e o que mais quebrar pelo mesmo motivo.

- [ ] **Step 5: Dados do aluno.** Em `src/services/student-data.ts` (séries, L80-88): `targetRepsMax: num(s.target_reps_max),`. Em `student-data.test.ts`, incluir `target_reps_max: 12` numa série da linha de entrada e `targetRepsMax: 12` no esperado.

- [ ] **Step 6: pgTAP.** Em `supabase/tests/coached_routines.test.sql`, no JSON de série da L27, acrescentar `'targetRepsMax', 12`. Acrescentar um teste que lê `target_reps_max` da série gravada:
  ```sql
  select is((select target_reps_max from public.routine_sets where routine_exercise_id = <id da série do teste>), 12, 'coach_save_routine grava a faixa');
  ```
  Usar o id já usado no arquivo e ajustar o `plan(N)`.

- [ ] **Step 7: Verificar e commitar.** Rodar `npx jest src/data src/services src/features/routines && npx tsc --noEmit`, depois `npx supabase db reset && npx supabase test db`. Esperado: PASS. Depois:
  ```bash
  git add supabase src && git commit -m "feat(rotinas): faixa de repetições nos dados (target_reps_max)"
  ```

---

### Task 1: Faixa de repetições no editor

**Goal:** A célula de reps do editor aceita "10", "8-12" ou vazio. Faixa invertida ou igual vira só o mínimo.

**Files:**
- Create: `src/features/routines/reps-range.ts`, `src/features/routines/RepsRangeCell.tsx`
- Modify: `src/features/routines/routine-draft.ts`, `src/features/routines/RoutineExerciseCard.tsx`
- Test: `src/features/routines/__tests__/reps-range.test.ts`, `src/features/routines/__tests__/routine-draft.test.ts` (já existe; acrescentar caso)

**Acceptance Criteria:**
- [ ] `parseRepsRange`:
  - `''` → `{ min: null, max: null }`;
  - `'10'` → `{ min: 10, max: null }`;
  - `'8-12'`, `'8 - 12'` e `'8–12'` → `{ min: 8, max: 12 }`;
  - `'12-8'` e `'8-8'` → `{ min: 8, max: null }`;
  - `'abc'` → `null` (inválido).
- [ ] `formatRepsRange(8, 12)` → `'8-12'`; `(10, null)` → `'10'`; `(null, null)` → `''`.
- [ ] A ação `setRepsRange { routineExerciseId, setId, min, max }` grava `targetReps` e `targetRepsMax`.
- [ ] No editor, a coluna de reps usa `RepsRangeCell`:
  - digitar "8-12" e sair do campo grava a faixa;
  - texto inválido volta ao valor anterior;
  - o rótulo de acessibilidade continua sendo o da célula de reps de hoje.

**Verify:** `npx jest src/features/routines && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Testes (falham)** — `src/features/routines/__tests__/reps-range.test.ts`:
  ```ts
  import { formatRepsRange, parseRepsRange } from '@/features/routines/reps-range';

  describe('faixa de repetições', () => {
    it('interpreta número, faixa e vazio', () => {
      expect(parseRepsRange('')).toEqual({ min: null, max: null });
      expect(parseRepsRange(' 10 ')).toEqual({ min: 10, max: null });
      expect(parseRepsRange('8-12')).toEqual({ min: 8, max: 12 });
      expect(parseRepsRange('8 - 12')).toEqual({ min: 8, max: 12 });
      expect(parseRepsRange('8–12')).toEqual({ min: 8, max: 12 });
    });
    it('faixa invertida ou igual vira só o mínimo; texto inválido é null', () => {
      expect(parseRepsRange('12-8')).toEqual({ min: 8, max: null });
      expect(parseRepsRange('8-8')).toEqual({ min: 8, max: null });
      expect(parseRepsRange('abc')).toBeNull();
      expect(parseRepsRange('8-')).toBeNull();
    });
    it('formata', () => {
      expect(formatRepsRange(8, 12)).toBe('8-12');
      expect(formatRepsRange(10, null)).toBe('10');
      expect(formatRepsRange(null, null)).toBe('');
    });
  });
  ```
  Em `routine-draft.test.ts`, um caso novo: depois de `addExercises` e `addSet`, despachar `setRepsRange` com `min: 8, max: 12`. A série deve ficar com `targetReps: 8, targetRepsMax: 12`. Um `addSet` seguinte copia a faixa.

- [ ] **Step 2: Regras** — `src/features/routines/reps-range.ts`:
  ```ts
  export interface RepsRange { min: number | null; max: number | null }

  /** "10", "8-12" (também "8 - 12" e "8–12") ou vazio. Faixa invertida ou igual vira só o mínimo. */
  export function parseRepsRange(text: string): RepsRange | null {
    const t = text.trim();
    if (!t) return { min: null, max: null };
    const single = /^\d{1,3}$/.exec(t);
    if (single) return { min: Number(t), max: null };
    const range = /^(\d{1,3})\s*[-–]\s*(\d{1,3})$/.exec(t);
    if (!range) return null;
    const a = Number(range[1]);
    const b = Number(range[2]);
    const min = Math.min(a, b);
    const max = Math.max(a, b);
    return { min, max: max > min ? max : null };
  }

  export function formatRepsRange(min: number | null, max: number | null): string {
    if (min === null) return '';
    return max !== null ? `${min}-${max}` : String(min);
  }
  ```

- [ ] **Step 3: Ação no rascunho.** Em `routine-draft.ts`, acrescentar ao `DraftAction`:
  ```ts
    | { type: 'setRepsRange'; routineExerciseId: string; setId: string; min: number | null; max: number | null }
  ```
  E no reducer, seguindo o padrão de `setTarget`, que localiza o exercício e a série:
  ```ts
      case 'setRepsRange':
        return updateSet(state, action.routineExerciseId, action.setId, (s) => ({ ...s, targetReps: action.min, targetRepsMax: action.max }));
  ```
  Se não houver um helper `updateSet`, escrever o mesmo `map` usado em `setTarget`, trocando só a atribuição.

- [ ] **Step 4: Célula** — `src/features/routines/RepsRangeCell.tsx`:
  ```tsx
  import { useEffect, useState } from 'react';
  import { StyleSheet, TextInput } from 'react-native';
  import { colors, radii, spacing } from '@/ui/theme';
  import { formatRepsRange, parseRepsRange } from './reps-range';

  interface Props {
    min: number | null;
    max: number | null;
    accessibilityLabel: string;
    onCommit: (min: number | null, max: number | null) => void;
  }

  /** Reps da rotina: um número ou uma faixa ("8-12"). Grava ao sair do campo; texto inválido volta ao anterior. */
  export function RepsRangeCell({ min, max, accessibilityLabel, onCommit }: Props) {
    const saved = formatRepsRange(min, max);
    const [draft, setDraft] = useState(saved);
    useEffect(() => setDraft(saved), [saved]);

    const commit = () => {
      const parsed = parseRepsRange(draft);
      if (!parsed) return setDraft(saved);
      if (parsed.min !== min || parsed.max !== max) onCommit(parsed.min, parsed.max);
      setDraft(formatRepsRange(parsed.min, parsed.max));
    };

    return (
      <TextInput
        style={styles.input}
        value={draft}
        onChangeText={setDraft}
        onBlur={commit}
        onSubmitEditing={commit}
        placeholder="—"
        placeholderTextColor={colors.textFaint}
        keyboardType="numbers-and-punctuation"
        accessibilityLabel={accessibilityLabel}
        selectTextOnFocus
      />
    );
  }

  const styles = StyleSheet.create({
    input: { backgroundColor: colors.surfaceAlt, color: colors.text, borderRadius: radii.control, paddingVertical: spacing.sm, paddingHorizontal: spacing.sm, textAlign: 'center', fontSize: 15 },
  });
  ```
  Antes de escrever, abrir `src/features/workout/components/FieldCell.tsx` e copiar o estilo visual dele (cores, altura, fonte), para a célula nova ficar igual às vizinhas.

- [ ] **Step 5: Usar no cartão.** Em `RoutineExerciseCard.tsx`, no `map` das células (L87-98):
  - quando `f === 'reps'`, renderizar `RepsRangeCell` no lugar do `FieldCell`;
  - passar `min={s.targetReps}`, `max={s.targetRepsMax}` e o mesmo `accessibilityLabel` que o `FieldCell` de reps recebe hoje;
  - passar `onCommit={(min, max) => dispatch({ type: 'setRepsRange', routineExerciseId: re.id, setId: s.id, min, max })}`.

- [ ] **Step 6: Teste de tela.** Em `src/features/routines/__tests__/` (no teste existente do editor ou do cartão):
  - digitar "8-12" na célula de reps da primeira série, disparar `blur` e salvar;
  - conferir no repositório que a série ficou com `targetReps: 8, targetRepsMax: 12`.

- [ ] **Step 7: Verificar e commitar.** Rodar `npx jest src/features/routines && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src/features/routines && git commit -m "feat(rotinas): faixa de repetições no editor"
  ```

---

### Task 2: Faixa de repetições no treino

**Goal:** Com alvo em faixa e sem valor anterior, o campo de reps mostra "8–12" como dica. O ✓ com o campo vazio registra o mínimo.

**Files:**
- Modify:
  - `src/domain/prefill.ts`;
  - `src/features/workout/active-logic.ts`, `src/features/workout/components/SetRow.tsx`;
  - `src/features/workout/start-workout.ts` (só se o tipo do snapshot mudar a assinatura).
- Test: `src/features/workout/__tests__/active-logic.test.ts` (já existe)

**Acceptance Criteria:**
- [ ] `targetValues` devolve também `repsMax` (tipo `TargetValues = SetValues & { repsMax: number | null }`). `TargetsSnapshot` passa a usar `TargetValues`.
- [ ] `SetRowVM.repsHint` é `'8–12'` quando a dica vem do alvo (sem valor anterior) e o alvo tem faixa. Nos outros casos é `null`.
- [ ] `SetRow` usa `repsHint` como placeholder do campo de reps quando existe. Os demais campos não mudam.
- [ ] `resolveForCompletion` segue igual: o ✓ com reps vazio usa o mínimo (`placeholder.reps`).

**Verify:** `npx jest src/features/workout src/domain && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste (falha)** — em `active-logic.test.ts`, um caso que monta uma rotina com uma série `targetReps: 8, targetRepsMax: 12` e um treino com esse exercício. Chama `snapshotTargets` e depois `buildExerciseVMs` com `previousSets` vazio, e espera `rows[0].repsHint === '8–12'` e `rows[0].placeholder?.reps === 8`. Com uma série anterior concluída (`reps: 10`), espera `repsHint === null`. Seguir os fixtures já usados no arquivo.

- [ ] **Step 2: Prefill.** Em `src/domain/prefill.ts`:
  ```ts
  /** Alvo da rotina; `repsMax` só existe quando o alvo é uma faixa. */
  export type TargetValues = SetValues & { repsMax: number | null };

  export function targetValues(s: RoutineSet): TargetValues {
    return {
      weightKg: s.targetWeightKg,
      reps: s.targetReps,
      durationS: s.targetDurationS,
      distanceM: s.targetDistanceM,
      repsMax: s.targetRepsMax,
    };
  }
  ```

- [ ] **Step 3: Lógica do treino.** Em `active-logic.ts`:
  - `export type TargetsSnapshot = Record<string, (TargetValues | null)[]>;` (importar `TargetValues` de `@/domain/prefill`);
  - em `SetRowVM`, acrescentar:
    ```ts
      /** "8–12" quando a dica vem de um alvo em faixa (sem valor anterior); senão null. */
      repsHint: string | null;
    ```
  - em `buildExerciseVMs`, no `map` das séries:
    ```ts
        rows: sets.map((set, index) => {
          const target = targets[we.id]?.[index] ?? null;
          const prev = previous[index] ?? null;
          return {
            set,
            index,
            badge: badges[index],
            previous: prev,
            placeholder: placeholderFor(index, previous, target),
            repsHint: !prev && target?.reps != null && target.repsMax != null ? `${target.reps}–${target.repsMax}` : null,
            completed: isCompleted(set),
          };
        }),
    ```
  - corrigir o que o `tsc` apontar (ex.: o snapshot guardado em `start-workout.ts` já usa `targetValues`, então o tipo novo se propaga).

- [ ] **Step 4: Linha da série.** Em `SetRow.tsx`, no `FieldCell` (L105-115), trocar o `placeholder` por:
  ```tsx
  placeholder={field === 'reps' && row.repsHint ? row.repsHint : formatFieldValue(field, placeholderValue(row.placeholder, field), unit)}
  ```

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest src/features/workout src/domain && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src && git commit -m "feat(treino): faixa de repetições como dica no campo de reps"
  ```

---

### Task 3: Nota geral da rotina

**Goal:** Campo "Anotações" no editor (rotina própria e do aluno) e bloco no topo do treino iniciado pela rotina.

**Files:**
- Modify:
  - `src/features/routines/routine-draft.ts`, `src/features/routines/RoutineEditor.tsx`;
  - `src/features/workout/start-workout.ts`, `src/features/workout/useActiveWorkout.ts`;
  - `src/features/workout/components/ActiveWorkoutView.tsx`.
- Test: `src/features/routines/__tests__/routine-draft.test.ts`, teste do editor e teste da tela de treino ativo existentes

**Acceptance Criteria:**
- [ ] A ação `setRoutineNotes { notes }` grava `draft.notes`.
- [ ] O editor mostra um `TextField` multilinha "Anotações", com placeholder "Ex.: foco em técnica, descanso maior no supino", logo abaixo do Nome. O valor é salvo com a rotina.
- [ ] `loadRoutineNotes(repos, workout)` devolve a nota da rotina de origem sem espaços nas pontas, ou `''`.
- [ ] O treino ativo mostra um card "Anotações da rotina" com o texto, quando ele não é vazio, acima dos exercícios.

**Verify:** `npx jest src/features/routines src/features/workout && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Testes (falham).**
  - `routine-draft.test.ts`: `reducer(emptyRoutine(...), { type: 'setRoutineNotes', notes: 'Foco em técnica' }).notes === 'Foco em técnica'`. Usar a mesma criação de rascunho dos outros casos.
  - No teste do editor:
    - digitar em "Anotações" e salvar;
    - `repos.routines.get(id)` deve trazer `notes`.
  - No teste do treino ativo:
    - salvar uma rotina com `notes: 'Foco em técnica'` e iniciar o treino por ela, como os testes existentes fazem;
    - esperar `await screen.findByText('Foco em técnica')`.

- [ ] **Step 2: Rascunho e editor.**
  - `DraftAction`: `| { type: 'setRoutineNotes'; notes: string }`.
  - Reducer: `case 'setRoutineNotes': return { ...state, notes: action.notes };`.
  - `RoutineEditor.tsx`, depois do `TextField` do Nome (L81-87):
    ```tsx
            <TextField
              label="Anotações"
              placeholder="Ex.: foco em técnica, descanso maior no supino"
              value={draft.notes}
              onChangeText={(notes) => dispatch({ type: 'setRoutineNotes', notes })}
              multiline
            />
    ```
  - Usar os nomes reais de `draft` e `dispatch` do arquivo.

- [ ] **Step 3: Treino.**
  - Em `start-workout.ts`, ao lado de `loadInstructions`:
    ```ts
    /** Anotação geral da rotina de origem (spec §16.1). */
    export async function loadRoutineNotes(repos: Repos, workout: WorkoutDetail): Promise<string> {
      if (!workout.routineId) return '';
      const routine = await repos.routines.get(workout.routineId);
      return routine?.notes.trim() ?? '';
    }
    ```
  - Em `useActiveWorkout.ts`, acrescentar `routineNotes: string` ao `ActiveData` (L18-27) e carregá-lo na live query (L88-109), junto com `loadInstructions`.
  - Em `ActiveWorkoutView.tsx`, acima da lista de `ExerciseCard` (perto da L121), quando `data.routineNotes` não for vazio:
    ```tsx
          <Card>
            <AppText variant="caption" tone="muted">Anotações da rotina</AppText>
            <AppText>{data.routineNotes}</AppText>
          </Card>
    ```
  - Usar o nome real do objeto de dados no componente.

- [ ] **Step 4: Verificar e commitar.** Rodar `npx jest src/features/routines src/features/workout && npx tsc --noEmit`. Esperado: PASS. Depois:
  ```bash
  git add src && git commit -m "feat(rotinas): anotações gerais da rotina no editor e no treino"
  ```

---

### Task 4: Nota fixa do exercício — dados

**Goal:** Tabela `exercise_notes` (servidor, PowerSync e local) e `ExerciseNoteRepo` (memória e SQL) com suíte de contrato.

**Files:**
- Create:
  - `supabase/migrations/20261202000100_exercise_notes.sql`, `supabase/tests/exercise_notes.test.sql`;
  - `src/domain/deterministic-id.ts`;
  - `src/data/memory/exercise-notes.ts`, `src/data/sql/exercise-notes.ts`;
  - `src/data/repositories/contract/exercise-notes-contract.ts`;
  - `src/data/memory/__tests__/exercise-notes.test.ts`, `src/data/sql/__tests__/exercise-notes.test.ts`;
  - `src/domain/__tests__/deterministic-id.test.ts`.
- Modify:
  - `src/data/repositories/types.ts`, `src/data/memory/index.ts`, `src/data/memory/store.ts`, `src/data/sql/index.ts`;
  - `src/data/sql/schema-def.ts`, `powersync/sync-config.yaml`.

**Acceptance Criteria:**
- [ ] Servidor:
  - `exercise_notes` com `id uuid pk`, `user_id`, `exercise_id` (FK para exercises, `on delete cascade`), `note text` (1 a 1000 caracteres), `created_at` e `updated_at` (com trigger) e `unique (user_id, exercise_id)`;
  - RLS de dono, que só aceita exercício global ou próprio;
  - grants no padrão e entrada na publicação `powersync`.
- [ ] O pgTAP confere:
  - o dono grava e lê;
  - outra pessoa não lê;
  - nota em exercício personalizado de outra pessoa é recusada;
  - nota vazia é recusada.
- [ ] `deterministicUuid(chave)` devolve sempre o mesmo UUID válido (formato 8-4-4-4-12 hex) para a mesma chave, e UUIDs diferentes para chaves diferentes.
- [ ] `ExerciseNoteRepo`:
  - `get(exerciseId)` devolve `''` quando não há nota;
  - `set(exerciseId, note)` grava o texto sem espaços nas pontas, e texto vazio apaga;
  - `all()` devolve `Record<exerciseId, nota>`.
  - O id da linha é `deterministicUuid('exercise-note:' + userId + ':' + exerciseId)`.
- [ ] A suíte de contrato passa na memória e no SQL.
- [ ] O `sync-config.yaml` inclui a tabela no stream `user_data`.
- [ ] Os testes de paridade e de schema passam.

**Verify:** `npx jest src/data src/domain && npx tsc --noEmit` → PASS; `npx supabase db reset && npx supabase test db` → PASS.

**Steps:**

- [ ] **Step 1: id determinístico (TDD)** — `src/domain/__tests__/deterministic-id.test.ts`:
  ```ts
  import { deterministicUuid } from '@/domain/deterministic-id';

  describe('deterministicUuid', () => {
    it('é estável, tem formato de UUID e muda com a chave', () => {
      const a = deterministicUuid('exercise-note:u1:e1');
      expect(a).toBe(deterministicUuid('exercise-note:u1:e1'));
      expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(deterministicUuid('exercise-note:u1:e2')).not.toBe(a);
    });
  });
  ```
  `src/domain/deterministic-id.ts`:
  ```ts
  /**
   * UUID estável derivado de uma chave (hash cyrb128, não criptográfico). Serve para linhas que
   * precisam do mesmo id em qualquer aparelho, como a nota fixa por (usuário, exercício): o upload
   * do PowerSync faz upsert por id, então dois aparelhos escrevem a mesma linha em vez de colidir.
   */
  export function deterministicUuid(key: string): string {
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < key.length; i++) {
      const k = key.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    const hex = [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
    // Versão 8 (UUID "personalizado") e variante RFC 4122, para o Postgres e o PowerSync aceitarem.
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
  }
  ```

- [ ] **Step 2: Contrato (falha)** — `src/data/repositories/contract/exercise-notes-contract.ts`, no molde de `notes-contract.ts`:
  ```ts
  import { BENCH_ID, PULLUP_ID, USER_ID, SEED_EXERCISES } from './fixtures';
  import type { Repos } from '../types';

  type Factory = (opts: { userId: string; seedExercises: typeof SEED_EXERCISES }) => Promise<Repos>;

  export function describeExerciseNotesContract(label: string, make: Factory) {
    describe(`ExerciseNoteRepo (${label})`, () => {
      it('sem nota devolve vazio; grava, troca e apaga', async () => {
        const repos = await make({ userId: USER_ID, seedExercises: SEED_EXERCISES });
        expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('');
        await repos.exerciseNotes.set(BENCH_ID, '  banco no furo 3  ');
        expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('banco no furo 3');
        await repos.exerciseNotes.set(BENCH_ID, 'pegada fechada');
        expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('pegada fechada');
        await repos.exerciseNotes.set(BENCH_ID, '   ');
        expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('');
      });

      it('all devolve todas as notas por exercício', async () => {
        const repos = await make({ userId: USER_ID, seedExercises: SEED_EXERCISES });
        await repos.exerciseNotes.set(BENCH_ID, 'a');
        await repos.exerciseNotes.set(PULLUP_ID, 'b');
        expect(await repos.exerciseNotes.all()).toEqual({ [BENCH_ID]: 'a', [PULLUP_ID]: 'b' });
      });
    });
  }
  ```
  Ajustar os nomes importados de `fixtures.ts` e o tipo da fábrica ao que `notes-contract.ts` usa.
  Executores, nos moldes de `notes.test.ts`:
  - `src/data/memory/__tests__/exercise-notes.test.ts`;
  - `src/data/sql/__tests__/exercise-notes.test.ts` (`/** @jest-environment node */`, `createNodeSqliteDb`, `seedExercises`, `createSqlRepos`).

  Rodar `npx jest src/data -t ExerciseNoteRepo`. Esperado: FAIL.

- [ ] **Step 3: Interface e memória.**
  - `src/data/repositories/types.ts`:
    ```ts
    /** Nota pessoal fixa por exercício (spec §16.1). Texto vazio apaga. */
    export interface ExerciseNoteRepo {
      get(exerciseId: string): Promise<string>;
      set(exerciseId: string, note: string): Promise<void>;
      all(): Promise<Record<string, string>>;
    }
    ```
    e `exerciseNotes: ExerciseNoteRepo;` em `Repos`.
  - `store.ts`: `exerciseNotes: Record<string, string>;`. Em `createMemoryRepos`, inicializar com `{}`.
  - `src/data/memory/exercise-notes.ts`:
    ```ts
    import type { ExerciseNoteRepo } from '../repositories/types';
    import type { MemoryStore } from './store';

    export function memoryExerciseNoteRepo(store: MemoryStore): ExerciseNoteRepo {
      return {
        async get(exerciseId) {
          return store.exerciseNotes[exerciseId] ?? '';
        },
        async set(exerciseId, note) {
          const text = note.trim();
          if (text) store.exerciseNotes[exerciseId] = text;
          else delete store.exerciseNotes[exerciseId];
          store.changed();
        },
        async all() {
          return { ...store.exerciseNotes };
        },
      };
    }
    ```
  - Registrar `exerciseNotes: memoryExerciseNoteRepo(store)` em `createMemoryRepos`.

- [ ] **Step 4: Schema local e SQL.**
  - `schema-def.ts`, em `TABLES`: `exercise_notes: { user_id: 'text', exercise_id: 'text', note: 'text' }` (seguir o formato das outras tabelas). Em `INDEXES`: `exercise_notes: { by_exercise: ['exercise_id'] }`.
  - `src/data/sql/exercise-notes.ts`:
    ```ts
    import { deterministicUuid } from '@/domain/deterministic-id';
    import type { ExerciseNoteRepo } from '../repositories/types';
    import type { SqlDb } from './types';

    export function sqlExerciseNoteRepo(db: SqlDb, userId: string): ExerciseNoteRepo {
      const idOf = (exerciseId: string) => deterministicUuid(`exercise-note:${userId}:${exerciseId}`);
      return {
        async get(exerciseId) {
          const row = await db.getOptional<{ note: string }>('SELECT note FROM exercise_notes WHERE id = ?', [idOf(exerciseId)]);
          return row?.note ?? '';
        },
        // As tabelas do PowerSync são views: sem ON CONFLICT, então lê antes de escolher entre UPDATE e INSERT.
        async set(exerciseId, note) {
          const id = idOf(exerciseId);
          const text = note.trim();
          await db.writeTransaction(async (tx) => {
            const exists = await tx.getOptional<{ id: string }>('SELECT id FROM exercise_notes WHERE id = ?', [id]);
            if (!text) {
              if (exists) await tx.execute('DELETE FROM exercise_notes WHERE id = ?', [id]);
            } else if (exists) {
              await tx.execute('UPDATE exercise_notes SET note = ? WHERE id = ?', [text, id]);
            } else {
              await tx.execute('INSERT INTO exercise_notes (id, user_id, exercise_id, note) VALUES (?, ?, ?, ?)', [id, userId, exerciseId, text]);
            }
          });
        },
        async all() {
          const rows = await db.getAll<{ exercise_id: string; note: string }>('SELECT exercise_id, note FROM exercise_notes WHERE user_id = ?', [userId]);
          return Object.fromEntries(rows.map((r) => [r.exercise_id, r.note]));
        },
      };
    }
    ```
    Conferir em `src/data/sql/types.ts` os nomes reais dos métodos (`getOptional`, `getAll`, `execute`, `writeTransaction`) e adaptar.
  - `src/data/sql/index.ts`: `exerciseNotes: sqlExerciseNoteRepo(opts.db, opts.userId),`.

- [ ] **Step 5: Migration** — `supabase/migrations/20261202000100_exercise_notes.sql`:
  ```sql
  -- Nota pessoal fixa por exercício (spec §16.1). O id é determinístico no app (usuário + exercício).
  create table public.exercise_notes (
    id uuid primary key,
    user_id uuid not null references auth.users (id) on delete cascade,
    exercise_id uuid not null references public.exercises (id) on delete cascade,
    note text not null check (length(trim(note)) between 1 and 1000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, exercise_id)
  );
  create index exercise_notes_user_id_idx on public.exercise_notes (user_id);

  grant select, insert, update, delete on public.exercise_notes to authenticated;
  revoke truncate, references, trigger on public.exercise_notes from authenticated;
  revoke all on public.exercise_notes from anon;

  alter table public.exercise_notes enable row level security;
  create policy exercise_notes_owner on public.exercise_notes for all to authenticated
    using (user_id = (select auth.uid()))
    with check (
      user_id = (select auth.uid())
      and exists (select 1 from public.exercises e
                  where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid())))
    );

  create trigger exercise_notes_updated_at before update on public.exercise_notes
    for each row execute function public.set_updated_at();

  alter publication powersync add table public.exercise_notes;
  ```
  Conferir em `20261128000000_schema.sql` (L163-179, L199-222, L250-263) se os grants, o trigger e a publicação seguem exatamente esse formato, e ajustar.

- [ ] **Step 6: pgTAP** — `supabase/tests/exercise_notes.test.sql`, no molde de `supabase/tests/rls.test.sql`:
  - dois usuários em `auth.users`;
  - um exercício personalizado do usuário B;
  - o id de um exercício global, lido do catálogo;
  - como A:
    - `lives_ok` ao inserir nota no exercício global;
    - `is` ao ler a nota;
    - `throws_ok` ao inserir no exercício de B (RLS, `42501`);
    - `throws_ok` com nota `''` (check, `23514`);
  - como B: `is((select count(*) from public.exercise_notes)::int, 0, ...)`.

- [ ] **Step 7: Sync.** Em `powersync/sync-config.yaml`, no stream `user_data`, acrescentar:
  ```yaml
      - SELECT * FROM exercise_notes WHERE user_id = auth.user_id()
  ```

- [ ] **Step 8: Verificar e commitar.** Rodar `npx jest src/data src/domain && npx tsc --noEmit`, depois `npx supabase db reset && npx supabase test db`. Esperado: PASS. Depois:
  ```bash
  git add supabase src powersync && git commit -m "feat(exercícios): nota fixa por exercício (dados, sync e RLS)"
  ```

---

### Task 5: Nota fixa do exercício — telas

**Goal:** Card "Minha nota" no detalhe do exercício (editável, escondido na área do aluno) e nota em destaque no cartão do exercício durante o treino.

**Files:**
- Create: `src/features/exercises/ExerciseNoteCard.tsx`
- Modify:
  - `src/features/exercises/ExerciseDetailView.tsx`;
  - `src/features/workout/useActiveWorkout.ts`, `src/features/workout/active-logic.ts`;
  - `src/features/workout/components/ExerciseCard.tsx`.
- Test: `src/features/exercises/__tests__/ExerciseNoteCard.test.tsx`, `src/features/exercises/__tests__/ExerciseDetailView.test.tsx`, `src/features/workout/__tests__/active-logic.test.ts`

**Acceptance Criteria:**
- [ ] `ExerciseNoteCard`:
  - mostra a nota atual;
  - salva ao sair do campo (`repos.exerciseNotes.set`), só quando o texto muda;
  - mostra "Nota salva." depois de salvar;
  - mostra "Não foi possível salvar a nota." se falhar.
- [ ] O detalhe do exercício mostra o card abaixo do título, exceto em `readOnly`.
- [ ] `ExerciseVM.exerciseNote` traz a nota fixa. O `ExerciseCard` a mostra com um ícone de alfinete (`pin-outline`) acima da instrução da rotina, quando não é vazia.

**Verify:** `npx jest src/features/exercises src/features/workout && npx tsc --noEmit` → PASS.

**Steps:**

- [ ] **Step 1: Teste do card (falha)** — `src/features/exercises/__tests__/ExerciseNoteCard.test.tsx`:
  ```tsx
  import { fireEvent, screen, waitFor } from '@testing-library/react-native';
  import { ExerciseNoteCard } from '@/features/exercises/ExerciseNoteCard';
  import { BENCH_ID } from '@/data/repositories/contract/fixtures';
  import { renderWithData, testRepos } from '@/testing/render';

  describe('ExerciseNoteCard', () => {
    it('mostra, edita e salva a nota', async () => {
      const repos = testRepos();
      await repos.exerciseNotes.set(BENCH_ID, 'banco no furo 3');
      await renderWithData(<ExerciseNoteCard exerciseId={BENCH_ID} />, { repos });
      const field = await screen.findByDisplayValue('banco no furo 3');
      await fireEvent.changeText(field, 'pegada fechada');
      await fireEvent(field, 'blur');
      expect(await screen.findByText('Nota salva.')).toBeTruthy();
      await waitFor(async () => expect(await repos.exerciseNotes.get(BENCH_ID)).toBe('pegada fechada'));
    });

    it('mostra erro se falhar', async () => {
      const repos = testRepos();
      jest.spyOn(repos.exerciseNotes, 'set').mockRejectedValueOnce(new Error('x'));
      await renderWithData(<ExerciseNoteCard exerciseId={BENCH_ID} />, { repos });
      const field = await screen.findByLabelText('Minha nota');
      await fireEvent.changeText(field, 'algo');
      await fireEvent(field, 'blur');
      expect(await screen.findByText('Não foi possível salvar a nota.')).toBeTruthy();
    });
  });
  ```
  Conferir se `BENCH_ID` está em `GLOBAL_EXERCISES` (usado por `testRepos`). Se não estiver, usar um id de lá.

- [ ] **Step 2: Card** — `src/features/exercises/ExerciseNoteCard.tsx`:
  ```tsx
  import { useEffect, useState } from 'react';
  import { useData } from '@/data/DataProvider';
  import { useLiveQuery } from '@/data/useLiveQuery';
  import { AppText, Card, TextField } from '@/ui/components';

  /** Spec §16.1: nota pessoal fixa do exercício; aparece em todo treino. */
  export function ExerciseNoteCard({ exerciseId }: { exerciseId: string }) {
    const { repos } = useData();
    const saved = useLiveQuery((r) => r.exerciseNotes.get(exerciseId), [exerciseId]).data ?? '';
    const [draft, setDraft] = useState<string | null>(null);
    const [message, setMessage] = useState<{ text: string; tone: 'success' | 'danger' } | null>(null);
    useEffect(() => setDraft(null), [saved]);

    const save = async () => {
      if (draft === null || draft.trim() === saved) return;
      try {
        await repos.exerciseNotes.set(exerciseId, draft);
        setMessage({ text: 'Nota salva.', tone: 'success' });
      } catch {
        setMessage({ text: 'Não foi possível salvar a nota.', tone: 'danger' });
      }
    };

    return (
      <Card>
        <AppText variant="caption" tone="muted">Minha nota</AppText>
        <TextField
          accessibilityLabel="Minha nota"
          placeholder="Ex.: banco no furo 3, pegada fechada"
          value={draft ?? saved}
          onChangeText={setDraft}
          onBlur={() => void save()}
          multiline
        />
        {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
      </Card>
    );
  }
  ```
  Conferir a assinatura de `useLiveQuery` em `src/data/useLiveQuery.ts` (ela é usada assim em `UsernameCard.tsx`).

- [ ] **Step 3: Detalhe do exercício.** Em `ExerciseDetailView.tsx`, logo depois do bloco de título (L102-105): `{!readOnly ? <ExerciseNoteCard exerciseId={exerciseId} /> : null}`. Em `ExerciseDetailView.test.tsx`, um caso: a nota gravada aparece (`findByDisplayValue`). Com `readOnly: true`, `queryByLabelText('Minha nota')` é null.

- [ ] **Step 4: Treino.**
  - `active-logic.ts`:
    - `exerciseNotes?: Record<string, string>` no `BuildInput` (por id de exercício, não de exercício do treino);
    - `exerciseNote: string | null` no `ExerciseVM`;
    - em `buildExerciseVMs`: `exerciseNote: exerciseNotes[we.exerciseId] ?? null,`.
  - Teste em `active-logic.test.ts`: com `exerciseNotes: { [benchId]: 'furo 3' }`, o VM do supino traz `exerciseNote: 'furo 3'`.
  - `useActiveWorkout.ts`: carregar `await repos.exerciseNotes.all()` na live query e passar para `buildExerciseVMs`.
  - `ExerciseCard.tsx`, antes do bloco da instrução (L62-67), no mesmo formato visual (ícone e texto):
    ```tsx
          {vm.exerciseNote ? (
            <View style={styles.instruction}>
              <Ionicons name="pin-outline" size={14} color={colors.textMuted} />
              <AppText tone="muted" style={styles.instructionText}>{vm.exerciseNote}</AppText>
            </View>
          ) : null}
    ```
    Usar os nomes reais de estilo e de ícone do bloco da instrução.

- [ ] **Step 5: Verificar e commitar.** Rodar `npx jest src/features/exercises src/features/workout && npx tsc --noEmit` e depois `npx jest`. Esperado: PASS. Depois:
  ```bash
  git add src && git commit -m "feat(exercícios): nota fixa no detalhe e no treino"
  ```

---

### Task 6: Publicar e verificar (manual)

**Goal:** Migrations na nuvem, Sync Streams atualizadas no PowerSync, site publicado e teste do dono.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] Com aprovação do dono, `npx supabase db push --remote` aplicou as 2 migrations do Plano 9.
- [ ] O dono colou o `powersync/sync-config.yaml` novo no editor de Sync Streams do PowerSync, validou e fez o deploy. Sem isso, a nota fixa não sincroniza.
- [ ] Branch mesclada na `main` e publicada, com aprovação do dono. O deploy passou.
- [ ] No site:
  - rotina com faixa "8-12" mostra a dica no treino;
  - a anotação da rotina aparece no treino;
  - a nota fixa aparece no treino e em outro aparelho depois do sync;
  - o treinador consegue criar faixa e anotação na rotina do aluno.

**Verify:** Manual. Registrar nas notas, na seção "Resultado da verificação do Plano 9".
