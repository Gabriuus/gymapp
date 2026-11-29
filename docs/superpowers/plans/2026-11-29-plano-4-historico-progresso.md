# App de Treinos — Plano 4: Histórico e progresso

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar a v1. O plano entrega:
- a aba **Histórico**: lista paginada, detalhe com edição, exclusão e "salvar como rotina";
- a aba **Exercícios**: busca, filtro, exercício personalizado e detalhe com gráfico de progresso, recordes e histórico do exercício;
- a edição das **preferências do Perfil**: kg/lb e descanso padrão.

**Architecture:** Mesmo padrão do Plano 3.
- A lógica fica em módulos puros testados com Jest: `src/domain/progress.ts` e os `*-data.ts` de cada feature.
- As telas são componentes sem router (`*View.tsx`), testados com RNTL sobre os repositórios em memória (`renderWithData`).
- As rotas em `app/(app)/...` são finas: só ligam callbacks ao router.
- O gráfico é um componente próprio sobre `react-native-svg`, que funciona em nativo e na web, sem biblioteca de gráficos.

**Tech Stack:** Expo SDK 58, expo-router, TypeScript, `react-native-svg`, Jest + RNTL v14 (assíncrono: `await render`/`fireEvent`).

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` (§5 métricas e recordes, §6 telas 4–6).

---

## Contexto para quem executa

- **Comandos** rodam no Git Bash, em `C:\Users\Gabriel\Desktop\Projetos\gymapp`, na branch `feat/plano-4-historico`, criada a partir de `feat/plano-3-treino`.
- **Typecheck:** `npx expo customize tsconfig.json && npx tsc --noEmit`. O `customize` regenera os tipos das rotas, que são tipadas.
- **Testes:** `npx jest`. São 417 passando no início.
- **Testes de tela:**
  - use `renderWithData(<View .../>, { repos })` e `testRepos({ now })` de `src/testing/render.tsx`;
  - o `expo-crypto` já é simulado globalmente em `src/testing/jest-setup.ts`;
  - fixtures: `BENCH_ID` (Supino reto (barra), `weight_reps`), `PULLUP_ID` (Barra fixa, `bodyweight_reps`), `USER_ID` e `GLOBAL_EXERCISES` em `src/data/repositories/contract/fixtures.ts`;
  - para criar treinos finalizados, use `finishedWorkout(repos, finishedAt, exerciseId, sets)` de `src/data/repositories/contract/helpers.ts`. As séries são `{ weightKg, reps, done, setType? }` e ele devolve o id.
- **Repositórios** (`src/data/repositories/types.ts`):
  - `workouts.listFinished({ limit, before?: FinishedCursor })`, `workouts.get`, `workouts.update(id, { name, notes })`, `workouts.updateSet(id, patch)` e `workouts.delete` (idempotente);
  - `stats.completedSets(exerciseId, { excludeWorkoutId? })`, ordenado por `finishedAt ASC`;
  - `exercises.list({ query, primaryMuscle, includeArchived })`, `exercises.create`, `exercises.archive`;
  - `routines.list`, `routines.save`;
  - `profile.get()` e `profile.update({ unitSystem, defaultRestSeconds })`.
- **Reaproveite, não duplique:**
  - de `src/features/workout/summary.ts`: `computeSummary`, `recordLabel` e `formatRecordValue`;
  - de `src/features/workout/set-fields.ts`: `formatSetValues`, `fieldLabel` e `setBadges`;
  - de `src/domain/validation.ts`: `visibleFields`;
  - `FieldCell` (commit sem deriva kg↔lb) e `SetBadge`, de `src/features/workout/components/`;
  - de `src/features/exercises/labels.ts`: `MUSCLE_LABELS`, `MUSCLE_FILTERS`, `EQUIPMENT_LABELS`, `TRACKING_LABELS`, `muscleLabel` e `equipmentLabel`;
  - `nextRoutinePosition`, de `src/features/routines/routine-draft.ts`;
  - `routineFromWorkout`, de `src/domain/routine-copy.ts`;
  - `appNewId`, de `src/services/ids.ts`;
  - o kit de UI de `src/ui/components`: `AppText` (variantes `display|title|heading|body|label|caption`; tons `default|muted|faint|primary|danger|success|warmup`), `Button`, `Card`, `Chip`, `ConfirmDialog`, `EmptyState`, `IconButton`, `ScreenContainer` (`header`, `footer`, `scroll`), `TextField` (`label`, `error`).
- **Confirmações** sempre com `ConfirmDialog`, nunca `Alert`, porque o `Alert` não funciona na web.
- **Datas** com `toLocaleDateString('pt-BR', …)`. O Node do Jest tem ICU completo.
- **Fora deste plano:** reordenar séries, editar o horário de um treino, e adicionar ou remover exercícios de um treino finalizado. Editar um treino finalizado aqui significa nome, notas, valores e tipo das séries, e marcar ou desmarcar séries.
- **Commits:** cada mensagem termina com uma linha em branco e `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Use `git add` com caminhos explícitos.

## Estrutura de arquivos

```
src/domain/progress.ts                         Séries do gráfico por métrica (puro)
src/features/history/history-data.ts           Página do histórico e rótulos de data
src/features/history/HistoryListView.tsx       Lista do histórico
src/features/history/history-detail.ts         Carga do detalhe e "salvar como rotina"
src/features/history/HistoryDetailView.tsx     Detalhe com edição e exclusão
src/features/history/HistorySetRow.tsx         Linha de série (leitura e edição)
src/features/exercises/ExerciseLibraryView.tsx Aba Exercícios
src/features/exercises/exercise-form.ts        Validação do exercício personalizado
src/features/exercises/NewExerciseView.tsx     Formulário de exercício personalizado
src/features/exercises/exercise-detail.ts      Carga do detalhe: recordes, séries, histórico
src/features/exercises/ExerciseDetailView.tsx  Detalhe com gráfico, recordes e histórico
src/ui/components/LineChart.tsx                Gráfico de linha (react-native-svg)
src/features/profile/PreferencesCard.tsx       Unidade e descanso padrão
app/(app)/(tabs)/history.tsx                   Rota (substitui o placeholder)
app/(app)/(tabs)/exercises.tsx                 Rota (substitui o placeholder)
app/(app)/(tabs)/profile.tsx                   Inclui o PreferencesCard
app/(app)/history/[id].tsx                     Rota do detalhe do treino
app/(app)/exercise/new.tsx                     Rota do novo exercício
app/(app)/exercise/[id].tsx                    Rota do detalhe do exercício
```

---

### Task 0: Séries de progresso (domínio)

**Goal:** Calcular, para um exercício e uma métrica, um ponto por treino finalizado, que é o que o gráfico vai desenhar.

**Files:**
- Create: `src/domain/progress.ts`
- Test: `src/domain/__tests__/progress.test.ts`

**Acceptance Criteria:**
- [ ] `progressMetricsFor` dá `weight_reps` → `e1rm, max_weight, volume`; `bodyweight_reps` → `max_reps, max_weight`; `duration` → `max_duration`; `distance_duration` → `max_distance, best_pace`.
- [ ] `progressSeries` devolve um ponto por treino, na ordem recebida. Considera só séries que contam para estatística: concluídas e não aquecimento. Ignora valores ≤ 0.
- [ ] `volume` soma o volume das séries do treino. `best_pace` pega o menor ritmo. As demais métricas pegam o maior valor.
- [ ] Em `bodyweight_reps`, `max_weight` trata peso nulo como 0. Treinos sem valor válido não geram ponto.

**Verify:** `npx jest src/domain/__tests__/progress.test.ts` → PASS

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/domain/__tests__/progress.test.ts`:

```ts
import { PROGRESS_LABELS, progressMetricsFor, progressSeries } from '@/domain/progress';
import type { CompletedSetRecord, WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-01T10:00:00.000Z',
  ...over,
});
const rec = (workoutId: string, finishedAt: string, s: Partial<WorkoutSet>): CompletedSetRecord => ({ workoutId, finishedAt, set: set(s) });

describe('progressMetricsFor', () => {
  it('lista as métricas por tipo', () => {
    expect(progressMetricsFor('weight_reps')).toEqual(['e1rm', 'max_weight', 'volume']);
    expect(progressMetricsFor('bodyweight_reps')).toEqual(['max_reps', 'max_weight']);
    expect(progressMetricsFor('duration')).toEqual(['max_duration']);
    expect(progressMetricsFor('distance_duration')).toEqual(['max_distance', 'best_pace']);
    expect(PROGRESS_LABELS.e1rm).toBe('1RM estimado');
  });
});

describe('progressSeries', () => {
  const records = [
    rec('w1', '2026-11-01T10:00:00.000Z', { weightKg: 40, reps: 10, setType: 'warmup' }),
    rec('w1', '2026-11-01T10:00:00.000Z', { weightKg: 80, reps: 8 }),
    rec('w1', '2026-11-01T10:00:00.000Z', { weightKg: 85, reps: 3 }),
    rec('w2', '2026-11-08T10:00:00.000Z', { weightKg: 82.5, reps: 8 }),
    rec('w3', '2026-11-15T10:00:00.000Z', { weightKg: 90, reps: 0 }),
  ];

  it('maior carga por treino, ignorando aquecimento e 0 reps', () => {
    expect(progressSeries('weight_reps', 'max_weight', records)).toEqual([
      { workoutId: 'w1', finishedAt: '2026-11-01T10:00:00.000Z', value: 85 },
      { workoutId: 'w2', finishedAt: '2026-11-08T10:00:00.000Z', value: 82.5 },
    ]);
  });

  it('1RM estimado (Epley) e volume somado', () => {
    const e1rm = progressSeries('weight_reps', 'e1rm', records);
    expect(e1rm.map((p) => p.workoutId)).toEqual(['w1', 'w2']);
    expect(e1rm[0].value).toBeCloseTo(101.33, 2);
    expect(progressSeries('weight_reps', 'volume', records).map((p) => p.value)).toEqual([80 * 8 + 85 * 3, 82.5 * 8]);
  });

  it('peso corporal: sem carga extra conta como 0', () => {
    const bw = [rec('w1', '2026-11-01T10:00:00.000Z', { reps: 10 }), rec('w2', '2026-11-02T10:00:00.000Z', { reps: 8, weightKg: 10 })];
    expect(progressSeries('bodyweight_reps', 'max_weight', bw).map((p) => p.value)).toEqual([0, 10]);
    expect(progressSeries('bodyweight_reps', 'max_reps', bw).map((p) => p.value)).toEqual([10, 8]);
  });

  it('ritmo: menor é melhor, distância 0 não conta', () => {
    const run = [
      rec('w1', '2026-11-01T10:00:00.000Z', { distanceM: 5000, durationS: 1500 }),
      rec('w1', '2026-11-01T10:00:00.000Z', { distanceM: 1000, durationS: 280 }),
      rec('w2', '2026-11-02T10:00:00.000Z', { distanceM: 0, durationS: 100 }),
    ];
    expect(progressSeries('distance_duration', 'best_pace', run)).toEqual([{ workoutId: 'w1', finishedAt: '2026-11-01T10:00:00.000Z', value: 280 }]);
    expect(progressSeries('distance_duration', 'max_distance', run).map((p) => p.value)).toEqual([5000]);
  });

  it('séries não concluídas não contam', () => {
    expect(progressSeries('duration', 'max_duration', [rec('w1', '2026-11-01T10:00:00.000Z', { durationS: 60, completedAt: null })])).toEqual([]);
  });
});
```

Run: `npx jest src/domain/__tests__/progress.test.ts` → Expected: FAIL (`Cannot find module '@/domain/progress'`)

- [ ] **Step 2: Implementar**

`src/domain/progress.ts`:

```ts
import { countsForStats, estimateOneRepMax, paceSecondsPerKm, setVolume } from './metrics';
import type { CompletedSetRecord, TrackingType, WorkoutSet } from './types';

export type ProgressMetric = 'e1rm' | 'max_weight' | 'volume' | 'max_reps' | 'max_duration' | 'max_distance' | 'best_pace';

const METRICS: Record<TrackingType, ProgressMetric[]> = {
  weight_reps: ['e1rm', 'max_weight', 'volume'],
  bodyweight_reps: ['max_reps', 'max_weight'],
  duration: ['max_duration'],
  distance_duration: ['max_distance', 'best_pace'],
};

export const PROGRESS_LABELS: Record<ProgressMetric, string> = {
  e1rm: '1RM estimado',
  max_weight: 'Maior carga',
  volume: 'Volume',
  max_reps: 'Repetições',
  max_duration: 'Duração',
  max_distance: 'Distância',
  best_pace: 'Ritmo',
};

export interface ProgressPoint {
  workoutId: string;
  finishedAt: string;
  value: number;
}

export function progressMetricsFor(t: TrackingType): ProgressMetric[] {
  return METRICS[t];
}

const positive = (n: number | null): number | null => (n !== null && n > 0 ? n : null);

function setValue(t: TrackingType, metric: ProgressMetric, s: WorkoutSet): number | null {
  switch (metric) {
    case 'e1rm':
      return s.weightKg !== null && s.reps !== null ? estimateOneRepMax(s.weightKg, s.reps) : null;
    case 'max_weight':
      if (s.reps !== null && s.reps <= 0) return null;
      return t === 'bodyweight_reps' ? (s.weightKg ?? 0) : s.weightKg;
    case 'max_reps':
      return positive(s.reps);
    case 'max_duration':
      return positive(s.durationS);
    case 'max_distance':
      return positive(s.distanceM);
    case 'best_pace':
      return s.distanceM !== null && s.durationS !== null ? paceSecondsPerKm(s.distanceM, s.durationS) : null;
    case 'volume':
      return null;
  }
}

/** Um ponto por treino (na ordem recebida — `stats.completedSets` já vem por `finishedAt ASC`). */
export function progressSeries(t: TrackingType, metric: ProgressMetric, records: CompletedSetRecord[]): ProgressPoint[] {
  const groups = new Map<string, { finishedAt: string; sets: WorkoutSet[] }>();
  for (const r of records) {
    if (!countsForStats(r.set)) continue;
    const g = groups.get(r.workoutId) ?? { finishedAt: r.finishedAt, sets: [] };
    g.sets.push(r.set);
    groups.set(r.workoutId, g);
  }
  const points: ProgressPoint[] = [];
  for (const [workoutId, g] of groups) {
    let value: number | null = null;
    if (metric === 'volume') {
      const total = g.sets.reduce((sum, s) => sum + setVolume(t, s), 0);
      value = total > 0 ? total : null;
    } else {
      for (const s of g.sets) {
        const v = setValue(t, metric, s);
        if (v === null) continue;
        if (value === null || (metric === 'best_pace' ? v < value : v > value)) value = v;
      }
    }
    if (value !== null) points.push({ workoutId, finishedAt: g.finishedAt, value });
  }
  return points;
}
```

Run: `npx jest src/domain/__tests__/progress.test.ts` → Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/domain/progress.ts src/domain/__tests__/progress.test.ts
git commit -m "feat(domain): séries de progresso por métrica

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 1: Dados do histórico

**Goal:** Carregar os treinos finalizados mais recentes, com o resumo de cada um, e formatar os rótulos de data.

**Files:**
- Create: `src/features/history/history-data.ts`
- Test: `src/features/history/__tests__/history-data.test.ts`

**Acceptance Criteria:**
- [ ] `loadHistory(repos, limit)` devolve até `limit` itens, do mais recente para o mais antigo, e `hasMore` diz se existem mais.
- [ ] Cada item traz `id`, `name`, `finishedAt`, `durationS`, `volumeKg`, `completedSets`, `recordCount` e `exerciseNames` (na ordem do treino, sem repetir). Esses dados vêm de `computeSummary`.
- [ ] Treinos em andamento não aparecem.
- [ ] `historyDateLabel` produz algo como `"sex., 28/11"`, e `monthLabel` produz `"novembro de 2026"`.

**Verify:** `npx jest src/features/history` → PASS

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/history/__tests__/history-data.test.ts`:

```ts
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { historyDateLabel, loadHistory, monthLabel } from '@/features/history/history-data';
import { testRepos } from '@/testing/render';

describe('loadHistory', () => {
  it('lista finalizados do mais recente ao mais antigo, com resumo', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const second = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    await repos.workouts.start({ name: 'Em andamento', routineId: null, exercises: [] });

    const page = await loadHistory(repos, 10);
    expect(page.hasMore).toBe(false);
    expect(page.items.map((i) => i.id)[0]).toBe(second);
    expect(page.items).toHaveLength(2);
    expect(page.items[0]).toMatchObject({ completedSets: 1, volumeKg: 680, recordCount: 3, exerciseNames: ['Supino reto (barra)'] });
    expect(page.items[1].recordCount).toBe(0);
  });

  it('respeita o limite e informa que há mais', async () => {
    const repos = testRepos();
    for (const day of ['01', '02', '03']) {
      await finishedWorkout(repos, `2026-11-${day}T10:00:00.000Z`, BENCH_ID, [{ weightKg: 50, reps: 5, done: true }]);
    }
    const page = await loadHistory(repos, 2);
    expect(page.items).toHaveLength(2);
    expect(page.hasMore).toBe(true);
  });
});

describe('rótulos de data', () => {
  it('formata dia e mês em pt-BR', () => {
    expect(historyDateLabel('2026-11-27T13:00:00.000Z')).toMatch(/^sex\.?, 27\/11$/);
    expect(monthLabel('2026-11-27T13:00:00.000Z')).toBe('novembro de 2026');
  });
});
```

Run: `npx jest src/features/history` → Expected: FAIL (módulo inexistente)

- [ ] **Step 2: Implementar**

`src/features/history/history-data.ts`:

```ts
import type { Repos } from '@/data/repositories/types';
import { computeSummary } from '@/features/workout/summary';

export interface HistoryItem {
  id: string;
  name: string;
  finishedAt: string;
  durationS: number;
  volumeKg: number;
  completedSets: number;
  recordCount: number;
  exerciseNames: string[];
}

export interface HistoryPage {
  items: HistoryItem[];
  hasMore: boolean;
}

export const HISTORY_PAGE_SIZE = 20;

/** Os `limit` treinos finalizados mais recentes. "Carregar mais" aumenta o limite (a lista é viva). */
export async function loadHistory(repos: Repos, limit: number): Promise<HistoryPage> {
  const workouts = await repos.workouts.listFinished({ limit: limit + 1 });
  const items: HistoryItem[] = [];
  for (const w of workouts.slice(0, limit)) {
    const summary = await computeSummary(repos, w.id);
    if (!summary || w.finishedAt === null) continue;
    items.push({
      id: w.id,
      name: summary.name || 'Treino',
      finishedAt: w.finishedAt,
      durationS: summary.durationS,
      volumeKg: summary.volumeKg,
      completedSets: summary.completedSets,
      recordCount: summary.recordCount,
      exerciseNames: summary.exercises.map((e) => e.name),
    });
  }
  return { items, hasMore: workouts.length > limit };
}

export function historyDateLabel(iso: string): string {
  const d = new Date(iso);
  const weekday = d.toLocaleDateString('pt-BR', { weekday: 'short' });
  const day = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  return `${weekday}, ${day}`;
}

export function monthLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}
```

O teste de data usa 13:00 UTC, que é sexta-feira 27/11 em qualquer fuso entre UTC−12 e UTC+10. O sufixo do dia da semana em pt-BR vem do ICU, por isso o teste aceita `sex.` ou `sex`.

Run: `npx jest src/features/history` → Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/features/history/history-data.ts src/features/history/__tests__/history-data.test.ts
git commit -m "feat(historico): dados do histórico com resumo por treino

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Aba Histórico

**Goal:** Lista de treinos finalizados agrupada por mês, com "Carregar mais", estado vazio e toque que abre o detalhe.

**Files:**
- Create: `src/features/history/HistoryListView.tsx`
- Modify: `app/(app)/(tabs)/history.tsx` (substituir inteiro)
- Test: `src/features/history/__tests__/HistoryListView.test.tsx`

**Acceptance Criteria:**
- [ ] Sem treinos, aparece "Nenhum treino ainda".
- [ ] Os treinos aparecem com nome, data, duração, volume, séries, 🏆 recordes (quando houver) e os nomes dos exercícios, agrupados por mês.
- [ ] Tocar num treino chama `onOpen(id)`.
- [ ] Com mais de `HISTORY_PAGE_SIZE` treinos, "Carregar mais" aparece e mostra o restante.
- [ ] A lista se atualiza sozinha quando um treino é finalizado ou excluído (`useLiveQuery`).

**Verify:** `npx jest src/features/history && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/history/__tests__/HistoryListView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { HISTORY_PAGE_SIZE } from '@/features/history/history-data';
import { HistoryListView } from '@/features/history/HistoryListView';
import { renderWithData, testRepos } from '@/testing/render';

describe('HistoryListView', () => {
  it('estado vazio', async () => {
    await renderWithData(<HistoryListView onOpen={jest.fn()} />);
    expect(await screen.findByText('Nenhum treino ainda')).toBeTruthy();
  });

  it('lista, agrupa por mês e abre o detalhe', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-10-30T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    const onOpen = jest.fn();
    await renderWithData(<HistoryListView onOpen={onOpen} />, { repos });

    expect(await screen.findByText('novembro de 2026')).toBeTruthy();
    expect(screen.getByText('outubro de 2026')).toBeTruthy();
    expect(screen.getByText('3 recordes')).toBeTruthy();
    expect(screen.getAllByText('Supino reto (barra)')).toHaveLength(2);

    await fireEvent.press(screen.getAllByLabelText(/^Abrir treino/)[0]);
    expect(onOpen).toHaveBeenCalledWith(id);
  });

  it('carregar mais', async () => {
    const repos = testRepos();
    for (let i = 0; i <= HISTORY_PAGE_SIZE; i++) {
      const day = String(1 + (i % 28)).padStart(2, '0');
      const month = i < 28 ? '10' : '11';
      await finishedWorkout(repos, `2026-${month}-${day}T${String(10 + (i % 10)).padStart(2, '0')}:00:00.000Z`, BENCH_ID, [{ weightKg: 50, reps: 5, done: true }]);
    }
    await renderWithData(<HistoryListView onOpen={jest.fn()} />, { repos });
    await screen.findByText('Carregar mais');
    expect(screen.getAllByLabelText(/^Abrir treino/)).toHaveLength(HISTORY_PAGE_SIZE);
    await fireEvent.press(screen.getByText('Carregar mais'));
    await waitFor(() => expect(screen.getAllByLabelText(/^Abrir treino/)).toHaveLength(HISTORY_PAGE_SIZE + 1));
    expect(screen.queryByText('Carregar mais')).toBeNull();
  });
});
```

Run: `npx jest src/features/history/__tests__/HistoryListView.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar a tela**

`src/features/history/HistoryListView.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { formatDuration, formatWeight } from '@/domain/units';
import { AppText, Button, Card, EmptyState, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { HISTORY_PAGE_SIZE, historyDateLabel, loadHistory, monthLabel, type HistoryItem } from './history-data';

export interface HistoryListViewProps {
  onOpen: (workoutId: string) => void;
}

export function HistoryListView({ onOpen }: HistoryListViewProps) {
  const [limit, setLimit] = useState(HISTORY_PAGE_SIZE);
  const page = useLiveQuery((r) => loadHistory(r, limit), [limit]);
  const profile = useLiveQuery((r) => r.profile.get(), []);

  if (page.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (page.data.items.length === 0) {
    return (
      <ScreenContainer>
        <EmptyState icon="calendar-outline" title="Nenhum treino ainda" message="Os treinos finalizados aparecem aqui." />
      </ScreenContainer>
    );
  }

  const unit = profile.data?.unitSystem ?? 'metric';
  const groups: { month: string; items: HistoryItem[] }[] = [];
  for (const item of page.data.items) {
    const month = monthLabel(item.finishedAt);
    const last = groups[groups.length - 1];
    if (last && last.month === month) last.items.push(item);
    else groups.push({ month, items: [item] });
  }

  return (
    <ScreenContainer>
      {groups.map((g) => (
        <View key={g.month} style={styles.group}>
          <AppText variant="caption" tone="muted">{g.month}</AppText>
          {g.items.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Abrir treino ${item.name} de ${historyDateLabel(item.finishedAt)}`}
              onPress={() => onOpen(item.id)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Card>
                <View style={styles.titleRow}>
                  <AppText variant="heading" style={styles.flex}>{item.name}</AppText>
                  <AppText tone="muted">{historyDateLabel(item.finishedAt)}</AppText>
                </View>
                <View style={styles.stats}>
                  <Stat icon="time-outline" text={formatDuration(item.durationS)} />
                  <Stat icon="barbell-outline" text={formatWeight(item.volumeKg, unit)} />
                  <Stat icon="checkmark-done-outline" text={`${item.completedSets} séries`} />
                  {item.recordCount > 0 && (
                    <View style={styles.stat}>
                      <Ionicons name="trophy" size={14} color={colors.warmup} />
                      <AppText tone="warmup">{item.recordCount === 1 ? '1 recorde' : `${item.recordCount} recordes`}</AppText>
                    </View>
                  )}
                </View>
                {item.exerciseNames.map((name) => (
                  <AppText key={name} tone="muted" numberOfLines={1}>{name}</AppText>
                ))}
              </Card>
            </Pressable>
          ))}
        </View>
      ))}
      {page.data.hasMore && <Button label="Carregar mais" variant="secondary" onPress={() => setLimit((l) => l + HISTORY_PAGE_SIZE)} />}
    </ScreenContainer>
  );
}

function Stat({ icon, text }: { icon: 'time-outline' | 'barbell-outline' | 'checkmark-done-outline'; text: string }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={14} color={colors.textMuted} />
      <AppText tone="muted" tabular>{text}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  group: { gap: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pressed: { opacity: 0.85 },
});
```

- [ ] **Step 3: Rota**

`app/(app)/(tabs)/history.tsx` (substituir inteiro):

```tsx
import { useRouter } from 'expo-router';
import { HistoryListView } from '@/features/history/HistoryListView';

export default function HistoryTab() {
  const router = useRouter();
  return <HistoryListView onOpen={(id) => router.push({ pathname: '/history/[id]', params: { id } })} />;
}
```

A rota `/history/[id]` nasce na Task 3. Até lá o typecheck reclama dela. Por isso esta task só roda o typecheck depois de criar o arquivo vazio de rota abaixo, que a Task 3 vai substituir:

`app/(app)/history/[id].tsx` (provisório):

```tsx
import { EmptyState } from '@/ui/components';
export default function HistoryDetailScreen() {
  return <EmptyState icon="time-outline" title="Em construção" />;
}
```

Run: `npx jest src/features/history && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/features/history/HistoryListView.tsx src/features/history/__tests__/HistoryListView.test.tsx "app/(app)/(tabs)/history.tsx" "app/(app)/history/[id].tsx"
git commit -m "feat(historico): aba Histórico agrupada por mês com carregar mais

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Detalhe do treino (ver, editar, excluir, salvar como rotina)

**Goal:** Tela do treino finalizado: estatísticas, recordes, séries por exercício, edição de nome, notas e séries, exclusão com confirmação e "salvar como rotina".

**Files:**
- Create: `src/features/history/history-detail.ts`, `src/features/history/HistorySetRow.tsx`, `src/features/history/HistoryDetailView.tsx`
- Modify: `app/(app)/history/[id].tsx` (substituir inteiro)
- Test: `src/features/history/__tests__/history-detail.test.ts`, `src/features/history/__tests__/HistoryDetailView.test.tsx`

**Acceptance Criteria:**
- [ ] `loadHistoryDetail` devolve o treino, o resumo (`computeSummary`), o mapa de exercícios e a unidade. Para um treino inexistente ou em andamento, devolve `null`.
- [ ] `saveWorkoutAsRoutine(repos, workout, newId)` cria uma rotina com os alvos iguais aos valores registrados, na posição `max + 1`, e devolve o id.
- [ ] A tela mostra o nome, a data, a duração, o volume, os recordes e, para cada exercício, as séries no formato `formatSetValues`, com o badge do tipo. Séries não concluídas aparecem esmaecidas.
- [ ] "Editar" troca os valores por `FieldCell`, que só grava se o texto mudou. Também permite renomear, editar notas, alternar o tipo da série (toque no badge) e marcar ou desmarcar a série.
- [ ] "Excluir treino" pede confirmação, exclui e chama `onDeleted`.
- [ ] "Salvar como rotina" cria a rotina e chama `onRoutineCreated(id)`.

**Verify:** `npx jest src/features/history && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes da lógica (falham)**

`src/features/history/__tests__/history-detail.test.ts`:

```ts
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { loadHistoryDetail, saveWorkoutAsRoutine } from '@/features/history/history-detail';
import { testRepos } from '@/testing/render';

describe('history-detail', () => {
  it('carrega treino finalizado e recusa em andamento', async () => {
    const repos = testRepos();
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const open = await repos.workouts.start({ name: 'Aberto', routineId: null, exercises: [] });
    const detail = await loadHistoryDetail(repos, id);
    expect(detail?.workout.id).toBe(id);
    expect(detail?.exercises.get(BENCH_ID)?.name).toBe('Supino reto (barra)');
    expect(detail?.summary.completedSets).toBe(1);
    expect(await loadHistoryDetail(repos, open.id)).toBeNull();
    expect(await loadHistoryDetail(repos, 'nao-existe')).toBeNull();
  });

  it('salva como rotina com alvos e posição no fim', async () => {
    const repos = testRepos();
    await repos.routines.save({ id: 'r0', name: 'Antiga', notes: '', position: 4, exercises: [] });
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const workout = await repos.workouts.get(id);
    let n = 0;
    const routineId = await saveWorkoutAsRoutine(repos, workout!, () => `id-${++n}`);
    const routine = await repos.routines.get(routineId);
    expect(routine?.position).toBe(5);
    expect(routine?.exercises[0].sets[0]).toMatchObject({ targetWeightKg: 80, targetReps: 8 });
  });
});
```

Run: `npx jest src/features/history/__tests__/history-detail.test.ts` → Expected: FAIL

- [ ] **Step 2: Implementar a lógica**

`src/features/history/history-detail.ts`:

```ts
import type { Repos } from '@/data/repositories/types';
import { routineFromWorkout } from '@/domain/routine-copy';
import type { Exercise, UnitSystem, WorkoutDetail } from '@/domain/types';
import { nextRoutinePosition } from '@/features/routines/routine-draft';
import { computeSummary, type WorkoutSummary } from '@/features/workout/summary';

export interface HistoryDetail {
  workout: WorkoutDetail;
  summary: WorkoutSummary;
  exercises: Map<string, Exercise>;
  unit: UnitSystem;
}

/** Treino finalizado com resumo e exercícios. `null` se não existe ou ainda está em andamento. */
export async function loadHistoryDetail(repos: Repos, workoutId: string): Promise<HistoryDetail | null> {
  const workout = await repos.workouts.get(workoutId);
  if (!workout || workout.finishedAt === null) return null;
  const summary = await computeSummary(repos, workoutId);
  if (!summary) return null;
  const ids = [...new Set(workout.exercises.map((e) => e.exerciseId))];
  const found = await Promise.all(ids.map((id) => repos.exercises.get(id)));
  const exercises = new Map(found.filter((e): e is Exercise => e !== null).map((e) => [e.id, e]));
  return { workout, summary, exercises, unit: summary.unit };
}

/** Spec §6.4: "salvar como rotina" — alvos = valores registrados, no fim da lista. */
export async function saveWorkoutAsRoutine(repos: Repos, workout: WorkoutDetail, newId: () => string): Promise<string> {
  const position = nextRoutinePosition(await repos.routines.list());
  const routine = routineFromWorkout(workout, newId, position);
  await repos.routines.save(routine);
  return routine.id;
}
```

Run: `npx jest src/features/history/__tests__/history-detail.test.ts` → Expected: PASS

- [ ] **Step 3: Teste da tela (falha)**

`src/features/history/__tests__/HistoryDetailView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { HistoryDetailView } from '@/features/history/HistoryDetailView';
import { renderWithData, testRepos } from '@/testing/render';

const callbacks = () => ({ onClose: jest.fn(), onDeleted: jest.fn(), onRoutineCreated: jest.fn() });

async function setup() {
  const repos = testRepos();
  const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [
    { weightKg: 80, reps: 8, done: true },
    { weightKg: 80, reps: 6, done: false },
  ]);
  const cb = callbacks();
  await renderWithData(<HistoryDetailView workoutId={id} {...cb} />, { repos });
  await screen.findByText('Supino reto (barra)');
  return { repos, id, cb };
}

describe('HistoryDetailView', () => {
  it('mostra séries e estatísticas', async () => {
    await setup();
    expect(screen.getByText('80 kg × 8')).toBeTruthy();
    expect(screen.getByText('80 kg × 6')).toBeTruthy();
    expect(screen.getByText('Treino')).toBeTruthy();
  });

  it('edita um valor e o nome', async () => {
    const { repos, id } = await setup();
    await fireEvent.press(screen.getByText('Editar'));
    const reps = screen.getByLabelText('Reps da série 1 de Supino reto (barra)');
    await fireEvent.changeText(reps, '10');
    await fireEvent(reps, 'blur');
    const name = screen.getByLabelText('Nome do treino');
    await fireEvent.changeText(name, 'Peito pesado');
    await fireEvent(name, 'blur');
    await waitFor(async () => {
      const w = await repos.workouts.get(id);
      expect(w?.name).toBe('Peito pesado');
      expect(w?.exercises[0].sets[0].reps).toBe(10);
    });
  });

  it('marca uma série não concluída', async () => {
    const { repos, id } = await setup();
    await fireEvent.press(screen.getByText('Editar'));
    await fireEvent.press(screen.getByLabelText('Concluir série 2 de Supino reto (barra)'));
    await waitFor(async () => expect((await repos.workouts.get(id))?.exercises[0].sets[1].completedAt).not.toBeNull());
  });

  it('exclui com confirmação', async () => {
    const { repos, id, cb } = await setup();
    await fireEvent.press(screen.getByText('Excluir treino'));
    await fireEvent.press(screen.getByText('Excluir'));
    await waitFor(() => expect(cb.onDeleted).toHaveBeenCalled());
    expect(await repos.workouts.get(id)).toBeNull();
  });

  it('salva como rotina', async () => {
    const { repos, cb } = await setup();
    await fireEvent.press(screen.getByText('Salvar como rotina'));
    await waitFor(() => expect(cb.onRoutineCreated).toHaveBeenCalled());
    expect(await repos.routines.get(cb.onRoutineCreated.mock.calls[0][0])).not.toBeNull();
  });
});
```

`80 kg × 8` é exatamente o que `formatSetValues` produz em métrico. O nome "Treino" é o que `finishedWorkout` usa, e o cabeçalho da tela diz "Detalhe do treino", então o texto "Treino" aparece uma vez só.

Run: `npx jest src/features/history/__tests__/HistoryDetailView.test.tsx` → Expected: FAIL

- [ ] **Step 4: Linha de série**

`src/features/history/HistorySetRow.tsx`:

```tsx
import { Pressable, StyleSheet, View } from 'react-native';
import type { SetField } from '@/domain/validation';
import { visibleFields } from '@/domain/validation';
import type { TrackingType, UnitSystem, WorkoutSet } from '@/domain/types';
import { FieldCell } from '@/features/workout/components/FieldCell';
import { SetBadge } from '@/features/workout/components/SetBadge';
import { fieldLabel, formatSetValues } from '@/features/workout/set-fields';
import { AppText, IconButton } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';

export interface HistorySetRowProps {
  set: WorkoutSet;
  badge: string;
  index: number;
  exerciseName: string;
  trackingType: TrackingType;
  unit: UnitSystem;
  editing: boolean;
  onCycleType: () => void;
  onToggleComplete: () => void;
  onCommit: (field: SetField, value: number | null) => void;
}

export function HistorySetRow(props: HistorySetRowProps) {
  const { set, badge, index, exerciseName, trackingType, unit, editing } = props;
  const done = set.completedAt !== null;
  return (
    <View style={[styles.row, !done && styles.faded]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tipo da série ${index + 1} de ${exerciseName}`}
        disabled={!editing}
        onPress={props.onCycleType}
      >
        <SetBadge label={badge} setType={set.setType} />
      </Pressable>
      {editing ? (
        <View style={styles.fields}>
          {visibleFields(trackingType).map((field) => (
            <View key={field} style={styles.field}>
              <FieldCell
                field={field}
                value={set[field]}
                unit={unit}
                accessibilityLabel={`${fieldLabel(field, trackingType, unit)} da série ${index + 1} de ${exerciseName}`}
                completed={done}
                onCommit={(value) => props.onCommit(field, value)}
              />
            </View>
          ))}
          <IconButton
            icon={done ? 'checkmark-circle' : 'ellipse-outline'}
            color={done ? colors.primary : colors.textFaint}
            accessibilityLabel={`${done ? 'Desmarcar' : 'Concluir'} série ${index + 1} de ${exerciseName}`}
            onPress={props.onToggleComplete}
          />
        </View>
      ) : (
        <AppText tabular style={styles.values}>{formatSetValues(trackingType, set, unit)}</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 4, borderRadius: radii.control },
  faded: { opacity: 0.45 },
  fields: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  field: { flex: 1 },
  values: { flex: 1 },
});
```

`fieldLabel` devolve `'Reps'` para reps (e `'kg'`/`'lb'`, `'Tempo'`, `'km'`/`'mi'` para os demais), e é por isso que o teste usa `'Reps da série 1 de …'`.

- [ ] **Step 5: Tela de detalhe**

`src/features/history/HistoryDetailView.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { WorkoutSetPatch } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { byPosition } from '@/domain/types';
import type { SetField } from '@/domain/validation';
import { formatDuration, formatWeight } from '@/domain/units';
import { nextSetType, setBadges } from '@/features/workout/set-fields';
import { appNewId } from '@/services/ids';
import { AppText, Button, Card, ConfirmDialog, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { historyDateLabel } from './history-data';
import { loadHistoryDetail, saveWorkoutAsRoutine } from './history-detail';
import { HistorySetRow } from './HistorySetRow';

export interface HistoryDetailViewProps {
  workoutId: string;
  onClose: () => void;
  onDeleted: () => void;
  onRoutineCreated: (routineId: string) => void;
  /** Gerador de id (testes); padrão: expo-crypto. */
  newId?: () => string;
}

export function HistoryDetailView({ workoutId, onClose, onDeleted, onRoutineCreated, newId = appNewId }: HistoryDetailViewProps) {
  const { repos } = useData();
  const detail = useLiveQuery((r) => loadHistoryDetail(r, workoutId), [workoutId]);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState<string | null>(null);

  if (detail.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const d = detail.data;
  if (!d) {
    return <EmptyState icon="alert-circle-outline" title="Treino não encontrado" message="Ele pode ter sido excluído." actionLabel="Voltar" onAction={onClose} />;
  }
  const { workout, summary, exercises, unit } = d;

  const run = async (action: () => Promise<void>, failure: string) => {
    try {
      setMessage(null);
      await action();
    } catch {
      setMessage(failure);
    }
  };

  const commitName = () => {
    const name = nameDraft?.trim();
    setNameDraft(null);
    if (name && name !== workout.name) void run(() => repos.workouts.update(workout.id, { name }), 'Não foi possível salvar o nome.');
  };
  const commitNotes = () => {
    const notes = notesDraft;
    setNotesDraft(null);
    if (notes !== null && notes !== workout.notes) void run(() => repos.workouts.update(workout.id, { notes }), 'Não foi possível salvar as notas.');
  };

  const remove = () =>
    run(async () => {
      setBusy(true);
      await repos.workouts.delete(workout.id);
      onDeleted();
    }, 'Não foi possível excluir o treino.').finally(() => setBusy(false));

  const saveAsRoutine = () =>
    run(async () => {
      setBusy(true);
      onRoutineCreated(await saveWorkoutAsRoutine(repos, workout, newId));
    }, 'Não foi possível criar a rotina.').finally(() => setBusy(false));

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>Detalhe do treino</AppText>
      <Button label={editing ? 'Concluir' : 'Editar'} size="sm" variant={editing ? 'primary' : 'secondary'} onPress={() => setEditing((e) => !e)} />
    </View>
  );

  return (
    <ScreenContainer header={header}>
      {editing ? (
        <>
          <TextField label="Nome" accessibilityLabel="Nome do treino" value={nameDraft ?? workout.name} onChangeText={setNameDraft} onBlur={commitName} />
          <TextField label="Notas" accessibilityLabel="Notas do treino" value={notesDraft ?? workout.notes} onChangeText={setNotesDraft} onBlur={commitNotes} multiline />
        </>
      ) : (
        <View style={styles.titleBlock}>
          <AppText variant="title">{workout.name || 'Treino'}</AppText>
          <AppText tone="muted">{historyDateLabel(workout.finishedAt ?? workout.startedAt)}</AppText>
          {workout.notes !== '' && <AppText tone="muted">{workout.notes}</AppText>}
        </View>
      )}

      <View style={styles.stats}>
        <AppText tabular>{formatDuration(summary.durationS)}</AppText>
        <AppText tabular>{formatWeight(summary.volumeKg, unit)}</AppText>
        <AppText tabular>{summary.completedSets} séries</AppText>
      </View>

      {summary.exercises.filter((e) => e.records.length > 0).map((e) => (
        <Card key={`rec-${e.exerciseId}`} accentColor={colors.warmup}>
          {e.records.map((r) => (
            <View key={r.kind} style={styles.record}>
              <Ionicons name="trophy" size={14} color={colors.warmup} />
              <AppText style={styles.flex}>{`${e.name} · ${r.label}`}</AppText>
              <AppText variant="heading" tabular>{r.value}</AppText>
            </View>
          ))}
        </Card>
      ))}

      {[...workout.exercises].sort(byPosition).map((we) => {
        const exercise = exercises.get(we.exerciseId);
        const name = exercise?.name ?? 'Exercício indisponível';
        const sets = [...we.sets].sort(byPosition);
        const badges = setBadges(sets.map((s) => s.setType));
        return (
          <Card key={we.id}>
            <AppText variant="heading">{name}</AppText>
            {exercise &&
              sets.map((s, i) => (
                <HistorySetRow
                  key={s.id}
                  set={s}
                  badge={badges[i]}
                  index={i}
                  exerciseName={name}
                  trackingType={exercise.trackingType}
                  unit={unit}
                  editing={editing}
                  onCycleType={() => void run(() => repos.workouts.updateSet(s.id, { setType: nextSetType(s.setType) }), 'Não foi possível alterar a série.')}
                  onToggleComplete={() =>
                    void run(
                      () => repos.workouts.updateSet(s.id, { completedAt: s.completedAt === null ? (workout.finishedAt ?? new Date().toISOString()) : null }),
                      'Não foi possível alterar a série.',
                    )
                  }
                  onCommit={(field: SetField, value) => void run(() => repos.workouts.updateSet(s.id, { [field]: value } as WorkoutSetPatch), 'Não foi possível salvar o valor.')}
                />
              ))}
          </Card>
        );
      })}

      {message && <AppText tone="danger">{message}</AppText>}
      <Button label="Salvar como rotina" variant="secondary" icon="copy-outline" onPress={() => void saveAsRoutine()} disabled={busy} />
      <Button label="Excluir treino" variant="danger" icon="trash-outline" onPress={() => setConfirmDelete(true)} disabled={busy} />

      <ConfirmDialog
        visible={confirmDelete}
        title="Excluir treino?"
        message="O treino e todas as séries serão apagados. Isso não pode ser desfeito."
        confirmLabel="Excluir"
        destructive
        onConfirm={() => {
          setConfirmDelete(false);
          void remove();
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  titleBlock: { gap: 4 },
  stats: { flexDirection: 'row', gap: spacing.lg },
  record: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
```

Ao marcar uma série, ela recebe o `finishedAt` do treino como `completedAt`. Assim a série fica dentro do treino nas estatísticas. `IconName` é o conjunto completo do Ionicons (`src/ui/components/icon.ts`), então todos os ícones usados existem.

- [ ] **Step 6: Rota**

`app/(app)/history/[id].tsx` (substituir inteiro):

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HistoryDetailView } from '@/features/history/HistoryDetailView';
import { colors } from '@/ui/theme';

export default function HistoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/history'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <HistoryDetailView
        workoutId={id}
        onClose={close}
        onDeleted={close}
        onRoutineCreated={(routineId) => router.replace({ pathname: '/routine/[id]', params: { id: routineId } })}
      />
    </SafeAreaView>
  );
}
```

Run: `npx jest src/features/history && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 7: Commit**

```bash
git add src/features/history/history-detail.ts src/features/history/HistorySetRow.tsx src/features/history/HistoryDetailView.tsx src/features/history/__tests__/history-detail.test.ts src/features/history/__tests__/HistoryDetailView.test.tsx "app/(app)/history/[id].tsx"
git commit -m "feat(historico): detalhe do treino com edição, exclusão e salvar como rotina

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Aba Exercícios

**Goal:** Biblioteca com busca, filtro por músculo, marcação de exercícios personalizados, botão de novo exercício e toque que abre o detalhe.

**Files:**
- Create: `src/features/exercises/ExerciseLibraryView.tsx`
- Modify: `app/(app)/(tabs)/exercises.tsx` (substituir inteiro)
- Create (provisório, substituído nas Tasks 5 e 7): `app/(app)/exercise/new.tsx`, `app/(app)/exercise/[id].tsx`
- Test: `src/features/exercises/__tests__/ExerciseLibraryView.test.tsx`

**Acceptance Criteria:**
- [ ] A lista mostra o catálogo e os exercícios do usuário. Cada item tem o nome e "Músculo · Equipamento". Os personalizados têm a etiqueta "Personalizado".
- [ ] A busca ignora acentos e caixa. Os chips de músculo filtram, e "Todos" limpa o filtro.
- [ ] Tocar num item chama `onOpen(id)`. "Novo exercício" chama `onCreate()`.
- [ ] Sem resultados, aparece "Nenhum exercício encontrado".

**Verify:** `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/exercises/__tests__/ExerciseLibraryView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseLibraryView } from '@/features/exercises/ExerciseLibraryView';
import { renderWithData, testRepos } from '@/testing/render';

describe('ExerciseLibraryView', () => {
  it('lista, busca, filtra e abre', async () => {
    const repos = testRepos();
    await repos.exercises.create({ name: 'Elevação lateral (cabo)', trackingType: 'weight_reps', primaryMuscle: 'ombros', secondaryMuscles: [], equipment: 'polia' });
    const cb = { onOpen: jest.fn(), onCreate: jest.fn() };
    await renderWithData(<ExerciseLibraryView {...cb} />, { repos });

    expect(await screen.findByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.getByText('Personalizado')).toBeTruthy();
    expect(screen.getByText('Peito · Barra')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Buscar exercício'), 'ELEVACAO');
    await waitFor(() => expect(screen.queryByText('Supino reto (barra)')).toBeNull());
    expect(screen.getByText('Elevação lateral (cabo)')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Buscar exercício'), '');
    await fireEvent.press(screen.getByText('Costas'));
    await waitFor(() => expect(screen.queryByText('Supino reto (barra)')).toBeNull());
    expect(screen.getByText('Barra fixa')).toBeTruthy();
    await fireEvent.press(screen.getByText('Todos'));
    await screen.findByText('Supino reto (barra)');

    await fireEvent.press(screen.getByLabelText('Abrir Supino reto (barra)'));
    expect(cb.onOpen).toHaveBeenCalledWith(BENCH_ID);
    await fireEvent.press(screen.getByText('Novo exercício'));
    expect(cb.onCreate).toHaveBeenCalled();
  });

  it('sem resultados', async () => {
    await renderWithData(<ExerciseLibraryView onOpen={jest.fn()} onCreate={jest.fn()} />);
    await screen.findByText('Supino reto (barra)');
    await fireEvent.changeText(screen.getByLabelText('Buscar exercício'), 'zzz');
    expect(await screen.findByText('Nenhum exercício encontrado')).toBeTruthy();
  });
});
```

Os textos "Peito", "Barra" e "Costas" vêm de `labels.ts` (`MUSCLE_LABELS` e `EQUIPMENT_LABELS`).

Run: `npx jest src/features/exercises/__tests__/ExerciseLibraryView.test.tsx` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/exercises/ExerciseLibraryView.tsx`:

```tsx
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AppText, Button, Chip, EmptyState, ScreenContainer, TextField } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { equipmentLabel, MUSCLE_FILTERS, muscleLabel } from './labels';

export interface ExerciseLibraryViewProps {
  onOpen: (exerciseId: string) => void;
  onCreate: () => void;
}

export function ExerciseLibraryView({ onOpen, onCreate }: ExerciseLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const list = useLiveQuery((r) => r.exercises.list({ query, primaryMuscle: muscle ?? undefined }), [query, muscle]);

  const header = (
    <View style={styles.header}>
      <TextField accessibilityLabel="Buscar exercício" placeholder="Buscar exercício" value={query} onChangeText={setQuery} autoCorrect={false} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label="Todos" selected={muscle === null} onPress={() => setMuscle(null)} />
        {MUSCLE_FILTERS.map((m) => (
          <Chip key={m} label={muscleLabel(m)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <ScreenContainer header={header} footer={<View style={styles.footer}><Button label="Novo exercício" icon="add" onPress={onCreate} fullWidth /></View>}>
      {list.data === undefined ? (
        <ActivityIndicator color={colors.primary} />
      ) : list.data.length === 0 ? (
        <EmptyState icon="search-outline" title="Nenhum exercício encontrado" message="Tente outra busca ou crie um exercício." />
      ) : (
        list.data.map((e) => (
          <Pressable
            key={e.id}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${e.name}`}
            onPress={() => onOpen(e.id)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <AppText variant="heading">{e.name}</AppText>
              <AppText tone="muted">{`${muscleLabel(e.primaryMuscle)} · ${equipmentLabel(e.equipment)}`}</AppText>
            </View>
            {e.userId !== null && (
              <View style={styles.tag}>
                <AppText variant="caption" tone="primary">Personalizado</AppText>
              </View>
            )}
          </Pressable>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, padding: spacing.lg, paddingBottom: 0 },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs },
  footer: { padding: spacing.lg },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.lg },
  pressed: { opacity: 0.85 },
  flex: { flex: 1, gap: 2 },
  tag: { backgroundColor: colors.primarySoft, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
});
```

A etiqueta usa `variant="caption"`, que é caixa alta. Se o teste `getByText('Personalizado')` falhar por causa do `textTransform`, saiba que o texto no nó continua "Personalizado". O RNTL compara com o filho de texto, não com o estilo, então a asserção vale.

- [ ] **Step 3: Rotas**

`app/(app)/(tabs)/exercises.tsx` (substituir inteiro):

```tsx
import { useRouter } from 'expo-router';
import { ExerciseLibraryView } from '@/features/exercises/ExerciseLibraryView';

export default function ExercisesTab() {
  const router = useRouter();
  return (
    <ExerciseLibraryView
      onOpen={(id) => router.push({ pathname: '/exercise/[id]', params: { id } })}
      onCreate={() => router.push('/exercise/new')}
    />
  );
}
```

`app/(app)/exercise/new.tsx` e `app/(app)/exercise/[id].tsx` (provisórios, o mesmo conteúdo nos dois):

```tsx
import { EmptyState } from '@/ui/components';
export default function Placeholder() {
  return <EmptyState icon="barbell-outline" title="Em construção" />;
}
```

Run: `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/features/exercises/ExerciseLibraryView.tsx src/features/exercises/__tests__/ExerciseLibraryView.test.tsx "app/(app)/(tabs)/exercises.tsx" "app/(app)/exercise/new.tsx" "app/(app)/exercise/[id].tsx"
git commit -m "feat(exercicios): aba Exercícios com busca, filtro e personalizados

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Exercício personalizado

**Goal:** Formulário para criar um exercício personalizado, validado e sem nomes duplicados.

**Files:**
- Create: `src/features/exercises/exercise-form.ts`, `src/features/exercises/NewExerciseView.tsx`
- Modify: `app/(app)/exercise/new.tsx` (substituir inteiro)
- Test: `src/features/exercises/__tests__/exercise-form.test.ts`, `src/features/exercises/__tests__/NewExerciseView.test.tsx`

**Acceptance Criteria:**
- [ ] `validateExerciseForm` exige um nome não vazio de até 80 caracteres, o tipo, o músculo principal e o equipamento. Rejeita um nome igual, ignorando acentos e caixa, ao de um exercício visível que não esteja arquivado.
- [ ] O formulário tem nome, tipo (chips com `TRACKING_LABELS`), músculo principal (chips), músculos secundários (multisseleção, sem repetir o principal) e equipamento (chips).
- [ ] "Criar" grava com `exercises.create` e chama `onCreated(id)`. Com erros, mostra as mensagens e não grava.

**Verify:** `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/exercises/__tests__/exercise-form.test.ts`:

```ts
import { emptyExerciseForm, validateExerciseForm } from '@/features/exercises/exercise-form';

const existing = [{ name: 'Supino reto (barra)' }, { name: 'Elevação lateral' }];

describe('validateExerciseForm', () => {
  it('exige campos', () => {
    expect(validateExerciseForm(emptyExerciseForm(), existing)).toEqual({
      name: 'Dê um nome', trackingType: 'Escolha o tipo', primaryMuscle: 'Escolha o músculo', equipment: 'Escolha o equipamento',
    });
  });

  it('rejeita nome duplicado ignorando acentos e caixa', () => {
    const form = { ...emptyExerciseForm(), name: '  ELEVACAO lateral ', trackingType: 'weight_reps' as const, primaryMuscle: 'ombros', equipment: 'halteres' };
    expect(validateExerciseForm(form, existing)).toEqual({ name: 'Já existe um exercício com esse nome' });
  });

  it('aceita formulário completo', () => {
    const form = { ...emptyExerciseForm(), name: 'Remada Pendlay', trackingType: 'weight_reps' as const, primaryMuscle: 'costas', equipment: 'barra' };
    expect(validateExerciseForm(form, existing)).toEqual({});
  });

  it('limita o tamanho do nome', () => {
    const form = { ...emptyExerciseForm(), name: 'x'.repeat(81), trackingType: 'duration' as const, primaryMuscle: 'abdomen', equipment: 'nenhum' };
    expect(validateExerciseForm(form, existing).name).toBe('Use até 80 caracteres');
  });
});
```

`src/features/exercises/__tests__/NewExerciseView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { renderWithData, testRepos } from '@/testing/render';

describe('NewExerciseView', () => {
  it('mostra erros e não grava', async () => {
    const repos = testRepos();
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    await fireEvent.press(await screen.findByText('Criar'));
    expect(await screen.findByText('Dê um nome')).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('cria e devolve o id', async () => {
    const repos = testRepos();
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    await fireEvent.changeText(await screen.findByLabelText('Nome do exercício'), 'Remada Pendlay');
    await fireEvent.press(screen.getByLabelText('Tipo: Peso e repetições'));
    await fireEvent.press(screen.getByLabelText('Músculo principal: Costas'));
    await fireEvent.press(screen.getByLabelText('Músculo secundário: Bíceps'));
    await fireEvent.press(screen.getByLabelText('Equipamento: Barra'));
    await fireEvent.press(screen.getByText('Criar'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const created = await repos.exercises.get(onCreated.mock.calls[0][0]);
    expect(created).toMatchObject({ name: 'Remada Pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra' });
  });
});
```

`'Peso e repetições'` é o texto de `TRACKING_LABELS.weight_reps` em `labels.ts`.

Run: `npx jest src/features/exercises` → Expected: FAIL nos dois arquivos novos

- [ ] **Step 2: Validação**

`src/features/exercises/exercise-form.ts`:

```ts
import { normalizeSearch } from '@/domain/text';
import type { TrackingType } from '@/domain/types';

export interface ExerciseForm {
  name: string;
  trackingType: TrackingType | null;
  primaryMuscle: string | null;
  secondaryMuscles: string[];
  equipment: string | null;
}

export type ExerciseFormErrors = Partial<Record<'name' | 'trackingType' | 'primaryMuscle' | 'equipment', string>>;

export const emptyExerciseForm = (): ExerciseForm => ({ name: '', trackingType: null, primaryMuscle: null, secondaryMuscles: [], equipment: null });

/** `existing`: exercícios visíveis e não arquivados (catálogo + do usuário). */
export function validateExerciseForm(form: ExerciseForm, existing: { name: string }[]): ExerciseFormErrors {
  const errors: ExerciseFormErrors = {};
  const name = form.name.trim();
  if (name === '') errors.name = 'Dê um nome';
  else if (name.length > 80) errors.name = 'Use até 80 caracteres';
  else if (existing.some((e) => normalizeSearch(e.name) === normalizeSearch(name))) errors.name = 'Já existe um exercício com esse nome';
  if (!form.trackingType) errors.trackingType = 'Escolha o tipo';
  if (!form.primaryMuscle) errors.primaryMuscle = 'Escolha o músculo';
  if (!form.equipment) errors.equipment = 'Escolha o equipamento';
  return errors;
}
```

- [ ] **Step 3: Tela**

`src/features/exercises/NewExerciseView.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { TrackingType } from '@/domain/types';
import { AppText, Button, Chip, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';
import { emptyExerciseForm, validateExerciseForm, type ExerciseFormErrors } from './exercise-form';
import { EQUIPMENT_LABELS, MUSCLE_FILTERS, muscleLabel, TRACKING_LABELS } from './labels';

export interface NewExerciseViewProps {
  onCreated: (exerciseId: string) => void;
  onCancel: () => void;
}

export function NewExerciseView({ onCreated, onCancel }: NewExerciseViewProps) {
  const { repos } = useData();
  const [form, setForm] = useState(emptyExerciseForm);
  const [errors, setErrors] = useState<ExerciseFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const toggleSecondary = (m: string) =>
    setForm((f) => ({ ...f, secondaryMuscles: f.secondaryMuscles.includes(m) ? f.secondaryMuscles.filter((x) => x !== m) : [...f.secondaryMuscles, m] }));

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const found = validateExerciseForm(form, await repos.exercises.list());
      setErrors(found);
      if (Object.keys(found).length > 0) return;
      const created = await repos.exercises.create({
        name: form.name.trim(),
        trackingType: form.trackingType as TrackingType,
        primaryMuscle: form.primaryMuscle as string,
        secondaryMuscles: form.secondaryMuscles.filter((m) => m !== form.primaryMuscle),
        equipment: form.equipment as string,
      });
      onCreated(created.id);
    } catch {
      setFailure('Não foi possível criar o exercício.');
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="close" accessibilityLabel="Cancelar" onPress={onCancel} />
      <AppText variant="heading">Novo exercício</AppText>
    </View>
  );

  return (
    <ScreenContainer header={header} footer={<View style={styles.footer}><Button label="Criar" onPress={() => void create()} loading={busy} fullWidth /></View>}>
      <TextField label="Nome" accessibilityLabel="Nome do exercício" value={form.name} onChangeText={(name) => setForm((f) => ({ ...f, name }))} error={errors.name} />

      <Section title="Tipo" error={errors.trackingType}>
        {(Object.keys(TRACKING_LABELS) as TrackingType[]).map((t) => (
          <Chip key={t} label={TRACKING_LABELS[t]} accessibilityLabel={`Tipo: ${TRACKING_LABELS[t]}`} selected={form.trackingType === t} onPress={() => setForm((f) => ({ ...f, trackingType: t }))} />
        ))}
      </Section>

      <Section title="Músculo principal" error={errors.primaryMuscle}>
        {MUSCLE_FILTERS.map((m) => (
          <Chip key={m} label={muscleLabel(m)} accessibilityLabel={`Músculo principal: ${muscleLabel(m)}`} selected={form.primaryMuscle === m} onPress={() => setForm((f) => ({ ...f, primaryMuscle: m }))} />
        ))}
      </Section>

      <Section title="Músculos secundários (opcional)">
        {MUSCLE_FILTERS.filter((m) => m !== form.primaryMuscle).map((m) => (
          <Chip key={m} label={muscleLabel(m)} accessibilityLabel={`Músculo secundário: ${muscleLabel(m)}`} selected={form.secondaryMuscles.includes(m)} onPress={() => toggleSecondary(m)} />
        ))}
      </Section>

      <Section title="Equipamento" error={errors.equipment}>
        {Object.entries(EQUIPMENT_LABELS).map(([key, label]) => (
          <Chip key={key} label={label} accessibilityLabel={`Equipamento: ${label}`} selected={form.equipment === key} onPress={() => setForm((f) => ({ ...f, equipment: key }))} />
        ))}
      </Section>

      {failure && <AppText tone="danger">{failure}</AppText>}
    </ScreenContainer>
  );
}

function Section({ title, error, children }: { title: string; error?: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="caption" tone="muted">{title}</AppText>
      <View style={styles.chips}>{children}</View>
      {error && <AppText tone="danger">{error}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  footer: { padding: spacing.lg },
  section: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
```

O `Chip` atual usa `accessibilityLabel={label}` fixo. Acrescente a prop opcional `accessibilityLabel?: string` em `ChipProps` (`src/ui/components/Chip.tsx`) e passe `accessibilityLabel={accessibilityLabel ?? label}` ao `Pressable`. O `accessibilityState={{ selected }}` já existe. Adicione o arquivo ao commit. Importe o tipo `ReactNode` de `react` no lugar de `React.ReactNode`, se o projeto não usar o namespace global.

- [ ] **Step 4: Rota**

`app/(app)/exercise/new.tsx` (substituir inteiro):

```tsx
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { colors } from '@/ui/theme';

export default function NewExerciseScreen() {
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <NewExerciseView onCancel={close} onCreated={(id) => router.replace({ pathname: '/exercise/[id]', params: { id } })} />
    </SafeAreaView>
  );
}
```

Run: `npx jest src/features/exercises src/ui && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/features/exercises/exercise-form.ts src/features/exercises/NewExerciseView.tsx src/features/exercises/__tests__/exercise-form.test.ts src/features/exercises/__tests__/NewExerciseView.test.tsx src/ui/components/Chip.tsx "app/(app)/exercise/new.tsx"
git commit -m "feat(exercicios): criar exercício personalizado com validação

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Gráfico de linha

**Goal:** Componente `LineChart`, desenhado com `react-native-svg`. Mostra pontos ligados, valores mínimo e máximo no eixo, e um aviso quando há poucos dados.

**Files:**
- Create: `src/ui/components/LineChart.tsx`
- Modify: `src/ui/components/index.ts` (exportar), `package.json`, `package-lock.json`
- Test: `src/ui/components/__tests__/LineChart.test.tsx`

**Acceptance Criteria:**
- [ ] `react-native-svg` instalado com `npx expo install react-native-svg`.
- [ ] Com menos de 2 pontos, mostra "Treine mais vezes para ver o gráfico" e o último valor formatado, se existir.
- [ ] Com 2 pontos ou mais, desenha uma polilinha e um círculo por ponto, e mostra o maior e o menor valor formatados com `formatValue`.
- [ ] A largura é medida com `onLayout`. Antes da medição não desenha nada, mas o container ocupa a altura informada.

**Verify:** `npx jest src/ui && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Instalar**

```bash
npx expo install react-native-svg
```

- [ ] **Step 2: Teste (falha)**

`src/ui/components/__tests__/LineChart.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { LineChart } from '@/ui/components/LineChart';

const fmt = (v: number) => `${v} kg`;

describe('LineChart', () => {
  it('avisa com poucos dados', async () => {
    await render(<LineChart values={[80]} formatValue={fmt} />);
    expect(screen.getByText('Treine mais vezes para ver o gráfico')).toBeTruthy();
    expect(screen.getByText('80 kg')).toBeTruthy();
  });

  it('desenha pontos e mostra mínimo e máximo', async () => {
    await render(<LineChart values={[80, 85, 82.5]} formatValue={fmt} />);
    await fireEvent(screen.getByTestId('line-chart'), 'layout', { nativeEvent: { layout: { width: 300, height: 160, x: 0, y: 0 } } });
    expect(screen.getByText('85 kg')).toBeTruthy();
    expect(screen.getByText('80 kg')).toBeTruthy();
    expect(screen.getAllByTestId('line-chart-point')).toHaveLength(3);
  });
});
```

Run: `npx jest src/ui/components/__tests__/LineChart.test.tsx` → Expected: FAIL

- [ ] **Step 3: Implementar**

`src/ui/components/LineChart.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';
import { colors, spacing } from '../theme';
import { AppText } from './AppText';

export interface LineChartProps {
  /** Um valor por treino, do mais antigo ao mais recente. */
  values: number[];
  formatValue: (value: number) => string;
  height?: number;
}

const PAD = 12;

export function LineChart({ values, formatValue, height = 160 }: LineChartProps) {
  const [width, setWidth] = useState(0);

  if (values.length < 2) {
    return (
      <View style={[styles.empty, { height }]}>
        {values.length === 1 && <AppText variant="title" tabular>{formatValue(values[0])}</AppText>}
        <AppText tone="muted" center>Treine mais vezes para ver o gráfico</AppText>
      </View>
    );
  }

  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const innerW = Math.max(0, width - PAD * 2);
  const innerH = height - PAD * 2;
  const points = values.map((v, i) => ({
    x: PAD + (values.length === 1 ? innerW / 2 : (innerW * i) / (values.length - 1)),
    y: PAD + innerH - ((v - min) / span) * innerH,
  }));

  return (
    <View style={styles.root}>
      <View style={styles.axis}>
        <AppText variant="label" tone="muted" tabular>{formatValue(max)}</AppText>
        <AppText variant="label" tone="muted" tabular>{formatValue(min)}</AppText>
      </View>
      <View testID="line-chart" style={[styles.plot, { height }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={height}>
            <Line x1={PAD} y1={PAD} x2={width - PAD} y2={PAD} stroke={colors.surfaceAlt} strokeWidth={1} />
            <Line x1={PAD} y1={height - PAD} x2={width - PAD} y2={height - PAD} stroke={colors.surfaceAlt} strokeWidth={1} />
            <Polyline points={points.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke={colors.primary} strokeWidth={2.5} />
            {points.map((p, i) => (
              <Circle key={i} testID="line-chart-point" cx={p.x} cy={p.y} r={i === points.length - 1 ? 5 : 3.5} fill={colors.primary} />
            ))}
          </Svg>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', gap: spacing.sm },
  axis: { justifyContent: 'space-between', paddingVertical: 4 },
  plot: { flex: 1 },
  empty: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
```

Em `src/ui/components/index.ts`, acrescente:

```ts
export { LineChart, type LineChartProps } from './LineChart';
```

Se o Jest não renderizar `react-native-svg`, por exemplo com erro de módulo nativo, adicione `react-native-svg` ao padrão `transformIgnorePatterns` do jest em `package.json`. Se o erro persistir, crie `src/testing/__mocks__/react-native-svg.tsx` mapeando cada componente para uma `View` com as mesmas props e aponte `moduleNameMapper` para ele. Prefira a primeira opção e registre a escolha.

Run: `npx jest src/ui && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/ui/components/LineChart.tsx src/ui/components/index.ts src/ui/components/__tests__/LineChart.test.tsx package.json package-lock.json
git commit -m "feat(ui): gráfico de linha com react-native-svg

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Se `jest` ou um mock tiverem sido alterados, inclua os arquivos no `git add`.

---

### Task 7: Detalhe do exercício

**Goal:** Tela do exercício com gráfico de progresso (métrica escolhida em chips), recordes de todos os tempos, histórico das últimas sessões e arquivamento quando o exercício é do usuário.

**Files:**
- Create: `src/features/exercises/exercise-detail.ts`, `src/features/exercises/ExerciseDetailView.tsx`
- Modify: `app/(app)/exercise/[id].tsx` (substituir inteiro)
- Test: `src/features/exercises/__tests__/exercise-detail.test.ts`, `src/features/exercises/__tests__/ExerciseDetailView.test.tsx`

**Acceptance Criteria:**
- [ ] `loadExerciseDetail(repos, id)` devolve o exercício, a unidade, os registros (`stats.completedSets`), as linhas de recorde (`computeRecords` com `recordLabel`/`formatRecordValue`) e as sessões. As sessões vêm da mais recente para a mais antiga, no máximo 10, com a data e o texto das séries de cada treino. Para um id desconhecido, devolve `null`.
- [ ] A tela mostra o nome, "Músculo · Equipamento · Tipo", os chips de métrica (`progressMetricsFor`) e o `LineChart` com `progressSeries`, cujos valores aparecem formatados na unidade do perfil.
- [ ] Recordes: "Ainda sem recordes" quando não houver.
- [ ] "Arquivar exercício" aparece só para exercícios do usuário. Pede confirmação, arquiva e chama `onClose`.

**Verify:** `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/exercises/__tests__/exercise-detail.test.ts`:

```ts
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { loadExerciseDetail } from '@/features/exercises/exercise-detail';
import { testRepos } from '@/testing/render';

describe('loadExerciseDetail', () => {
  it('recordes, sessões e registros', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [
      { weightKg: 40, reps: 10, done: true, setType: 'warmup' },
      { weightKg: 85, reps: 5, done: true },
    ]);
    const d = await loadExerciseDetail(repos, BENCH_ID);
    expect(d?.exercise.name).toBe('Supino reto (barra)');
    expect(d?.records.map((r) => r.label)).toEqual(['Maior carga', 'Maior 1RM estimado', 'Maior volume numa série']);
    expect(d?.records[0].value).toBe('85 kg');
    expect(d?.sessions.map((s) => s.finishedAt)).toEqual(['2026-11-27T10:00:00.000Z', '2026-11-20T10:00:00.000Z']);
    expect(d?.sessions[0].sets).toHaveLength(2);
    expect(d?.completed).toHaveLength(3);
  });

  it('desconhecido devolve null', async () => {
    expect(await loadExerciseDetail(testRepos(), 'nao-existe')).toBeNull();
  });
});
```

`src/features/exercises/__tests__/ExerciseDetailView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { renderWithData, testRepos } from '@/testing/render';

describe('ExerciseDetailView', () => {
  it('mostra recordes, métricas e sessões', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 5, done: true }]);
    await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} />, { repos });
    expect(await screen.findByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.getAllByText('Maior carga')).toHaveLength(2);
    expect(screen.getByText('1RM estimado')).toBeTruthy();
    await fireEvent.press(screen.getByText('Volume'));
    expect(screen.getByText('Últimas sessões')).toBeTruthy();
    expect(screen.queryByText('Arquivar exercício')).toBeNull();
  });

  it('arquiva exercício do usuário com confirmação', async () => {
    const repos = testRepos();
    const own = await repos.exercises.create({ name: 'Meu exercício', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum' });
    const onClose = jest.fn();
    await renderWithData(<ExerciseDetailView exerciseId={own.id} onClose={onClose} />, { repos });
    expect(await screen.findByText('Ainda sem recordes')).toBeTruthy();
    await fireEvent.press(screen.getByText('Arquivar exercício'));
    await fireEvent.press(screen.getByText('Arquivar'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await repos.exercises.list()).some((e) => e.id === own.id)).toBe(false);
  });
});
```

`'nenhum'` existe em `EQUIPMENT_LABELS` ("Nenhum").

Run: `npx jest src/features/exercises` → Expected: FAIL nos arquivos novos

- [ ] **Step 2: Carga**

`src/features/exercises/exercise-detail.ts`:

```ts
import type { Repos } from '@/data/repositories/types';
import { computeRecords, recordKindsFor } from '@/domain/records';
import type { CompletedSetRecord, Exercise, UnitSystem, WorkoutSet } from '@/domain/types';
import { formatRecordValue, recordLabel, type RecordLine } from '@/features/workout/summary';

export interface ExerciseSession {
  workoutId: string;
  finishedAt: string;
  sets: WorkoutSet[];
}

export interface ExerciseDetail {
  exercise: Exercise;
  unit: UnitSystem;
  completed: CompletedSetRecord[];
  records: RecordLine[];
  sessions: ExerciseSession[];
}

export const MAX_SESSIONS = 10;

export async function loadExerciseDetail(repos: Repos, exerciseId: string): Promise<ExerciseDetail | null> {
  const exercise = await repos.exercises.get(exerciseId);
  if (!exercise) return null;
  const [profile, completed] = await Promise.all([repos.profile.get(), repos.stats.completedSets(exerciseId)]);
  const values = computeRecords(exercise.trackingType, completed.map((r) => r.set));
  const records = recordKindsFor(exercise.trackingType)
    .filter((kind) => values[kind] !== undefined)
    .map((kind) => ({ kind, label: recordLabel(kind, exercise.trackingType), value: formatRecordValue(kind, values[kind] as number, profile.unitSystem) }));

  const byWorkout = new Map<string, ExerciseSession>();
  for (const r of completed) {
    const s = byWorkout.get(r.workoutId) ?? { workoutId: r.workoutId, finishedAt: r.finishedAt, sets: [] };
    s.sets.push(r.set);
    byWorkout.set(r.workoutId, s);
  }
  const sessions = [...byWorkout.values()].reverse().slice(0, MAX_SESSIONS);
  return { exercise, unit: profile.unitSystem, completed, records, sessions };
}
```

`recordKindsFor` já é exportado por `src/domain/records.ts`.

- [ ] **Step 3: Tela**

`src/features/exercises/ExerciseDetailView.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import { PROGRESS_LABELS, progressMetricsFor, progressSeries, type ProgressMetric } from '@/domain/progress';
import type { UnitSystem } from '@/domain/types';
import { formatDistance, formatDuration, formatNumber, formatWeight } from '@/domain/units';
import { historyDateLabel } from '@/features/history/history-data';
import { formatSetValues } from '@/features/workout/set-fields';
import { AppText, Button, Card, Chip, ConfirmDialog, EmptyState, IconButton, LineChart, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { loadExerciseDetail } from './exercise-detail';
import { equipmentLabel, muscleLabel, TRACKING_LABELS } from './labels';

export interface ExerciseDetailViewProps {
  exerciseId: string;
  onClose: () => void;
}

function formatMetric(metric: ProgressMetric, value: number, unit: UnitSystem): string {
  switch (metric) {
    case 'e1rm':
    case 'max_weight':
    case 'volume':
      return formatWeight(value, unit);
    case 'max_reps':
      return `${formatNumber(value, 0)} reps`;
    case 'max_duration':
      return formatDuration(value);
    case 'max_distance':
      return formatDistance(value, unit);
    case 'best_pace':
      return unit === 'metric' ? `${formatDuration(value)} /km` : `${formatDuration(value * 1.609344)} /mi`;
  }
}

export function ExerciseDetailView({ exerciseId, onClose }: ExerciseDetailViewProps) {
  const { repos } = useData();
  const detail = useLiveQuery((r) => loadExerciseDetail(r, exerciseId), [exerciseId]);
  const [metric, setMetric] = useState<ProgressMetric | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  if (detail.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const d = detail.data;
  if (!d) {
    return <EmptyState icon="alert-circle-outline" title="Exercício não encontrado" actionLabel="Voltar" onAction={onClose} />;
  }
  const { exercise, unit } = d;
  const metrics = progressMetricsFor(exercise.trackingType);
  const current = metric && metrics.includes(metric) ? metric : metrics[0];
  const series = progressSeries(exercise.trackingType, current, d.completed);

  const archive = async () => {
    try {
      await repos.exercises.archive(exercise.id);
      onClose();
    } catch {
      setFailure('Não foi possível arquivar o exercício.');
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex} numberOfLines={1}>{exercise.name}</AppText>
    </View>
  );

  return (
    <ScreenContainer header={header}>
      <View style={styles.titleBlock}>
        <AppText variant="title">{exercise.name}</AppText>
        <AppText tone="muted">{`${muscleLabel(exercise.primaryMuscle)} · ${equipmentLabel(exercise.equipment)} · ${TRACKING_LABELS[exercise.trackingType]}`}</AppText>
      </View>

      <Card>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {metrics.map((m) => (
            <Chip key={m} label={PROGRESS_LABELS[m]} selected={m === current} onPress={() => setMetric(m)} />
          ))}
        </ScrollView>
        <LineChart values={series.map((p) => p.value)} formatValue={(v) => formatMetric(current, v, unit)} />
      </Card>

      <AppText variant="caption" tone="muted">Recordes</AppText>
      <Card>
        {d.records.length === 0 ? (
          <AppText tone="muted">Ainda sem recordes</AppText>
        ) : (
          d.records.map((r) => (
            <View key={r.kind} style={styles.record}>
              <Ionicons name="trophy-outline" size={16} color={colors.warmup} />
              <AppText style={styles.flex}>{r.label}</AppText>
              <AppText variant="heading" tabular>{r.value}</AppText>
            </View>
          ))
        )}
      </Card>

      <AppText variant="caption" tone="muted">Últimas sessões</AppText>
      {d.sessions.length === 0 ? (
        <Card>
          <AppText tone="muted">Nenhuma série registrada ainda.</AppText>
        </Card>
      ) : (
        d.sessions.map((s) => (
          <Card key={s.workoutId}>
            <AppText variant="heading">{historyDateLabel(s.finishedAt)}</AppText>
            {s.sets.map((set) => (
              <AppText key={set.id} tone={set.setType === 'warmup' ? 'muted' : 'default'} tabular>
                {formatSetValues(exercise.trackingType, set, unit)}
              </AppText>
            ))}
          </Card>
        ))
      )}

      {failure && <AppText tone="danger">{failure}</AppText>}
      {exercise.userId !== null && exercise.archivedAt === null && (
        <Button label="Arquivar exercício" variant="danger" icon="archive-outline" onPress={() => setConfirmArchive(true)} />
      )}

      <ConfirmDialog
        visible={confirmArchive}
        title="Arquivar exercício?"
        message="Ele some da lista e do seletor. O histórico dos treinos é mantido."
        confirmLabel="Arquivar"
        destructive
        onConfirm={() => {
          setConfirmArchive(false);
          void archive();
        }}
        onCancel={() => setConfirmArchive(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  titleBlock: { gap: 4 },
  chips: { gap: spacing.sm },
  record: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
```

O teste "mostra recordes" usa os chips `'1RM estimado'` e `'Volume'`, que vêm de `PROGRESS_LABELS`. "Maior carga" aparece duas vezes: no chip da métrica e na linha do recorde.

- [ ] **Step 4: Rota**

`app/(app)/exercise/[id].tsx` (substituir inteiro):

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { colors } from '@/ui/theme';

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <ExerciseDetailView exerciseId={id} onClose={close} />
    </SafeAreaView>
  );
}
```

Run: `npx jest src/features/exercises && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 5: Commit**

```bash
git add src/features/exercises/exercise-detail.ts src/features/exercises/ExerciseDetailView.tsx src/features/exercises/__tests__/exercise-detail.test.ts src/features/exercises/__tests__/ExerciseDetailView.test.tsx "app/(app)/exercise/[id].tsx"
git commit -m "feat(exercicios): detalhe com gráfico de progresso, recordes e sessões

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```


---

### Task 8: Preferências do Perfil

**Goal:** No Perfil, escolher a unidade (kg/lb) e o descanso padrão. A mudança vale na hora para todas as telas.

**Files:**
- Create: `src/features/profile/PreferencesCard.tsx`
- Modify: `app/(app)/(tabs)/profile.tsx` (renderizar o card logo abaixo do campo Nome)
- Test: `src/features/profile/__tests__/PreferencesCard.test.tsx`

**Acceptance Criteria:**
- [ ] Os chips "Quilos (kg)" e "Libras (lb)" refletem `profile.unitSystem`, e o toque grava com `profile.update({ unitSystem })`.
- [ ] Os chips de descanso padrão (1:00, 1:30, 2:00, 2:30, 3:00, 4:00) refletem `defaultRestSeconds`, e o toque grava.
- [ ] Uma falha ao gravar mostra "Não foi possível salvar a preferência.".

**Verify:** `npx jest src/features/profile && npx expo customize tsconfig.json && npx tsc --noEmit` → PASS / sem erros

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/features/profile/__tests__/PreferencesCard.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { PreferencesCard } from '@/features/profile/PreferencesCard';
import { renderWithData, testRepos } from '@/testing/render';

describe('PreferencesCard', () => {
  it('altera unidade e descanso padrão', async () => {
    const repos = testRepos();
    await renderWithData(<PreferencesCard />, { repos });
    await fireEvent.press(await screen.findByLabelText('Unidade: Libras (lb)'));
    await fireEvent.press(screen.getByLabelText('Descanso padrão: 2:00'));
    await waitFor(async () => expect(await repos.profile.get()).toMatchObject({ unitSystem: 'imperial', defaultRestSeconds: 120 }));
    await waitFor(() => expect(screen.getByLabelText('Unidade: Libras (lb)').props.accessibilityState?.selected).toBe(true));
  });

  it('mostra erro se falhar', async () => {
    const repos = testRepos();
    jest.spyOn(repos.profile, 'update').mockRejectedValueOnce(new Error('x'));
    await renderWithData(<PreferencesCard />, { repos });
    await fireEvent.press(await screen.findByLabelText('Unidade: Libras (lb)'));
    expect(await screen.findByText('Não foi possível salvar a preferência.')).toBeTruthy();
  });
});
```

A segunda asserção do primeiro teste usa o `accessibilityState={{ selected }}` que o `Chip` já expõe.

Run: `npx jest src/features/profile` → Expected: FAIL

- [ ] **Step 2: Implementar**

`src/features/profile/PreferencesCard.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { Profile } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { formatDuration } from '@/domain/units';
import { AppText, Card, Chip } from '@/ui/components';
import { spacing } from '@/ui/theme';

const UNITS: { value: Profile['unitSystem']; label: string }[] = [
  { value: 'metric', label: 'Quilos (kg)' },
  { value: 'imperial', label: 'Libras (lb)' },
];
export const DEFAULT_REST_OPTIONS = [60, 90, 120, 150, 180, 240];

export function PreferencesCard() {
  const { repos } = useData();
  const profile = useLiveQuery((r) => r.profile.get(), []);
  const [failure, setFailure] = useState<string | null>(null);

  const save = async (patch: Partial<Profile>) => {
    setFailure(null);
    try {
      await repos.profile.update(patch);
    } catch {
      setFailure('Não foi possível salvar a preferência.');
    }
  };

  const p = profile.data;
  return (
    <Card>
      <AppText variant="caption" tone="muted">Unidade de peso</AppText>
      <View style={styles.chips}>
        {UNITS.map((u) => (
          <Chip key={u.value} label={u.label} accessibilityLabel={`Unidade: ${u.label}`} selected={p?.unitSystem === u.value} onPress={() => void save({ unitSystem: u.value })} />
        ))}
      </View>
      <AppText variant="caption" tone="muted">Descanso padrão</AppText>
      <View style={styles.chips}>
        {DEFAULT_REST_OPTIONS.map((s) => (
          <Chip key={s} label={formatDuration(s)} accessibilityLabel={`Descanso padrão: ${formatDuration(s)}`} selected={p?.defaultRestSeconds === s} onPress={() => void save({ defaultRestSeconds: s })} />
        ))}
      </View>
      {failure && <AppText tone="danger">{failure}</AppText>}
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
```

O `Chip` recebe `accessibilityLabel` na Task 5. Se esta task rodar antes, acrescente a prop agora, como descrito lá.

- [ ] **Step 3: Incluir no Perfil**

Em `app/(app)/(tabs)/profile.tsx`, importe `import { PreferencesCard } from '@/features/profile/PreferencesCard';` e renderize `<PreferencesCard />` logo depois do `TextInput` do nome, antes da mensagem e do botão Sair. Não altere o resto da tela.

Run: `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, sem erros

- [ ] **Step 4: Commit**

```bash
git add src/features/profile/PreferencesCard.tsx src/features/profile/__tests__/PreferencesCard.test.tsx "app/(app)/(tabs)/profile.tsx"
git commit -m "feat(perfil): preferências de unidade e descanso padrão

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

Inclua `src/ui/components/Chip.tsx` no `git add` se ele tiver sido alterado.

---

### Task 9: Verificação real na web (manual)

**Goal:** Confirmar no Chrome ou no Opera, com dados reais sincronizados, o histórico, os exercícios, o gráfico e as preferências.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] **Histórico:** lista os treinos agrupados por mês. O detalhe mostra as séries e os recordes.
- [ ] **Edição no detalhe:** editar um valor e o nome persiste depois de recarregar a página.
- [ ] **Salvar como rotina:** abre o editor da nova rotina.
- [ ] **Excluir treino:** remove o treino da lista.
- [ ] **Exercícios:** busca e filtro funcionam. Criar um exercício personalizado abre o detalhe dele. Esse exercício aparece no seletor do treino.
- [ ] **Detalhe do exercício (Supino ou outro já treinado):** gráfico com 2 ou mais pontos, troca de métrica, recordes e últimas sessões.
- [ ] **Perfil:** trocar para lb faz o treino ativo, o histórico e o gráfico mostrarem lb. Voltar para kg restaura. O descanso padrão novo vale no próximo ✓ de um exercício sem descanso próprio.
- [ ] **Formato de `finished_at`:** registrar como aparece no Supabase Table Editor.

**Verify:** Manual. As evidências ficam na seção "Resultado da verificação do Plano 4" das notas.

**Steps:**

- [ ] **Step 1:** `npx expo start --web --clear` e abrir `http://localhost:8081` no Chrome ou no Opera. No navegador embutido do app de desenvolvimento, o SQLite web não funciona.
- [ ] **Step 2:** Percorrer os critérios acima e anotar o que falhar.
- [ ] **Step 3:** Registrar o resultado e commitar:

```bash
git add docs/superpowers/plans/notas-para-plano-2.md
git commit -m "docs: Plano 4 verificado na web

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Cobertura

| Spec | Onde |
|---|---|
| §6.4 Histórico: lista, data, duração, volume, recordes | Tasks 1, 2 |
| §6.4 Detalhe: editar, excluir, salvar como rotina | Task 3 |
| §6.5 Exercícios: busca, filtros, personalizados, arquivar | Tasks 4, 5, 7 |
| §6.5 Detalhe: gráfico (1RM, carga, volume, reps…), recordes, histórico | Tasks 0, 6, 7 |
| §5 Métricas e recordes (aquecimento e 0 excluídos, ritmo menor é melhor) | Task 0 (reusa `records.ts`/`summary.ts`) |
| §6.6 Perfil: kg/lb, descanso padrão | Task 8 |
| §5 Treinos não finalizados no histórico | Continuam na aba Treino (nota do Plano 3) |
| Notas: formato do `finished_at` | Task 9 |

Ficam fora da v1: reordenar séries, editar o horário de um treino, e adicionar ou remover exercícios num treino finalizado.
