# App de Treinos — Plano 1: Fundação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Criar o projeto Expo, validar o risco do SQLite/PowerSync na web e entregar o domínio puro, os contratos de repositório (com implementação em memória) e o backend Supabase (schema, RLS, catálogo e sync rules), tudo testado.

**Architecture:** Um único app Expo (Expo Router, TypeScript). O domínio (`src/domain`) é TypeScript puro, sem I/O. As telas só conversam com interfaces de repositório (`src/data/repositories`). Neste plano essas interfaces têm uma implementação em memória e uma suíte de contrato reutilizável; o adaptador PowerSync que implementa as mesmas interfaces vem no Plano 2. O backend é Supabase (Postgres padrão + RLS), replicado pelo PowerSync.

**Tech Stack:** Expo SDK (última estável), Expo Router, TypeScript, Jest (`jest-expo`), PowerSync (`@powersync/react-native`, `@powersync/op-sqlite`, `@powersync/web`), Supabase CLI + pgTAP.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md`

---

## Roteiro dos planos

A spec é grande demais para um plano só. Ela foi dividida em 4 planos. Cada um entrega software funcionando e testado:

| Plano | Entrega |
|---|---|
| **1 · Fundação** (este) | Projeto Expo e tema, spike PowerSync web/Android, domínio completo, contratos de repositório e implementação em memória, Supabase (schema, RLS, catálogo), sync rules |
| 2 · Dados e sync | Schema local PowerSync, adaptador que passa na suíte de contrato (via `@powersync/node`), conector de upload com tratamento de erros, auth email/senha, indicador de sync |
| 3 · Treino | Aba Treino (rotinas: CRUD e iniciar), tela Treino Ativo, superséries, timer de descanso com notificações, finalizar com resumo, fonte Inter |
| 4 · Histórico e progresso | Histórico (detalhe, editar, excluir, salvar como rotina), aba Exercícios (busca, filtros, personalizados, detalhe com gráfico e recordes), Perfil, checklist E2E manual |

Cada plano seguinte é escrito quando o anterior termina, a partir do código real.

## Pré-requisitos do ambiente

- Node.js 20+ e npm
- Docker Desktop rodando (exigido pelo `supabase start` local)
- Android: Android Studio com SDK e um emulador ou aparelho com depuração USB. O PowerSync usa módulo nativo, então o app **não roda no Expo Go**: usa-se uma *development build* (`npx expo run:android`).
- iOS: neste ambiente Windows não há build local de iOS. Ele fica para o Plano 3, via EAS Build (exige conta Apple Developer para instalar no aparelho).

## Estrutura de arquivos deste plano

```
app/_layout.tsx                         Stack raiz, tema escuro
app/(tabs)/_layout.tsx                  4 abas
app/(tabs)/index.tsx                    Treino (placeholder)
app/(tabs)/history.tsx                  Histórico (placeholder)
app/(tabs)/exercises.tsx                Exercícios (placeholder)
app/(tabs)/profile.tsx                  Perfil (placeholder)
app/spike.tsx                           Tela temporária do spike (removida no Plano 2)
src/ui/theme.ts                         Tokens do Dark atlético
src/ui/PlaceholderScreen.tsx            Tela vazia temporária das abas
src/data/powersync/open-database.native.ts   Abre o SQLite PowerSync no mobile
src/data/powersync/open-database.web.ts      Abre o SQLite PowerSync na web (WASM)
src/data/powersync/spike-schema.ts      Schema mínimo do spike
src/domain/types.ts                     Tipos do domínio
src/domain/units.ts                     kg/lb, formatação
src/domain/text.ts                      Normalização para busca
src/domain/validation.ts                Validação de séries
src/domain/metrics.ts                   1RM, volume, ritmo, contagens
src/domain/records.ts                   Recordes pessoais
src/domain/prefill.ts                   "Anterior" e placeholders
src/domain/rest.ts                      Lógica do timer de descanso
src/domain/routine-copy.ts              Rotina → treino, treino → rotina
src/data/repositories/types.ts          Interfaces dos repositórios
src/data/repositories/contract/fixtures.ts           Dados de teste compartilhados
src/data/repositories/contract/catalog-contract.ts   Suíte de contrato: exercícios e rotinas
src/data/repositories/contract/workout-contract.ts   Suíte de contrato: treinos e estatísticas
src/data/memory/store.ts                Estado em memória compartilhado
src/data/memory/exercises.ts            ExerciseRepo em memória
src/data/memory/routines.ts             RoutineRepo em memória
src/data/memory/workouts.ts             WorkoutRepo em memória
src/data/memory/stats.ts                StatsRepo em memória
src/data/memory/index.ts                createMemoryRepos()
supabase/migrations/20261128000000_schema.sql            Tabelas, RLS, triggers, publicação
supabase/migrations/20261128000100_exercise_catalog.sql  Catálogo global PT-BR
supabase/tests/rls.test.sql             pgTAP: isolamento por usuário
powersync/sync-rules.yaml               Buckets do PowerSync
docs/setup.md                           Como subir Supabase e PowerSync
```

Testes ficam em `__tests__/` ao lado do código (`src/domain/__tests__/*.test.ts`, `src/data/memory/__tests__/*.test.ts`).

---

### Task 0: Scaffold do projeto Expo e tema

**Goal:** Projeto Expo + TypeScript com Expo Router, 4 abas vazias no tema Dark atlético, e Jest configurado.

**Files:**
- Create: projeto Expo na raiz do repositório (package.json, tsconfig.json, app.json etc.)
- Create: `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/(tabs)/index.tsx`, `app/(tabs)/history.tsx`, `app/(tabs)/exercises.tsx`, `app/(tabs)/profile.tsx`
- Create: `src/ui/theme.ts`, `src/ui/PlaceholderScreen.tsx`
- Test: `src/ui/__tests__/theme.test.ts`

**Acceptance Criteria:**
- [ ] `npx jest` passa com o teste de tema
- [ ] `npx tsc --noEmit` sai com código 0
- [ ] `npx expo start --web` abre o app com as abas Treino, Histórico, Exercícios e Perfil, em fundo `#0F1115`
- [ ] `.gitignore` contém `.superpowers/`

**Verify:** `npx jest && npx tsc --noEmit` → testes passam, nenhum erro de tipo

**Steps:**

- [ ] **Step 1: Gerar o projeto em pasta temporária e mover para a raiz**

O diretório já tem `docs/` e `.gitignore`, então gera em subpasta e move:

```bash
npx create-expo-app@latest expo-tmp --template default --yes
rm -rf expo-tmp/.git
cp -r expo-tmp/. .
rm -rf expo-tmp
printf '\n# brainstorming\n.superpowers/\n.env*\n' >> .gitignore
```

- [ ] **Step 2: Remover o exemplo do template e instalar dependências de teste**

```bash
rm -rf app components constants hooks scripts
npm pkg delete scripts.reset-project
npx expo install jest-expo jest @types/jest
npm pkg set scripts.test="jest" scripts.typecheck="tsc --noEmit"
```

Adicione ao `package.json` (nível raiz) o bloco:

```json
"jest": {
  "preset": "jest-expo",
  "moduleNameMapper": { "^@/(.*)$": "<rootDir>/src/$1" },
  "testPathIgnorePatterns": ["/node_modules/", "/supabase/"]
}
```

No `tsconfig.json`, troque o alias `"@/*": ["./*"]` por:

```json
"paths": { "@/*": ["./src/*"] }
```

- [ ] **Step 3: Escrever o teste do tema (falha)**

`src/ui/__tests__/theme.test.ts`:

```ts
import { colors, radii } from '@/ui/theme';

describe('theme Dark atlético', () => {
  it('usa os tokens da spec', () => {
    expect(colors.bg).toBe('#0F1115');
    expect(colors.surface).toBe('#191C22');
    expect(colors.primary).toBe('#3478F6');
    expect(colors.warmup).toBe('#F5A524');
    expect(radii.card).toBe(16);
    expect(radii.control).toBe(8);
  });
});
```

Run: `npx jest src/ui` → Expected: FAIL, `Cannot find module '@/ui/theme'`

- [ ] **Step 4: Criar o tema**

`src/ui/theme.ts`:

```ts
export const colors = {
  bg: '#0F1115',
  surface: '#191C22',
  surfaceAlt: '#22262E',
  text: '#E9ECF1',
  textMuted: '#8A93A3',
  textFaint: '#5D6574',
  primary: '#3478F6',
  primarySoft: 'rgba(52,120,246,0.16)',
  warmup: '#F5A524',
  danger: '#E5484D',
  success: '#30A46C',
} as const;

export const radii = { card: 16, control: 8 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
```

Run: `npx jest src/ui` → Expected: PASS

- [ ] **Step 5: Criar layouts e telas placeholder**

`src/ui/PlaceholderScreen.tsx`:

```tsx
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from './theme';

export function PlaceholderScreen({ title }: { title: string }) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  title: { color: colors.textMuted, fontSize: 16 },
});
```

`app/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/ui/theme';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
    </>
  );
}
```

`app/(tabs)/_layout.tsx`:

```tsx
import { Tabs } from 'expo-router';
import { colors } from '@/ui/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.surfaceAlt },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Treino' }} />
      <Tabs.Screen name="history" options={{ title: 'Histórico' }} />
      <Tabs.Screen name="exercises" options={{ title: 'Exercícios' }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
```

`app/(tabs)/index.tsx`:

```tsx
import { PlaceholderScreen } from '@/ui/PlaceholderScreen';
export default function WorkoutTab() {
  return <PlaceholderScreen title="Treino" />;
}
```

`app/(tabs)/history.tsx`:

```tsx
import { PlaceholderScreen } from '@/ui/PlaceholderScreen';
export default function HistoryTab() {
  return <PlaceholderScreen title="Histórico" />;
}
```

`app/(tabs)/exercises.tsx`:

```tsx
import { PlaceholderScreen } from '@/ui/PlaceholderScreen';
export default function ExercisesTab() {
  return <PlaceholderScreen title="Exercícios" />;
}
```

`app/(tabs)/profile.tsx`:

```tsx
import { PlaceholderScreen } from '@/ui/PlaceholderScreen';
export default function ProfileTab() {
  return <PlaceholderScreen title="Perfil" />;
}
```

- [ ] **Step 6: Verificar**

Run: `npx jest && npx tsc --noEmit` → Expected: 1 teste passando, sem erros de tipo.
Run: `npx expo start --web` → abrir a URL exibida e confirmar as 4 abas em fundo escuro. Encerrar com Ctrl+C.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold Expo com Expo Router, tema Dark atlético e Jest"
```

---

### Task 1: Spike — SQLite do PowerSync na web e no Android

**Goal:** Provar que um banco PowerSync local (sem sync) abre, grava e lê tanto na web (WASM via Metro) quanto numa development build Android, antes de construir o resto em cima disso.

**Files:**
- Create: `src/data/powersync/spike-schema.ts`
- Create: `src/data/powersync/open-database.native.ts`
- Create: `src/data/powersync/open-database.web.ts`
- Create: `app/spike.tsx`
- Modify: `app/_layout.tsx` (import do polyfill)
- Create (gerado): `public/@powersync/` (assets WASM)

**Acceptance Criteria:**
- [ ] Na web (`npx expo start --web`, rota `/spike`) a tela mostra `spike ok: N linha(s)` com N ≥ 1, e N cresce a cada recarregamento (persistência)
- [ ] No Android (`npx expo run:android`, abrir `/spike` pelo deep link ou navegação) a tela mostra `spike ok: N linha(s)`, crescendo a cada reabertura
- [ ] Se algum alvo falhar, o erro exato e o que foi tentado ficam registrados em `docs/spike-powersync.md`, e a execução **para** para decisão do usuário (não seguir para o Plano 2 com a web quebrada)

**Verify:** Manual: abrir `/spike` na web e no Android e ler a mensagem na tela.

**Steps:**

- [ ] **Step 1: Instalar dependências**

```bash
npx expo install @powersync/common @powersync/react-native @powersync/op-sqlite @op-engineering/op-sqlite @powersync/web @journeyapps/wa-sqlite @azure/core-asynciterator-polyfill
npx powersync-web copy-assets -o public
```

Se `powersync-web copy-assets` não existir na versão instalada, consulte a seção "React Native Web Support" em https://docs.powersync.com (Client SDK → React Native & Expo) e siga o equivalente atual. Registre em `docs/spike-powersync.md` o que foi necessário.

- [ ] **Step 2: Schema mínimo**

`src/data/powersync/spike-schema.ts`:

```ts
import { column, Schema, Table } from '@powersync/common';

const spike = new Table({ note: column.text });

export const spikeSchema = new Schema({ spike });
```

- [ ] **Step 3: Abertura por plataforma**

`src/data/powersync/open-database.native.ts`:

```ts
import { PowerSyncDatabase } from '@powersync/react-native';
import { OPSqliteOpenFactory } from '@powersync/op-sqlite';
import type { Schema } from '@powersync/common';

export function openDatabase(schema: Schema, dbFilename = 'treinos.db') {
  return new PowerSyncDatabase({
    schema,
    database: new OPSqliteOpenFactory({ dbFilename }),
  });
}
```

`src/data/powersync/open-database.web.ts`:

```ts
import { PowerSyncDatabase, WASQLiteOpenFactory } from '@powersync/web';
import type { Schema } from '@powersync/common';

export function openDatabase(schema: Schema, dbFilename = 'treinos.db') {
  return new PowerSyncDatabase({
    schema,
    database: new WASQLiteOpenFactory({
      dbFilename,
      worker: '/@powersync/worker/WASQLiteDB.umd.js',
    }),
    sync: { worker: '/@powersync/worker/SharedSyncImplementation.umd.js' },
  });
}
```

No topo de `app/_layout.tsx`, antes dos outros imports:

```tsx
import '@azure/core-asynciterator-polyfill';
```

- [ ] **Step 4: Tela do spike**

`app/spike.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { openDatabase } from '@/data/powersync/open-database';
import { spikeSchema } from '@/data/powersync/spike-schema';
import { colors } from '@/ui/theme';

export default function SpikeScreen() {
  const [message, setMessage] = useState('abrindo…');

  useEffect(() => {
    (async () => {
      try {
        const db = openDatabase(spikeSchema, 'spike.db');
        await db.init();
        await db.execute('INSERT INTO spike (id, note) VALUES (uuid(), ?)', ['ok']);
        const rows = await db.getAll<{ note: string }>('SELECT note FROM spike');
        setMessage(`spike ok: ${rows.length} linha(s)`);
      } catch (error) {
        setMessage(`erro: ${String(error)}`);
      }
    })();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: colors.text, fontSize: 18 }}>{message}</Text>
    </View>
  );
}
```

O import `@/data/powersync/open-database` resolve para `.native.ts` ou `.web.ts` conforme a plataforma (resolução padrão do Metro). Para o `tsc`, crie também `src/data/powersync/open-database.ts` reexportando a versão nativa:

```ts
export { openDatabase } from './open-database.native';
```

- [ ] **Step 5: Testar na web**

Run: `npx expo start --web`, abrir `http://localhost:8081/spike`.
Expected: `spike ok: 1 linha(s)`; recarregar → `spike ok: 2 linha(s)`.

Se falhar com erro de worker, WASM ou `SharedArrayBuffer`, tente nesta ordem e registre cada tentativa em `docs/spike-powersync.md`:
1. Confirmar que `public/@powersync/worker/` existe e é servido (abrir a URL do worker no navegador).
2. Trocar o factory web por `new WASQLiteOpenFactory({ dbFilename, flags: { useWebWorker: false } })` e remover `sync.worker`.
3. Consultar a documentação de suporte web do PowerSync para Expo.

- [ ] **Step 6: Testar no Android**

Run: `npx expo run:android` (gera a development build e instala no emulador ou aparelho).
Abrir a rota com `npx uri-scheme open "<scheme>://spike" --android`, usando o `scheme` definido em `app.json`, ou adicionar temporariamente um `<Link href="/spike">` na aba Treino.
Expected: `spike ok: N linha(s)`, com N crescendo a cada reabertura.

- [ ] **Step 7: Registrar resultado e commitar**

Crie `docs/spike-powersync.md` com: versões instaladas (`npm ls @powersync/web @powersync/react-native @powersync/op-sqlite`), comandos que funcionaram, resultado web e Android.

```bash
git add -A
git commit -m "spike: SQLite PowerSync local na web e no Android"
```

---

### Task 2: Domínio — tipos, unidades e texto

**Goal:** Tipos do domínio e utilitários puros de unidade (kg/lb), formatação pt-BR e normalização de busca.

**Files:**
- Create: `src/domain/types.ts`, `src/domain/units.ts`, `src/domain/text.ts`
- Test: `src/domain/__tests__/units.test.ts`, `src/domain/__tests__/text.test.ts`

**Acceptance Criteria:**
- [ ] `toDisplayWeight(100, 'imperial')` = 220.5 e `fromDisplayWeight(220.5, 'imperial')` ≈ 100.02
- [ ] `formatWeight(82.5, 'metric')` = `"82,5 kg"`, e `formatDuration` produz `m:ss` e `h:mm:ss`
- [ ] `normalizeSearch('  Elevação ')` = `"elevacao"`

**Verify:** `npx jest src/domain` → todos passam

**Steps:**

- [ ] **Step 1: Tipos**

`src/domain/types.ts`:

```ts
export type TrackingType = 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration';
export type SetType = 'normal' | 'warmup' | 'drop' | 'failure';
export type UnitSystem = 'metric' | 'imperial';

export interface Exercise {
  id: string;
  userId: string | null; // null = catálogo global
  name: string;
  trackingType: TrackingType;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  archivedAt: string | null;
}

/** Valores medidos de uma série. kg, segundos, metros. */
export interface SetValues {
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  distanceM: number | null;
}

export interface WorkoutSet extends SetValues {
  id: string;
  workoutExerciseId: string;
  position: number;
  setType: SetType;
  rpe: number | null;
  completedAt: string | null; // null = não concluída
}

export interface WorkoutExercise {
  id: string;
  workoutId: string;
  exerciseId: string;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null; // null = padrão do perfil
  notes: string;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  routineId: string | null;
  name: string;
  notes: string;
  startedAt: string;
  finishedAt: string | null; // null = em andamento
}

export interface WorkoutDetail extends Workout {
  exercises: WorkoutExercise[];
}

export interface RoutineSet {
  id: string;
  position: number;
  setType: SetType;
  targetWeightKg: number | null;
  targetReps: number | null;
  targetDurationS: number | null;
  targetDistanceM: number | null;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string;
  sets: RoutineSet[];
}

export interface Routine {
  id: string;
  name: string;
  notes: string;
  position: number;
}

export interface RoutineDetail extends Routine {
  exercises: RoutineExercise[];
}

/** Entrada para criar uma série de treino. Campos omitidos viram null. */
export interface NewWorkoutSet extends Partial<SetValues> {
  setType?: SetType;
}

/** Entrada para adicionar um exercício a um treino. */
export interface NewWorkoutExercise {
  exerciseId: string;
  supersetGroup?: number | null;
  restSeconds?: number | null;
  notes?: string;
  sets?: NewWorkoutSet[];
}

/** Série concluída de um treino finalizado, para estatísticas. */
export interface CompletedSetRecord {
  workoutId: string;
  finishedAt: string;
  set: WorkoutSet;
}

export const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;
```

- [ ] **Step 2: Testes de unidades e texto (falham)**

`src/domain/__tests__/units.test.ts`:

```ts
import { formatDistance, formatDuration, formatNumber, formatWeight, fromDisplayWeight, toDisplayWeight } from '@/domain/units';

describe('units', () => {
  it('converte kg para exibição', () => {
    expect(toDisplayWeight(82.5, 'metric')).toBe(82.5);
    expect(toDisplayWeight(100, 'imperial')).toBe(220.5);
  });

  it('converte entrada de volta para kg', () => {
    expect(fromDisplayWeight(82.5, 'metric')).toBe(82.5);
    expect(fromDisplayWeight(220.5, 'imperial')).toBeCloseTo(100.02, 2);
  });

  it('formata números em pt-BR', () => {
    expect(formatNumber(4820)).toBe('4.820');
    expect(formatNumber(82.5)).toBe('82,5');
  });

  it('formata peso com unidade', () => {
    expect(formatWeight(82.5, 'metric')).toBe('82,5 kg');
    expect(formatWeight(100, 'imperial')).toBe('220,5 lb');
  });

  it('formata duração', () => {
    expect(formatDuration(84)).toBe('1:24');
    expect(formatDuration(5)).toBe('0:05');
    expect(formatDuration(3725)).toBe('1:02:05');
  });

  it('formata distância', () => {
    expect(formatDistance(800, 'metric')).toBe('800 m');
    expect(formatDistance(5250, 'metric')).toBe('5,25 km');
    expect(formatDistance(5000, 'imperial')).toBe('3,11 mi');
  });
});
```

`src/domain/__tests__/text.test.ts`:

```ts
import { normalizeSearch } from '@/domain/text';

describe('normalizeSearch', () => {
  it('remove acentos, caixa e espaços das pontas', () => {
    expect(normalizeSearch('  Elevação ')).toBe('elevacao');
    expect(normalizeSearch('SUPINO Reto')).toBe('supino reto');
  });
});
```

Run: `npx jest src/domain` → Expected: FAIL (módulos não existem)

- [ ] **Step 3: Implementar**

`src/domain/units.ts`:

```ts
import type { UnitSystem } from './types';

export const KG_PER_LB = 0.45359237;
const METERS_PER_MILE = 1609.344;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function toDisplayWeight(kg: number, unit: UnitSystem): number {
  return unit === 'metric' ? round1(kg) : round1(kg / KG_PER_LB);
}

export function fromDisplayWeight(value: number, unit: UnitSystem): number {
  return unit === 'metric' ? value : value * KG_PER_LB;
}

export function weightUnitLabel(unit: UnitSystem): string {
  return unit === 'metric' ? 'kg' : 'lb';
}

export function formatNumber(n: number, maxFractionDigits = 1): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: maxFractionDigits });
}

export function formatWeight(kg: number, unit: UnitSystem): string {
  return `${formatNumber(toDisplayWeight(kg, unit))} ${weightUnitLabel(unit)}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function formatDistance(meters: number, unit: UnitSystem): string {
  if (unit === 'imperial') return `${formatNumber(meters / METERS_PER_MILE, 2)} mi`;
  if (meters < 1000) return `${formatNumber(meters, 0)} m`;
  return `${formatNumber(meters / 1000, 2)} km`;
}
```

`src/domain/text.ts`:

```ts
export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
```

Run: `npx jest src/domain` → Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/domain
git commit -m "feat(domain): tipos, unidades e normalização de busca"
```

---

### Task 3: Domínio — validação de séries

**Goal:** Validar uma série conforme o `tracking_type` e as regras da spec, com mensagens em PT-BR por campo.

**Files:**
- Create: `src/domain/validation.ts`
- Test: `src/domain/__tests__/validation.test.ts`

**Acceptance Criteria:**
- [ ] Campos obrigatórios por tipo: `weight_reps` → peso e reps; `bodyweight_reps` → reps; `duration` → duração; `distance_duration` → distância e duração
- [ ] Peso negativo só é aceito em `bodyweight_reps`; reps precisa ser inteiro ≥ 0; duração e distância ≥ 0
- [ ] RPE nulo ou entre 6 e 10 em passos de 0,5

**Verify:** `npx jest src/domain/__tests__/validation.test.ts` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/domain/__tests__/validation.test.ts`:

```ts
import { isValid, validateSet, visibleFields, type SetInput } from '@/domain/validation';

const empty: SetInput = { weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null };

describe('validateSet', () => {
  it('exige peso e reps em weight_reps', () => {
    expect(validateSet('weight_reps', empty)).toEqual({ weightKg: 'Obrigatório', reps: 'Obrigatório' });
    expect(isValid(validateSet('weight_reps', { ...empty, weightKg: 80, reps: 8 }))).toBe(true);
  });

  it('exige só reps em bodyweight_reps e aceita peso negativo (assistência)', () => {
    expect(validateSet('bodyweight_reps', empty)).toEqual({ reps: 'Obrigatório' });
    expect(isValid(validateSet('bodyweight_reps', { ...empty, reps: 10, weightKg: -20 }))).toBe(true);
  });

  it('rejeita peso negativo fora de bodyweight_reps', () => {
    expect(validateSet('weight_reps', { ...empty, weightKg: -5, reps: 5 })).toEqual({ weightKg: 'Não pode ser negativo' });
    expect(validateSet('duration', { ...empty, durationS: 60, weightKg: -5 })).toEqual({ weightKg: 'Não pode ser negativo' });
  });

  it('exige duração em duration e distância + duração em distance_duration', () => {
    expect(validateSet('duration', empty)).toEqual({ durationS: 'Obrigatório' });
    expect(validateSet('distance_duration', empty)).toEqual({ distanceM: 'Obrigatório', durationS: 'Obrigatório' });
  });

  it('reps precisa ser inteiro não negativo', () => {
    expect(validateSet('weight_reps', { ...empty, weightKg: 50, reps: 7.5 })).toEqual({ reps: 'Use um número inteiro ≥ 0' });
    expect(validateSet('weight_reps', { ...empty, weightKg: 50, reps: -1 })).toEqual({ reps: 'Use um número inteiro ≥ 0' });
  });

  it('duração e distância não podem ser negativas', () => {
    expect(validateSet('distance_duration', { ...empty, distanceM: -1, durationS: -1 })).toEqual({
      distanceM: 'Não pode ser negativa',
      durationS: 'Não pode ser negativo',
    });
  });

  it('RPE entre 6 e 10 em passos de 0,5', () => {
    const base = { ...empty, weightKg: 50, reps: 5 };
    expect(isValid(validateSet('weight_reps', { ...base, rpe: 8.5 }))).toBe(true);
    expect(validateSet('weight_reps', { ...base, rpe: 5.5 })).toEqual({ rpe: 'RPE entre 6 e 10, de 0,5 em 0,5' });
    expect(validateSet('weight_reps', { ...base, rpe: 10.5 })).toEqual({ rpe: 'RPE entre 6 e 10, de 0,5 em 0,5' });
    expect(validateSet('weight_reps', { ...base, rpe: 7.3 })).toEqual({ rpe: 'RPE entre 6 e 10, de 0,5 em 0,5' });
  });
});

describe('visibleFields', () => {
  it('lista os campos exibidos por tipo', () => {
    expect(visibleFields('weight_reps')).toEqual(['weightKg', 'reps']);
    expect(visibleFields('bodyweight_reps')).toEqual(['weightKg', 'reps']);
    expect(visibleFields('duration')).toEqual(['weightKg', 'durationS']);
    expect(visibleFields('distance_duration')).toEqual(['distanceM', 'durationS']);
  });
});
```

Run: `npx jest src/domain/__tests__/validation.test.ts` → Expected: FAIL (módulo não existe)

- [ ] **Step 2: Implementar**

`src/domain/validation.ts`:

```ts
import type { SetValues, TrackingType } from './types';

export type SetField = 'weightKg' | 'reps' | 'durationS' | 'distanceM' | 'rpe';
export type SetErrors = Partial<Record<SetField, string>>;
export interface SetInput extends SetValues {
  rpe: number | null;
}

const REQUIRED: Record<TrackingType, SetField[]> = {
  weight_reps: ['weightKg', 'reps'],
  bodyweight_reps: ['reps'],
  duration: ['durationS'],
  distance_duration: ['distanceM', 'durationS'],
};

const VISIBLE: Record<TrackingType, SetField[]> = {
  weight_reps: ['weightKg', 'reps'],
  bodyweight_reps: ['weightKg', 'reps'],
  duration: ['weightKg', 'durationS'],
  distance_duration: ['distanceM', 'durationS'],
};

export function requiredFields(t: TrackingType): SetField[] {
  return REQUIRED[t];
}

export function visibleFields(t: TrackingType): SetField[] {
  return VISIBLE[t];
}

export function validateSet(t: TrackingType, input: SetInput): SetErrors {
  const errors: SetErrors = {};
  for (const field of REQUIRED[t]) {
    if (input[field] === null) errors[field] = 'Obrigatório';
  }
  if (input.weightKg !== null && input.weightKg < 0 && t !== 'bodyweight_reps') {
    errors.weightKg = 'Não pode ser negativo';
  }
  if (input.reps !== null && (input.reps < 0 || !Number.isInteger(input.reps))) {
    errors.reps = 'Use um número inteiro ≥ 0';
  }
  if (input.distanceM !== null && input.distanceM < 0) errors.distanceM = 'Não pode ser negativa';
  if (input.durationS !== null && input.durationS < 0) errors.durationS = 'Não pode ser negativo';
  if (input.rpe !== null && (input.rpe < 6 || input.rpe > 10 || !Number.isInteger(input.rpe * 2))) {
    errors.rpe = 'RPE entre 6 e 10, de 0,5 em 0,5';
  }
  return errors;
}

export function isValid(errors: SetErrors): boolean {
  return Object.keys(errors).length === 0;
}
```

Run: `npx jest src/domain/__tests__/validation.test.ts` → Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/domain
git commit -m "feat(domain): validação de séries por tipo de exercício"
```

---

### Task 4: Domínio — métricas e recordes

**Goal:** 1RM estimado (Epley), volume, ritmo, contagem de séries e cálculo/detecção de recordes por tipo de exercício, ignorando aquecimento e séries não concluídas.

**Files:**
- Create: `src/domain/metrics.ts`, `src/domain/records.ts`
- Test: `src/domain/__tests__/metrics.test.ts`, `src/domain/__tests__/records.test.ts`

**Acceptance Criteria:**
- [ ] `estimateOneRepMax(100, 1)` = 100, `estimateOneRepMax(80, 8)` ≈ 101.33, e reps ≤ 0 ou peso ≤ 0 → null
- [ ] `workoutVolume` soma só séries concluídas, não-aquecimento, de exercícios `weight_reps`
- [ ] `computeRecords` retorna os tipos de recorde da spec por `tracking_type`; `best_pace` usa "menor é melhor"
- [ ] `newRecords` só aponta recorde quando existe valor anterior e ele foi superado

**Verify:** `npx jest src/domain` → todos passam

**Steps:**

- [ ] **Step 1: Testes de métricas (falham)**

`src/domain/__tests__/metrics.test.ts`:

```ts
import { countCompletedSets, countsForStats, estimateOneRepMax, paceSecondsPerKm, setVolume, workoutVolume } from '@/domain/metrics';
import type { TrackingType, WorkoutDetail, WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-28T10:00:00.000Z',
  ...over,
});

describe('estimateOneRepMax', () => {
  it('usa Epley e trata 1 rep como o próprio peso', () => {
    expect(estimateOneRepMax(100, 1)).toBe(100);
    expect(estimateOneRepMax(80, 8)).toBeCloseTo(101.33, 2);
  });
  it('retorna null para reps ou peso inválidos', () => {
    expect(estimateOneRepMax(80, 0)).toBeNull();
    expect(estimateOneRepMax(0, 5)).toBeNull();
  });
});

describe('volume e contagens', () => {
  it('setVolume só vale para weight_reps', () => {
    expect(setVolume('weight_reps', set({ weightKg: 80, reps: 8 }))).toBe(640);
    expect(setVolume('bodyweight_reps', set({ weightKg: 10, reps: 8 }))).toBe(0);
  });

  it('countsForStats exclui aquecimento e não concluídas', () => {
    expect(countsForStats(set({}))).toBe(true);
    expect(countsForStats(set({ setType: 'warmup' }))).toBe(false);
    expect(countsForStats(set({ completedAt: null }))).toBe(false);
  });

  const workout: WorkoutDetail = {
    id: 'w', routineId: null, name: 'Push', notes: '', startedAt: '2026-11-28T09:00:00.000Z', finishedAt: null,
    exercises: [
      { id: 'we1', workoutId: 'w', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [
        set({ setType: 'warmup', weightKg: 40, reps: 10 }),
        set({ weightKg: 80, reps: 8 }),
        set({ weightKg: 80, reps: 8, completedAt: null }),
      ] },
      { id: 'we2', workoutId: 'w', exerciseId: 'pullup', position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [
        set({ reps: 10 }),
      ] },
    ],
  };
  const types: Record<string, TrackingType> = { bench: 'weight_reps', pullup: 'bodyweight_reps' };

  it('workoutVolume soma séries válidas', () => {
    expect(workoutVolume(workout, (id) => types[id])).toBe(640);
  });

  it('countCompletedSets conta todas as concluídas, inclusive aquecimento', () => {
    expect(countCompletedSets(workout)).toBe(3);
  });
});

describe('paceSecondsPerKm', () => {
  it('calcula segundos por km', () => {
    expect(paceSecondsPerKm(5000, 1500)).toBe(300);
    expect(paceSecondsPerKm(0, 100)).toBeNull();
  });
});
```

- [ ] **Step 2: Testes de recordes (falham)**

`src/domain/__tests__/records.test.ts`:

```ts
import { computeRecords, newRecords, recordKindsFor } from '@/domain/records';
import type { WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-28T10:00:00.000Z',
  ...over,
});

describe('recordKindsFor', () => {
  it('mapeia tipos de recorde por tracking type', () => {
    expect(recordKindsFor('weight_reps')).toEqual(['max_weight', 'max_e1rm', 'max_set_volume']);
    expect(recordKindsFor('bodyweight_reps')).toEqual(['max_reps', 'max_weight']);
    expect(recordKindsFor('duration')).toEqual(['max_duration']);
    expect(recordKindsFor('distance_duration')).toEqual(['max_distance', 'best_pace']);
  });
});

describe('computeRecords', () => {
  it('weight_reps: maior carga, maior 1RM e maior volume, ignorando aquecimento e não concluídas', () => {
    const records = computeRecords('weight_reps', [
      set({ setType: 'warmup', weightKg: 120, reps: 1 }),
      set({ weightKg: 100, reps: 3, completedAt: null }),
      set({ weightKg: 85, reps: 3 }),
      set({ weightKg: 80, reps: 8 }),
    ]);
    expect(records.max_weight).toBe(85);
    expect(records.max_e1rm).toBeCloseTo(101.33, 2);
    expect(records.max_set_volume).toBe(640);
  });

  it('bodyweight_reps: mais reps e maior carga extra', () => {
    const records = computeRecords('bodyweight_reps', [set({ reps: 12 }), set({ reps: 6, weightKg: 20 })]);
    expect(records).toEqual({ max_reps: 12, max_weight: 20 });
  });

  it('distance_duration: maior distância e menor ritmo', () => {
    const records = computeRecords('distance_duration', [
      set({ distanceM: 5000, durationS: 1500 }),
      set({ distanceM: 3000, durationS: 840 }),
    ]);
    expect(records).toEqual({ max_distance: 5000, best_pace: 280 });
  });

  it('sem séries válidas retorna objeto vazio', () => {
    expect(computeRecords('duration', [set({ durationS: 60, completedAt: null })])).toEqual({});
  });
});

describe('newRecords', () => {
  it('aponta recordes superados', () => {
    const previous = [set({ weightKg: 80, reps: 8 })];
    const current = [set({ weightKg: 82.5, reps: 8 })];
    expect(newRecords('weight_reps', previous, current)).toEqual(['max_weight', 'max_e1rm', 'max_set_volume']);
  });

  it('não aponta recorde na primeira vez que o exercício é feito', () => {
    expect(newRecords('weight_reps', [], [set({ weightKg: 80, reps: 8 })])).toEqual([]);
  });

  it('ritmo menor é recorde', () => {
    const previous = [set({ distanceM: 5000, durationS: 1500 })];
    const current = [set({ distanceM: 5000, durationS: 1450 })];
    expect(newRecords('distance_duration', previous, current)).toEqual(['best_pace']);
  });
});
```

Run: `npx jest src/domain` → Expected: FAIL (módulos não existem)

- [ ] **Step 3: Implementar métricas**

`src/domain/metrics.ts`:

```ts
import type { SetValues, TrackingType, WorkoutDetail, WorkoutSet } from './types';

export function estimateOneRepMax(weightKg: number, reps: number): number | null {
  if (reps <= 0 || weightKg <= 0) return null;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export function isCompleted(s: WorkoutSet): boolean {
  return s.completedAt !== null;
}

/** Séries que contam para volume, recordes e gráficos. */
export function countsForStats(s: WorkoutSet): boolean {
  return isCompleted(s) && s.setType !== 'warmup';
}

export function setVolume(t: TrackingType, s: SetValues): number {
  if (t !== 'weight_reps' || s.weightKg === null || s.reps === null) return 0;
  return s.weightKg * s.reps;
}

export function workoutVolume(
  w: WorkoutDetail,
  trackingTypeOf: (exerciseId: string) => TrackingType | undefined,
): number {
  let total = 0;
  for (const ex of w.exercises) {
    const t = trackingTypeOf(ex.exerciseId);
    if (!t) continue;
    for (const s of ex.sets) if (countsForStats(s)) total += setVolume(t, s);
  }
  return total;
}

export function countCompletedSets(w: WorkoutDetail): number {
  return w.exercises.reduce((n, ex) => n + ex.sets.filter(isCompleted).length, 0);
}

export function paceSecondsPerKm(distanceM: number, durationS: number): number | null {
  if (distanceM <= 0) return null;
  return durationS / (distanceM / 1000);
}
```

- [ ] **Step 4: Implementar recordes**

`src/domain/records.ts`:

```ts
import { countsForStats, estimateOneRepMax, paceSecondsPerKm } from './metrics';
import type { TrackingType, WorkoutSet } from './types';

export type RecordKind =
  | 'max_weight'
  | 'max_e1rm'
  | 'max_set_volume'
  | 'max_reps'
  | 'max_duration'
  | 'max_distance'
  | 'best_pace';

export type Records = Partial<Record<RecordKind, number>>;

const KINDS: Record<TrackingType, RecordKind[]> = {
  weight_reps: ['max_weight', 'max_e1rm', 'max_set_volume'],
  bodyweight_reps: ['max_reps', 'max_weight'],
  duration: ['max_duration'],
  distance_duration: ['max_distance', 'best_pace'],
};

const LOWER_IS_BETTER: ReadonlySet<RecordKind> = new Set(['best_pace']);

export function recordKindsFor(t: TrackingType): RecordKind[] {
  return KINDS[t];
}

function valueOf(kind: RecordKind, s: WorkoutSet): number | null {
  switch (kind) {
    case 'max_weight':
      return s.weightKg;
    case 'max_e1rm':
      return s.weightKg !== null && s.reps !== null ? estimateOneRepMax(s.weightKg, s.reps) : null;
    case 'max_set_volume':
      return s.weightKg !== null && s.reps !== null ? s.weightKg * s.reps : null;
    case 'max_reps':
      return s.reps;
    case 'max_duration':
      return s.durationS;
    case 'max_distance':
      return s.distanceM;
    case 'best_pace':
      return s.distanceM !== null && s.durationS !== null ? paceSecondsPerKm(s.distanceM, s.durationS) : null;
  }
}

function isBetter(kind: RecordKind, candidate: number, current: number): boolean {
  return LOWER_IS_BETTER.has(kind) ? candidate < current : candidate > current;
}

export function computeRecords(t: TrackingType, sets: WorkoutSet[]): Records {
  const records: Records = {};
  for (const s of sets) {
    if (!countsForStats(s)) continue;
    for (const kind of KINDS[t]) {
      const value = valueOf(kind, s);
      if (value === null) continue;
      const current = records[kind];
      if (current === undefined || isBetter(kind, value, current)) records[kind] = value;
    }
  }
  return records;
}

/** Recordes batidos em `current` em relação a `previous`. Exige valor anterior. */
export function newRecords(t: TrackingType, previous: WorkoutSet[], current: WorkoutSet[]): RecordKind[] {
  const before = computeRecords(t, previous);
  const now = computeRecords(t, current);
  return KINDS[t].filter((kind) => {
    const b = before[kind];
    const n = now[kind];
    return b !== undefined && n !== undefined && isBetter(kind, n, b);
  });
}
```

Run: `npx jest src/domain` → Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/domain
git commit -m "feat(domain): 1RM, volume, ritmo e recordes pessoais"
```

---

### Task 5: Domínio — pré-preenchimento, timer de descanso e cópia de rotinas

**Goal:** Lógica pura do "Anterior"/placeholders, do timer de descanso (incluindo superséries) e da conversão rotina ↔ treino.

**Files:**
- Create: `src/domain/prefill.ts`, `src/domain/rest.ts`, `src/domain/routine-copy.ts`
- Test: `src/domain/__tests__/prefill.test.ts`, `src/domain/__tests__/rest.test.ts`, `src/domain/__tests__/routine-copy.test.ts`

**Acceptance Criteria:**
- [ ] `placeholderFor(i, previous, target)` usa o anterior na posição i, senão o alvo, senão null
- [ ] `resolveForCompletion` preenche só os campos nulos com o placeholder
- [ ] `restAfterCompletion` retorna o descanso do exercício (ou o padrão) fora de supersérie, e numa supersérie só no último exercício do grupo
- [ ] `restRemainingSeconds` nunca é negativo, e `adjustRestEnd` retorna null quando o novo fim já passou
- [ ] `workoutExercisesFromRoutine` copia estrutura e tipos de série sem valores; `routineFromWorkout` cria rotina com alvos iguais aos valores registrados

**Verify:** `npx jest src/domain` → todos passam

**Steps:**

- [ ] **Step 1: Testes de prefill (falham)**

`src/domain/__tests__/prefill.test.ts`:

```ts
import { placeholderFor, previousValues, resolveForCompletion, targetValues } from '@/domain/prefill';
import type { RoutineSet, WorkoutSet } from '@/domain/types';

const set = (over: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', workoutExerciseId: 'we', position: 0, setType: 'normal',
  weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: '2026-11-28T10:00:00.000Z',
  ...over,
});

describe('previousValues', () => {
  it('usa só concluídas, ordenadas por posição', () => {
    const values = previousValues([
      set({ position: 2, weightKg: 85, reps: 6 }),
      set({ position: 0, weightKg: 80, reps: 8 }),
      set({ position: 1, weightKg: 999, reps: 1, completedAt: null }),
    ]);
    expect(values).toEqual([
      { weightKg: 80, reps: 8, durationS: null, distanceM: null },
      { weightKg: 85, reps: 6, durationS: null, distanceM: null },
    ]);
  });
});

describe('placeholderFor', () => {
  const previous = [{ weightKg: 80, reps: 8, durationS: null, distanceM: null }];
  const target = { weightKg: 70, reps: 10, durationS: null, distanceM: null };

  it('prioriza o anterior, depois o alvo, depois null', () => {
    expect(placeholderFor(0, previous, target)).toEqual(previous[0]);
    expect(placeholderFor(1, previous, target)).toEqual(target);
    expect(placeholderFor(1, previous, null)).toBeNull();
  });
});

describe('targetValues', () => {
  it('extrai os alvos de uma série de rotina', () => {
    const rs: RoutineSet = { id: 'r', position: 0, setType: 'normal', targetWeightKg: 60, targetReps: 12, targetDurationS: null, targetDistanceM: null };
    expect(targetValues(rs)).toEqual({ weightKg: 60, reps: 12, durationS: null, distanceM: null });
  });
});

describe('resolveForCompletion', () => {
  it('completa só campos vazios', () => {
    const input = { weightKg: 82.5, reps: null, durationS: null, distanceM: null };
    const placeholder = { weightKg: 80, reps: 8, durationS: null, distanceM: null };
    expect(resolveForCompletion(input, placeholder)).toEqual({ weightKg: 82.5, reps: 8, durationS: null, distanceM: null });
  });

  it('sem placeholder mantém a entrada', () => {
    const input = { weightKg: null, reps: 5, durationS: null, distanceM: null };
    expect(resolveForCompletion(input, null)).toEqual(input);
  });
});
```

- [ ] **Step 2: Testes do timer (falham)**

`src/domain/__tests__/rest.test.ts`:

```ts
import { adjustRestEnd, restAfterCompletion, restEndsAtFrom, restRemainingSeconds } from '@/domain/rest';
import type { WorkoutDetail, WorkoutExercise } from '@/domain/types';

const now = new Date('2026-11-28T10:00:00.000Z');

describe('restRemainingSeconds', () => {
  it('arredonda para cima e nunca é negativo', () => {
    expect(restRemainingSeconds('2026-11-28T10:01:24.500Z', now)).toBe(85);
    expect(restRemainingSeconds('2026-11-28T09:59:00.000Z', now)).toBe(0);
    expect(restRemainingSeconds(null, now)).toBe(0);
  });
});

describe('restEndsAtFrom e adjustRestEnd', () => {
  it('calcula o fim a partir de agora', () => {
    expect(restEndsAtFrom(90, now)).toBe('2026-11-28T10:01:30.000Z');
  });
  it('soma ou subtrai tempo e retorna null se o fim já passou', () => {
    expect(adjustRestEnd('2026-11-28T10:01:00.000Z', 15, now)).toBe('2026-11-28T10:01:15.000Z');
    expect(adjustRestEnd('2026-11-28T10:00:10.000Z', -15, now)).toBeNull();
  });
});

describe('restAfterCompletion', () => {
  const ex = (id: string, position: number, supersetGroup: number | null, restSeconds: number | null): WorkoutExercise => ({
    id, workoutId: 'w', exerciseId: `e-${id}`, position, supersetGroup, restSeconds, notes: '',
    sets: [{ id: `${id}-s0`, workoutExerciseId: id, position: 0, setType: 'normal', weightKg: 50, reps: 10, durationS: null, distanceM: null, rpe: null, completedAt: null }],
  });
  const workout: WorkoutDetail = {
    id: 'w', routineId: null, name: 'T', notes: '', startedAt: '2026-11-28T09:00:00.000Z', finishedAt: null,
    exercises: [ex('a', 0, null, 120), ex('b', 1, null, null), ex('c', 2, 1, 60), ex('d', 3, 1, 75)],
  };

  it('fora de supersérie usa o descanso do exercício ou o padrão', () => {
    expect(restAfterCompletion(workout, 'a-s0', 90)).toBe(120);
    expect(restAfterCompletion(workout, 'b-s0', 90)).toBe(90);
  });

  it('em supersérie só dispara no último exercício do grupo', () => {
    expect(restAfterCompletion(workout, 'c-s0', 90)).toBeNull();
    expect(restAfterCompletion(workout, 'd-s0', 90)).toBe(75);
  });

  it('série desconhecida retorna null', () => {
    expect(restAfterCompletion(workout, 'x', 90)).toBeNull();
  });
});
```

- [ ] **Step 3: Testes de cópia de rotina (falham)**

`src/domain/__tests__/routine-copy.test.ts`:

```ts
import { routineFromWorkout, workoutExercisesFromRoutine } from '@/domain/routine-copy';
import type { RoutineDetail, WorkoutDetail } from '@/domain/types';

describe('workoutExercisesFromRoutine', () => {
  it('copia exercícios e tipos de série em ordem, sem valores', () => {
    const routine: RoutineDetail = {
      id: 'r', name: 'Push A', notes: '', position: 0,
      exercises: [
        { id: 're2', exerciseId: 'fly', position: 1, supersetGroup: 1, restSeconds: 60, notes: 'leve', sets: [
          { id: 'rs3', position: 0, setType: 'normal', targetWeightKg: 14, targetReps: 12, targetDurationS: null, targetDistanceM: null },
        ] },
        { id: 're1', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [
          { id: 'rs2', position: 1, setType: 'normal', targetWeightKg: 80, targetReps: 8, targetDurationS: null, targetDistanceM: null },
          { id: 'rs1', position: 0, setType: 'warmup', targetWeightKg: 40, targetReps: 10, targetDurationS: null, targetDistanceM: null },
        ] },
      ],
    };
    expect(workoutExercisesFromRoutine(routine)).toEqual([
      { exerciseId: 'bench', supersetGroup: null, restSeconds: null, notes: '', sets: [{ setType: 'warmup' }, { setType: 'normal' }] },
      { exerciseId: 'fly', supersetGroup: 1, restSeconds: 60, notes: 'leve', sets: [{ setType: 'normal' }] },
    ]);
  });
});

describe('routineFromWorkout', () => {
  it('cria rotina com alvos iguais aos valores do treino', () => {
    let n = 0;
    const newId = () => `id-${++n}`;
    const workout: WorkoutDetail = {
      id: 'w', routineId: null, name: 'Treino livre', notes: 'n', startedAt: '2026-11-28T09:00:00.000Z', finishedAt: '2026-11-28T10:00:00.000Z',
      exercises: [{ id: 'we', workoutId: 'w', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: 120, notes: '', sets: [
        { id: 's1', workoutExerciseId: 'we', position: 0, setType: 'normal', weightKg: 80, reps: 8, durationS: null, distanceM: null, rpe: 8, completedAt: '2026-11-28T09:10:00.000Z' },
      ] }],
    };
    expect(routineFromWorkout(workout, newId, 3)).toEqual({
      id: 'id-1', name: 'Treino livre', notes: 'n', position: 3,
      exercises: [{ id: 'id-2', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: 120, notes: '', sets: [
        { id: 'id-3', position: 0, setType: 'normal', targetWeightKg: 80, targetReps: 8, targetDurationS: null, targetDistanceM: null },
      ] }],
    });
  });
});
```

Run: `npx jest src/domain` → Expected: FAIL (módulos não existem)

- [ ] **Step 4: Implementar prefill**

`src/domain/prefill.ts`:

```ts
import { isCompleted } from './metrics';
import { byPosition, type RoutineSet, type SetValues, type WorkoutSet } from './types';

const pickValues = (s: SetValues): SetValues => ({
  weightKg: s.weightKg,
  reps: s.reps,
  durationS: s.durationS,
  distanceM: s.distanceM,
});

/** Valores do último treino, indexados pela ordem das séries concluídas. */
export function previousValues(sets: WorkoutSet[]): SetValues[] {
  return [...sets].filter(isCompleted).sort(byPosition).map(pickValues);
}

export function targetValues(s: RoutineSet): SetValues {
  return {
    weightKg: s.targetWeightKg,
    reps: s.targetReps,
    durationS: s.targetDurationS,
    distanceM: s.targetDistanceM,
  };
}

export function placeholderFor(index: number, previous: SetValues[], target: SetValues | null): SetValues | null {
  return previous[index] ?? target ?? null;
}

export function resolveForCompletion(input: SetValues, placeholder: SetValues | null): SetValues {
  return {
    weightKg: input.weightKg ?? placeholder?.weightKg ?? null,
    reps: input.reps ?? placeholder?.reps ?? null,
    durationS: input.durationS ?? placeholder?.durationS ?? null,
    distanceM: input.distanceM ?? placeholder?.distanceM ?? null,
  };
}
```

- [ ] **Step 5: Implementar timer**

`src/domain/rest.ts`:

```ts
import { byPosition, type WorkoutDetail } from './types';

export function restEndsAtFrom(seconds: number, now: Date): string {
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

export function restRemainingSeconds(restEndsAt: string | null, now: Date): number {
  if (restEndsAt === null) return 0;
  const ms = new Date(restEndsAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 1000));
}

export function adjustRestEnd(restEndsAt: string, deltaSeconds: number, now: Date): string | null {
  const end = new Date(restEndsAt).getTime() + deltaSeconds * 1000;
  return end <= now.getTime() ? null : new Date(end).toISOString();
}

/**
 * Segundos de descanso a iniciar após concluir `setId`, ou null se não deve iniciar.
 * Numa supersérie, só o último exercício do grupo (por position) dispara o descanso.
 */
export function restAfterCompletion(w: WorkoutDetail, setId: string, defaultRestSeconds: number): number | null {
  const exercise = w.exercises.find((e) => e.sets.some((s) => s.id === setId));
  if (!exercise) return null;
  if (exercise.supersetGroup !== null) {
    const group = w.exercises.filter((e) => e.supersetGroup === exercise.supersetGroup).sort(byPosition);
    if (group[group.length - 1].id !== exercise.id) return null;
  }
  return exercise.restSeconds ?? defaultRestSeconds;
}
```

- [ ] **Step 6: Implementar cópia de rotinas**

`src/domain/routine-copy.ts`:

```ts
import { byPosition, type NewWorkoutExercise, type RoutineDetail, type WorkoutDetail } from './types';

export function workoutExercisesFromRoutine(r: RoutineDetail): NewWorkoutExercise[] {
  return [...r.exercises].sort(byPosition).map((e) => ({
    exerciseId: e.exerciseId,
    supersetGroup: e.supersetGroup,
    restSeconds: e.restSeconds,
    notes: e.notes,
    sets: [...e.sets].sort(byPosition).map((s) => ({ setType: s.setType })),
  }));
}

export function routineFromWorkout(w: WorkoutDetail, newId: () => string, position: number): RoutineDetail {
  return {
    id: newId(),
    name: w.name,
    notes: w.notes,
    position,
    exercises: [...w.exercises].sort(byPosition).map((e, i) => ({
      id: newId(),
      exerciseId: e.exerciseId,
      position: i,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      notes: e.notes,
      sets: [...e.sets].sort(byPosition).map((s, j) => ({
        id: newId(),
        position: j,
        setType: s.setType,
        targetWeightKg: s.weightKg,
        targetReps: s.reps,
        targetDurationS: s.durationS,
        targetDistanceM: s.distanceM,
      })),
    })),
  };
}
```

Run: `npx jest src/domain` → Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/domain
git commit -m "feat(domain): pré-preenchimento, timer de descanso e cópia de rotinas"
```

---

### Task 6: Repositórios — interfaces, exercícios e rotinas em memória + contrato

**Goal:** Definir as interfaces dos 4 repositórios, a suíte de contrato de exercícios/rotinas e a implementação em memória que passa nela.

**Files:**
- Create: `src/data/repositories/types.ts`
- Create: `src/data/repositories/contract/fixtures.ts`, `src/data/repositories/contract/catalog-contract.ts`
- Create: `src/data/memory/store.ts`, `src/data/memory/exercises.ts`, `src/data/memory/routines.ts`
- Test: `src/data/memory/__tests__/catalog.test.ts`

**Acceptance Criteria:**
- [ ] `ExerciseRepo` lista catálogo global + próprios, ordenados por nome (pt-BR), com busca sem acento/caixa e filtros por músculo e equipamento; arquivados só com `includeArchived`
- [ ] Arquivar exercício do catálogo global lança erro; criar exercício atribui `userId` do usuário
- [ ] `RoutineRepo` salva (upsert substituindo filhos), obtém, lista por `position` e exclui
- [ ] A suíte `describeCatalogContract` passa contra a implementação em memória

**Verify:** `npx jest src/data` → todos passam

**Steps:**

- [ ] **Step 1: Interfaces**

`src/data/repositories/types.ts`:

```ts
import type {
  CompletedSetRecord,
  Exercise,
  NewWorkoutExercise,
  NewWorkoutSet,
  Routine,
  RoutineDetail,
  TrackingType,
  Workout,
  WorkoutDetail,
  WorkoutExercise,
  WorkoutSet,
} from '@/domain/types';

export interface ExerciseFilter {
  query?: string;
  primaryMuscle?: string;
  equipment?: string;
  includeArchived?: boolean;
}

export interface NewExercise {
  name: string;
  trackingType: TrackingType;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
}

export interface ExerciseRepo {
  /** Catálogo global + exercícios do usuário, ordenados por nome. */
  list(filter?: ExerciseFilter): Promise<Exercise[]>;
  get(id: string): Promise<Exercise | null>;
  create(input: NewExercise): Promise<Exercise>;
  /** Só exercícios do usuário. Lança erro para o catálogo global. */
  archive(id: string): Promise<void>;
}

export interface RoutineRepo {
  /** Ordenadas por position. */
  list(): Promise<Routine[]>;
  get(id: string): Promise<RoutineDetail | null>;
  /** Cria ou substitui a rotina inteira, incluindo exercícios e séries. */
  save(detail: RoutineDetail): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface StartWorkoutInput {
  name: string;
  routineId: string | null;
  exercises: NewWorkoutExercise[];
}

export type WorkoutExercisePatch = Partial<Pick<WorkoutExercise, 'position' | 'supersetGroup' | 'restSeconds' | 'notes'>>;
export type WorkoutSetPatch = Partial<Omit<WorkoutSet, 'id' | 'workoutExerciseId'>>;
export type WorkoutPatch = Partial<Pick<Workout, 'name' | 'notes' | 'startedAt' | 'finishedAt'>>;

export interface WorkoutRepo {
  /** Treino não finalizado mais recente (por startedAt), ou null. */
  getActive(): Promise<WorkoutDetail | null>;
  /** Todos os não finalizados, mais recentes primeiro. */
  listUnfinished(): Promise<Workout[]>;
  start(input: StartWorkoutInput): Promise<WorkoutDetail>;
  get(id: string): Promise<WorkoutDetail | null>;
  update(id: string, patch: WorkoutPatch): Promise<void>;
  delete(id: string): Promise<void>;
  addExercise(workoutId: string, input: NewWorkoutExercise): Promise<WorkoutExercise>;
  updateExercise(id: string, patch: WorkoutExercisePatch): Promise<void>;
  removeExercise(id: string): Promise<void>;
  addSet(workoutExerciseId: string, input: NewWorkoutSet): Promise<WorkoutSet>;
  updateSet(id: string, patch: WorkoutSetPatch): Promise<void>;
  removeSet(id: string): Promise<void>;
  /** Finalizados, finishedAt decrescente. `before` filtra finishedAt < before. */
  listFinished(opts: { limit: number; before?: string }): Promise<Workout[]>;
}

export interface StatsRepo {
  /** Séries concluídas do exercício em treinos finalizados, por finishedAt e position crescentes. */
  completedSets(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<CompletedSetRecord[]>;
  /** Séries concluídas do exercício no treino finalizado mais recente que o contém, por position. */
  lastWorkoutSets(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<WorkoutSet[]>;
}

export interface Repos {
  exercises: ExerciseRepo;
  routines: RoutineRepo;
  workouts: WorkoutRepo;
  stats: StatsRepo;
}

export type ReposFactory = (opts: { userId: string; seedExercises: Exercise[] }) => Promise<Repos>;
```

- [ ] **Step 2: Fixtures e suíte de contrato do catálogo**

`src/data/repositories/contract/fixtures.ts`:

```ts
import type { Exercise } from '@/domain/types';

export const USER_ID = '11111111-1111-4111-8111-111111111111';

export const GLOBAL_EXERCISES: Exercise[] = [
  { id: 'aaaaaaaa-0000-4000-8000-000000000001', userId: null, name: 'Supino reto (barra)', trackingType: 'weight_reps', primaryMuscle: 'peito', secondaryMuscles: ['triceps', 'ombros'], equipment: 'barra', archivedAt: null },
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', userId: null, name: 'Barra fixa', trackingType: 'bodyweight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'peso_corporal', archivedAt: null },
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', userId: null, name: 'Prancha', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'peso_corporal', archivedAt: null },
];

export const BENCH_ID = GLOBAL_EXERCISES[0].id;
export const PULLUP_ID = GLOBAL_EXERCISES[1].id;
```

`src/data/repositories/contract/catalog-contract.ts`:

```ts
import type { RoutineDetail } from '@/domain/types';
import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID, USER_ID } from './fixtures';

const routine = (id: string, name: string, position: number): RoutineDetail => ({
  id, name, notes: '', position,
  exercises: [
    { id: `${id}-e1`, exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: 120, notes: '', sets: [
      { id: `${id}-s1`, position: 0, setType: 'warmup', targetWeightKg: 40, targetReps: 10, targetDurationS: null, targetDistanceM: null },
      { id: `${id}-s2`, position: 1, setType: 'normal', targetWeightKg: 80, targetReps: 8, targetDurationS: null, targetDistanceM: null },
    ] },
  ],
});

export function describeCatalogContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — exercícios e rotinas`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES });
    });

    describe('ExerciseRepo', () => {
      it('lista o catálogo ordenado por nome', async () => {
        const list = await repos.exercises.list();
        expect(list.map((e) => e.name)).toEqual(['Barra fixa', 'Prancha', 'Supino reto (barra)']);
      });

      it('busca ignorando acentos e caixa', async () => {
        await repos.exercises.create({ name: 'Elevação lateral (halteres)', trackingType: 'weight_reps', primaryMuscle: 'ombros', secondaryMuscles: [], equipment: 'halteres' });
        expect((await repos.exercises.list({ query: 'ELEVACAO' })).map((e) => e.name)).toEqual(['Elevação lateral (halteres)']);
        expect((await repos.exercises.list({ query: 'supino' })).map((e) => e.id)).toEqual([BENCH_ID]);
      });

      it('filtra por músculo e equipamento', async () => {
        expect((await repos.exercises.list({ primaryMuscle: 'costas' })).map((e) => e.id)).toEqual([PULLUP_ID]);
        expect((await repos.exercises.list({ equipment: 'peso_corporal' })).map((e) => e.name)).toEqual(['Barra fixa', 'Prancha']);
      });

      it('cria exercício do usuário', async () => {
        const created = await repos.exercises.create({ name: 'Remada Pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra' });
        expect(created.userId).toBe(USER_ID);
        expect(created.archivedAt).toBeNull();
        expect(await repos.exercises.get(created.id)).toEqual(created);
      });

      it('arquiva exercício próprio e o oculta da lista padrão', async () => {
        const created = await repos.exercises.create({ name: 'Meu exercício', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum' });
        await repos.exercises.archive(created.id);
        expect((await repos.exercises.list()).some((e) => e.id === created.id)).toBe(false);
        const withArchived = await repos.exercises.list({ includeArchived: true });
        expect(withArchived.find((e) => e.id === created.id)?.archivedAt).not.toBeNull();
      });

      it('não arquiva exercício do catálogo global', async () => {
        await expect(repos.exercises.archive(BENCH_ID)).rejects.toThrow();
      });

      it('get retorna null para id desconhecido', async () => {
        expect(await repos.exercises.get('nao-existe')).toBeNull();
      });
    });

    describe('RoutineRepo', () => {
      it('salva e obtém a rotina completa', async () => {
        const r = routine('r1', 'Push A', 0);
        await repos.routines.save(r);
        expect(await repos.routines.get('r1')).toEqual(r);
      });

      it('lista por position', async () => {
        await repos.routines.save(routine('r2', 'Pull A', 1));
        await repos.routines.save(routine('r1', 'Push A', 0));
        expect((await repos.routines.list()).map((r) => r.name)).toEqual(['Push A', 'Pull A']);
      });

      it('save substitui exercícios e séries', async () => {
        await repos.routines.save(routine('r1', 'Push A', 0));
        const updated: RoutineDetail = {
          ...routine('r1', 'Push A v2', 0),
          exercises: [{ id: 'r1-e9', exerciseId: PULLUP_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
        };
        await repos.routines.save(updated);
        expect(await repos.routines.get('r1')).toEqual(updated);
      });

      it('exclui', async () => {
        await repos.routines.save(routine('r1', 'Push A', 0));
        await repos.routines.delete('r1');
        expect(await repos.routines.get('r1')).toBeNull();
        expect(await repos.routines.list()).toEqual([]);
      });
    });
  });
}
```

- [ ] **Step 3: Teste da implementação em memória (falha)**

`src/data/memory/__tests__/catalog.test.ts`:

```ts
import { describeCatalogContract } from '@/data/repositories/contract/catalog-contract';
import { createMemoryRepos } from '@/data/memory';

describeCatalogContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
```

Run: `npx jest src/data` → Expected: FAIL, `Cannot find module '@/data/memory'`

- [ ] **Step 4: Store e repositórios em memória**

`src/data/memory/store.ts`:

```ts
import type { Exercise, RoutineDetail, WorkoutDetail } from '@/domain/types';

export interface MemoryStore {
  userId: string;
  now: () => Date;
  newId: () => string;
  exercises: Exercise[];
  routines: RoutineDetail[];
  workouts: WorkoutDetail[];
}

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function notFound(kind: string, id: string): Error {
  return new Error(`${kind} não encontrado: ${id}`);
}
```

`src/data/memory/exercises.ts`:

```ts
import { normalizeSearch } from '@/domain/text';
import type { Exercise } from '@/domain/types';
import type { ExerciseFilter, ExerciseRepo, NewExercise } from '../repositories/types';
import { clone, notFound, type MemoryStore } from './store';

export function memoryExerciseRepo(store: MemoryStore): ExerciseRepo {
  const visible = (e: Exercise) => e.userId === null || e.userId === store.userId;

  return {
    async list(filter: ExerciseFilter = {}) {
      const query = filter.query ? normalizeSearch(filter.query) : '';
      return clone(
        store.exercises
          .filter(visible)
          .filter((e) => filter.includeArchived || e.archivedAt === null)
          .filter((e) => !query || normalizeSearch(e.name).includes(query))
          .filter((e) => !filter.primaryMuscle || e.primaryMuscle === filter.primaryMuscle)
          .filter((e) => !filter.equipment || e.equipment === filter.equipment)
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
      );
    },

    async get(id) {
      const found = store.exercises.find((e) => e.id === id && visible(e));
      return found ? clone(found) : null;
    },

    async create(input: NewExercise) {
      const exercise: Exercise = { id: store.newId(), userId: store.userId, ...clone(input), archivedAt: null };
      store.exercises.push(exercise);
      return clone(exercise);
    },

    async archive(id) {
      const found = store.exercises.find((e) => e.id === id && visible(e));
      if (!found) throw notFound('Exercício', id);
      if (found.userId === null) throw new Error('Exercícios do catálogo não podem ser arquivados');
      found.archivedAt = store.now().toISOString();
    },
  };
}
```

`src/data/memory/routines.ts`:

```ts
import { byPosition } from '@/domain/types';
import type { RoutineRepo } from '../repositories/types';
import { clone, type MemoryStore } from './store';

export function memoryRoutineRepo(store: MemoryStore): RoutineRepo {
  return {
    async list() {
      return clone(store.routines)
        .sort(byPosition)
        .map(({ id, name, notes, position }) => ({ id, name, notes, position }));
    },

    async get(id) {
      const found = store.routines.find((r) => r.id === id);
      return found ? clone(found) : null;
    },

    async save(detail) {
      store.routines = store.routines.filter((r) => r.id !== detail.id);
      store.routines.push(clone(detail));
    },

    async delete(id) {
      store.routines = store.routines.filter((r) => r.id !== id);
    },
  };
}
```

`src/data/memory/index.ts` (versão provisória, completada na Task 7):

```ts
import type { Exercise } from '@/domain/types';
import type { Repos } from '../repositories/types';
import { memoryExerciseRepo } from './exercises';
import { memoryRoutineRepo } from './routines';
import { clone, uuidv4, type MemoryStore } from './store';

export interface MemoryReposOptions {
  userId: string;
  seedExercises?: Exercise[];
  now?: () => Date;
  newId?: () => string;
}

export function createMemoryRepos(opts: MemoryReposOptions): Repos {
  const store: MemoryStore = {
    userId: opts.userId,
    now: opts.now ?? (() => new Date()),
    newId: opts.newId ?? uuidv4,
    exercises: clone(opts.seedExercises ?? []),
    routines: [],
    workouts: [],
  };
  return {
    exercises: memoryExerciseRepo(store),
    routines: memoryRoutineRepo(store),
    workouts: undefined as unknown as Repos['workouts'], // implementado na Task 7
    stats: undefined as unknown as Repos['stats'], // implementado na Task 7
  };
}
```

Run: `npx jest src/data` → Expected: PASS
Run: `npx tsc --noEmit` → Expected: sem erros

- [ ] **Step 5: Commit**

```bash
git add src/data
git commit -m "feat(data): interfaces de repositório, contrato do catálogo e repos em memória"
```

---

### Task 7: Repositórios — treinos e estatísticas em memória + contrato

**Goal:** Suíte de contrato de `WorkoutRepo`/`StatsRepo` e implementação em memória que passa nela, completando `createMemoryRepos`.

**Files:**
- Create: `src/data/repositories/contract/workout-contract.ts`
- Create: `src/data/memory/workouts.ts`, `src/data/memory/stats.ts`
- Modify: `src/data/memory/index.ts` (substituir o arquivo inteiro)
- Test: `src/data/memory/__tests__/workouts.test.ts`

**Acceptance Criteria:**
- [ ] `start` cria treino não finalizado com exercícios e séries em posições 0..n e valores nulos quando omitidos
- [ ] `getActive` retorna o não finalizado mais recente; após `update(finishedAt)` retorna null
- [ ] `addExercise`/`addSet` anexam no fim; `updateSet`/`removeSet`/`removeExercise`/`delete` funcionam; id desconhecido rejeita
- [ ] `listFinished` ordena por `finishedAt` decrescente, respeita `limit` e `before`
- [ ] `stats.completedSets` ignora treinos não finalizados e séries não concluídas; `lastWorkoutSets` pega o treino finalizado mais recente com o exercício, respeitando `excludeWorkoutId`
- [ ] Nenhum `undefined as unknown` resta em `src/data/memory/index.ts`

**Verify:** `npx jest src/data && npx tsc --noEmit` → todos passam, sem erros de tipo

**Steps:**

- [ ] **Step 1: Suíte de contrato de treinos**

`src/data/repositories/contract/workout-contract.ts`:

```ts
import type { SetType } from '@/domain/types';
import type { Repos, ReposFactory } from '../types';
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID, USER_ID } from './fixtures';

interface SetSpec {
  weightKg: number;
  reps: number;
  done: boolean;
  setType?: SetType;
}

async function finishedWorkout(repos: Repos, finishedAt: string, exerciseId: string, sets: SetSpec[]): Promise<string> {
  const w = await repos.workouts.start({
    name: 'Treino',
    routineId: null,
    exercises: [{ exerciseId, sets: sets.map((s) => ({ setType: s.setType ?? 'normal', weightKg: s.weightKg, reps: s.reps })) }],
  });
  const ex = w.exercises[0];
  for (let i = 0; i < sets.length; i++) {
    if (sets[i].done) await repos.workouts.updateSet(ex.sets[i].id, { completedAt: finishedAt });
  }
  await repos.workouts.update(w.id, { startedAt: finishedAt, finishedAt });
  return w.id;
}

export function describeWorkoutContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — treinos e estatísticas`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES });
    });

    describe('WorkoutRepo', () => {
      it('start cria treino em andamento com estrutura posicionada', async () => {
        const w = await repos.workouts.start({
          name: 'Push A',
          routineId: null,
          exercises: [
            { exerciseId: BENCH_ID, restSeconds: 120, sets: [{ setType: 'warmup' }, { weightKg: 80, reps: 8 }] },
            { exerciseId: PULLUP_ID, supersetGroup: 1 },
          ],
        });
        expect(w.finishedAt).toBeNull();
        expect(w.exercises.map((e) => [e.exerciseId, e.position, e.supersetGroup, e.restSeconds])).toEqual([
          [BENCH_ID, 0, null, 120],
          [PULLUP_ID, 1, 1, null],
        ]);
        expect(w.exercises[0].sets.map((s) => [s.position, s.setType, s.weightKg, s.reps, s.completedAt])).toEqual([
          [0, 'warmup', null, null, null],
          [1, 'normal', 80, 8, null],
        ]);
        expect(w.exercises[1].sets).toEqual([]);
        expect(await repos.workouts.get(w.id)).toEqual(w);
      });

      it('getActive retorna o não finalizado mais recente', async () => {
        const older = await repos.workouts.start({ name: 'A', routineId: null, exercises: [] });
        const newer = await repos.workouts.start({ name: 'B', routineId: null, exercises: [] });
        await repos.workouts.update(older.id, { startedAt: '2026-11-27T10:00:00.000Z' });
        await repos.workouts.update(newer.id, { startedAt: '2026-11-28T10:00:00.000Z' });
        expect((await repos.workouts.getActive())?.id).toBe(newer.id);
        expect((await repos.workouts.listUnfinished()).map((w) => w.id)).toEqual([newer.id, older.id]);
        await repos.workouts.update(newer.id, { finishedAt: '2026-11-28T11:00:00.000Z' });
        await repos.workouts.update(older.id, { finishedAt: '2026-11-27T11:00:00.000Z' });
        expect(await repos.workouts.getActive()).toBeNull();
      });

      it('adiciona, atualiza e remove exercícios e séries', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{}] }] });
        const added = await repos.workouts.addExercise(w.id, { exerciseId: PULLUP_ID });
        expect(added.position).toBe(1);
        const s = await repos.workouts.addSet(w.exercises[0].id, { weightKg: 60, reps: 10 });
        expect(s.position).toBe(1);
        await repos.workouts.updateSet(s.id, { reps: 12, rpe: 8, completedAt: '2026-11-28T10:00:00.000Z' });
        await repos.workouts.updateExercise(added.id, { notes: 'pegada aberta', supersetGroup: 2 });
        await repos.workouts.removeSet(w.exercises[0].sets[0].id);

        const got = await repos.workouts.get(w.id);
        expect(got?.exercises[0].sets.map((x) => [x.id, x.reps, x.rpe])).toEqual([[s.id, 12, 8]]);
        expect(got?.exercises[1].notes).toBe('pegada aberta');
        expect(got?.exercises[1].supersetGroup).toBe(2);

        await repos.workouts.removeExercise(added.id);
        expect((await repos.workouts.get(w.id))?.exercises).toHaveLength(1);
      });

      it('rejeita ids desconhecidos', async () => {
        await expect(repos.workouts.updateSet('nao-existe', { reps: 1 })).rejects.toThrow();
        await expect(repos.workouts.addSet('nao-existe', {})).rejects.toThrow();
        await expect(repos.workouts.update('nao-existe', { name: 'x' })).rejects.toThrow();
      });

      it('exclui treino', async () => {
        const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [] });
        await repos.workouts.delete(w.id);
        expect(await repos.workouts.get(w.id)).toBeNull();
      });

      it('listFinished ordena, limita e pagina', async () => {
        const a = await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, []);
        const b = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, []);
        const c = await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, []);
        await repos.workouts.start({ name: 'em andamento', routineId: null, exercises: [] });
        expect((await repos.workouts.listFinished({ limit: 10 })).map((w) => w.id)).toEqual([c, b, a]);
        expect((await repos.workouts.listFinished({ limit: 2 })).map((w) => w.id)).toEqual([c, b]);
        expect((await repos.workouts.listFinished({ limit: 10, before: '2026-11-28T10:00:00.000Z' })).map((w) => w.id)).toEqual([b, a]);
      });
    });

    describe('StatsRepo', () => {
      it('completedSets considera só treinos finalizados e séries concluídas', async () => {
        const w1 = await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, [
          { weightKg: 80, reps: 8, done: true },
          { weightKg: 80, reps: 8, done: false },
        ]);
        const w2 = await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 5, done: true }]);
        await repos.workouts.start({ name: 'aberto', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{ weightKg: 999, reps: 1 }] }] });

        const records = await repos.stats.completedSets(BENCH_ID);
        expect(records.map((r) => [r.workoutId, r.set.weightKg])).toEqual([[w1, 80], [w2, 85]]);
        expect(records[0].finishedAt).toBe('2026-11-26T10:00:00.000Z');

        const excluding = await repos.stats.completedSets(BENCH_ID, { excludeWorkoutId: w2 });
        expect(excluding.map((r) => r.workoutId)).toEqual([w1]);
      });

      it('lastWorkoutSets usa o treino finalizado mais recente com o exercício', async () => {
        await finishedWorkout(repos, '2026-11-26T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
        const latest = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [
          { weightKg: 40, reps: 10, done: true, setType: 'warmup' },
          { weightKg: 82.5, reps: 8, done: true },
          { weightKg: 82.5, reps: 8, done: false },
        ]);
        await finishedWorkout(repos, '2026-11-28T10:00:00.000Z', PULLUP_ID, [{ weightKg: 0, reps: 10, done: true }]);

        expect((await repos.stats.lastWorkoutSets(BENCH_ID)).map((s) => [s.setType, s.weightKg])).toEqual([
          ['warmup', 40],
          ['normal', 82.5],
        ]);
        expect((await repos.stats.lastWorkoutSets(BENCH_ID, { excludeWorkoutId: latest })).map((s) => s.weightKg)).toEqual([80]);
        expect(await repos.stats.lastWorkoutSets('sem-historico')).toEqual([]);
      });
    });
  });
}
```

- [ ] **Step 2: Teste da implementação em memória (falha)**

`src/data/memory/__tests__/workouts.test.ts`:

```ts
import { describeWorkoutContract } from '@/data/repositories/contract/workout-contract';
import { createMemoryRepos } from '@/data/memory';

describeWorkoutContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
```

Run: `npx jest src/data/memory/__tests__/workouts.test.ts` → Expected: FAIL (`repos.workouts` é undefined)

- [ ] **Step 3: Implementar WorkoutRepo em memória**

`src/data/memory/workouts.ts`:

```ts
import {
  byPosition,
  type NewWorkoutExercise,
  type NewWorkoutSet,
  type Workout,
  type WorkoutDetail,
  type WorkoutExercise,
  type WorkoutSet,
} from '@/domain/types';
import type { WorkoutRepo } from '../repositories/types';
import { clone, notFound, type MemoryStore } from './store';

const summary = ({ id, routineId, name, notes, startedAt, finishedAt }: WorkoutDetail): Workout => ({
  id, routineId, name, notes, startedAt, finishedAt,
});

const nextPosition = (items: { position: number }[]) =>
  items.length === 0 ? 0 : Math.max(...items.map((i) => i.position)) + 1;

export function memoryWorkoutRepo(store: MemoryStore): WorkoutRepo {
  const buildSet = (workoutExerciseId: string, input: NewWorkoutSet, position: number): WorkoutSet => ({
    id: store.newId(),
    workoutExerciseId,
    position,
    setType: input.setType ?? 'normal',
    weightKg: input.weightKg ?? null,
    reps: input.reps ?? null,
    durationS: input.durationS ?? null,
    distanceM: input.distanceM ?? null,
    rpe: null,
    completedAt: null,
  });

  const buildExercise = (workoutId: string, input: NewWorkoutExercise, position: number): WorkoutExercise => {
    const id = store.newId();
    return {
      id,
      workoutId,
      exerciseId: input.exerciseId,
      position,
      supersetGroup: input.supersetGroup ?? null,
      restSeconds: input.restSeconds ?? null,
      notes: input.notes ?? '',
      sets: (input.sets ?? []).map((s, i) => buildSet(id, s, i)),
    };
  };

  const findWorkout = (id: string) => {
    const w = store.workouts.find((x) => x.id === id);
    if (!w) throw notFound('Treino', id);
    return w;
  };

  const findExercise = (id: string) => {
    for (const w of store.workouts) {
      const e = w.exercises.find((x) => x.id === id);
      if (e) return { workout: w, exercise: e };
    }
    throw notFound('Exercício do treino', id);
  };

  const findSet = (id: string) => {
    for (const w of store.workouts) {
      for (const e of w.exercises) {
        const s = e.sets.find((x) => x.id === id);
        if (s) return { exercise: e, set: s };
      }
    }
    throw notFound('Série', id);
  };

  const sorted = (w: WorkoutDetail): WorkoutDetail => {
    const copy = clone(w);
    copy.exercises.sort(byPosition);
    for (const e of copy.exercises) e.sets.sort(byPosition);
    return copy;
  };

  const unfinished = () =>
    store.workouts.filter((w) => w.finishedAt === null).sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  return {
    async getActive() {
      const [first] = unfinished();
      return first ? sorted(first) : null;
    },

    async listUnfinished() {
      return unfinished().map(summary);
    },

    async start(input) {
      const id = store.newId();
      const workout: WorkoutDetail = {
        id,
        routineId: input.routineId,
        name: input.name,
        notes: '',
        startedAt: store.now().toISOString(),
        finishedAt: null,
        exercises: input.exercises.map((e, i) => buildExercise(id, e, i)),
      };
      store.workouts.push(workout);
      return sorted(workout);
    },

    async get(id) {
      const w = store.workouts.find((x) => x.id === id);
      return w ? sorted(w) : null;
    },

    async update(id, patch) {
      Object.assign(findWorkout(id), clone(patch));
    },

    async delete(id) {
      store.workouts = store.workouts.filter((w) => w.id !== id);
    },

    async addExercise(workoutId, input) {
      const w = findWorkout(workoutId);
      const exercise = buildExercise(workoutId, input, nextPosition(w.exercises));
      w.exercises.push(exercise);
      return clone(exercise);
    },

    async updateExercise(id, patch) {
      Object.assign(findExercise(id).exercise, clone(patch));
    },

    async removeExercise(id) {
      const { workout } = findExercise(id);
      workout.exercises = workout.exercises.filter((e) => e.id !== id);
    },

    async addSet(workoutExerciseId, input) {
      const { exercise } = findExercise(workoutExerciseId);
      const set = buildSet(workoutExerciseId, input, nextPosition(exercise.sets));
      exercise.sets.push(set);
      return clone(set);
    },

    async updateSet(id, patch) {
      Object.assign(findSet(id).set, clone(patch));
    },

    async removeSet(id) {
      const { exercise } = findSet(id);
      exercise.sets = exercise.sets.filter((s) => s.id !== id);
    },

    async listFinished({ limit, before }) {
      return store.workouts
        .filter((w) => w.finishedAt !== null && (before === undefined || w.finishedAt < before))
        .sort((a, b) => (b.finishedAt as string).localeCompare(a.finishedAt as string))
        .slice(0, limit)
        .map(summary);
    },
  };
}
```

- [ ] **Step 4: Implementar StatsRepo em memória**

`src/data/memory/stats.ts`:

```ts
import { isCompleted } from '@/domain/metrics';
import { byPosition, type CompletedSetRecord, type WorkoutDetail, type WorkoutSet } from '@/domain/types';
import type { StatsRepo } from '../repositories/types';
import { clone, type MemoryStore } from './store';

export function memoryStatsRepo(store: MemoryStore): StatsRepo {
  const completedSetsIn = (w: WorkoutDetail, exerciseId: string): WorkoutSet[] =>
    [...w.exercises]
      .sort(byPosition)
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => [...e.sets].sort(byPosition))
      .filter(isCompleted);

  const finishedAsc = (excludeWorkoutId?: string) =>
    store.workouts
      .filter((w) => w.finishedAt !== null && w.id !== excludeWorkoutId)
      .sort((a, b) => (a.finishedAt as string).localeCompare(b.finishedAt as string));

  return {
    async completedSets(exerciseId, opts = {}) {
      const result: CompletedSetRecord[] = [];
      for (const w of finishedAsc(opts.excludeWorkoutId)) {
        for (const set of completedSetsIn(w, exerciseId)) {
          result.push({ workoutId: w.id, finishedAt: w.finishedAt as string, set: clone(set) });
        }
      }
      return result;
    },

    async lastWorkoutSets(exerciseId, opts = {}) {
      const workouts = finishedAsc(opts.excludeWorkoutId).reverse();
      for (const w of workouts) {
        const sets = completedSetsIn(w, exerciseId);
        if (sets.length > 0) return clone(sets);
      }
      return [];
    },
  };
}
```

- [ ] **Step 5: Completar `createMemoryRepos`**

Substitua `src/data/memory/index.ts` inteiro por:

```ts
import type { Exercise } from '@/domain/types';
import type { Repos } from '../repositories/types';
import { memoryExerciseRepo } from './exercises';
import { memoryRoutineRepo } from './routines';
import { memoryStatsRepo } from './stats';
import { clone, uuidv4, type MemoryStore } from './store';
import { memoryWorkoutRepo } from './workouts';

export interface MemoryReposOptions {
  userId: string;
  seedExercises?: Exercise[];
  now?: () => Date;
  newId?: () => string;
}

export function createMemoryRepos(opts: MemoryReposOptions): Repos {
  const store: MemoryStore = {
    userId: opts.userId,
    now: opts.now ?? (() => new Date()),
    newId: opts.newId ?? uuidv4,
    exercises: clone(opts.seedExercises ?? []),
    routines: [],
    workouts: [],
  };
  return {
    exercises: memoryExerciseRepo(store),
    routines: memoryRoutineRepo(store),
    workouts: memoryWorkoutRepo(store),
    stats: memoryStatsRepo(store),
  };
}
```

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS, sem erros de tipo

- [ ] **Step 6: Commit**

```bash
git add src/data
git commit -m "feat(data): contrato e repos em memória de treinos e estatísticas"
```

---

### Task 8: Supabase — schema, RLS e testes pgTAP

**Goal:** Migration com as 8 tabelas da spec, constraints, triggers, RLS por usuário, criação automática de perfil e publicação para o PowerSync, com testes pgTAP de isolamento.

**Files:**
- Create: `supabase/config.toml` (via `supabase init`)
- Create: `supabase/migrations/20261128000000_schema.sql`
- Test: `supabase/tests/rls.test.sql`

**Acceptance Criteria:**
- [ ] `npx supabase db reset` aplica a migration sem erro
- [ ] `npx supabase test db` passa os 9 testes: perfil criado automaticamente; usuário escreve os próprios dados; não grava com `user_id` alheio; não lê dados de outro usuário; vê o catálogo global; não altera nem cria exercício global; constraint de RPE rejeita 5.5
- [ ] A publicação `powersync` inclui as 8 tabelas

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful`

**Steps:**

- [ ] **Step 1: Inicializar Supabase local**

Docker Desktop precisa estar rodando.

```bash
npx supabase init
npx supabase start
```

Expected: `supabase start` imprime API URL, DB URL e anon key. A pasta `supabase/` passa a existir.

- [ ] **Step 2: Escrever os testes pgTAP (falham)**

`supabase/tests/rls.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

-- Setup como superusuário
insert into auth.users (id, email) values
  ('11111111-1111-4111-8111-111111111111', 'a@test.local'),
  ('22222222-2222-4222-8222-222222222222', 'b@test.local');

insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment)
values ('aaaaaaaa-0000-4000-8000-000000000001', null, 'Supino teste', 'weight_reps', 'peito', 'barra');

select is(
  (select count(*)::int from public.profiles where id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')),
  2, 'perfil é criado automaticamente para cada usuário');

-- Usuário A
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';

select lives_ok(
  $$ insert into public.workouts (id, user_id, name, started_at)
     values ('bbbbbbbb-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Push', now());
     insert into public.workout_exercises (id, user_id, workout_id, exercise_id, position)
     values ('bbbbbbbb-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 0);
     insert into public.workout_sets (id, user_id, workout_exercise_id, position, set_type, weight_kg, reps)
     values ('bbbbbbbb-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'bbbbbbbb-0000-4000-8000-000000000002', 0, 'normal', 80, 8); $$,
  'usuário grava os próprios dados');

select throws_ok(
  $$ insert into public.routines (id, user_id, name) values (gen_random_uuid(), '22222222-2222-4222-8222-222222222222', 'Invasão') $$,
  '42501', null, 'não grava com user_id de outro usuário');

select ok((select count(*) from public.exercises where user_id is null) >= 1, 'vê o catálogo global');

update public.exercises set name = 'hack' where user_id is null;
select is((select count(*)::int from public.exercises where name = 'hack'), 0, 'não altera exercício global');

select throws_ok(
  $$ insert into public.exercises (id, user_id, name, tracking_type, primary_muscle, equipment)
     values (gen_random_uuid(), null, 'Global falso', 'weight_reps', 'peito', 'barra') $$,
  '42501', null, 'não cria exercício global');

select throws_ok(
  $$ update public.workout_sets set rpe = 5.5 where id = 'bbbbbbbb-0000-4000-8000-000000000003' $$,
  '23514', null, 'RPE fora da faixa viola constraint');

-- Usuário B
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';

select is((select count(*)::int from public.workout_sets), 0, 'não lê séries de outro usuário');
select is((select count(*)::int from public.profiles), 1, 'só vê o próprio perfil');

select * from finish();
rollback;
```

Run: `npx supabase test db` → Expected: FAIL (tabelas não existem)

- [ ] **Step 3: Migration do schema**

`supabase/migrations/20261128000000_schema.sql`:

```sql
-- Funções utilitárias -------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Perfis ----------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  unit_system text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  default_rest_seconds integer not null default 90 check (default_rest_seconds between 0 and 3600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

-- Exercícios ------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade, -- null = catálogo global
  name text not null check (length(trim(name)) > 0),
  tracking_type text not null check (tracking_type in ('weight_reps', 'bodyweight_reps', 'duration', 'distance_duration')),
  primary_muscle text not null,
  secondary_muscles text[] not null default '{}',
  equipment text not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exercises_user_id_idx on public.exercises (user_id);

-- Rotinas ---------------------------------------------------------------------
create table public.routines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  notes text not null default '',
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routines_user_id_idx on public.routines (user_id);

create table public.routine_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  routine_id uuid not null references public.routines (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position integer not null default 0,
  superset_group integer,
  rest_seconds integer check (rest_seconds is null or rest_seconds >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routine_exercises_user_id_idx on public.routine_exercises (user_id);
create index routine_exercises_routine_id_idx on public.routine_exercises (routine_id);

create table public.routine_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  routine_exercise_id uuid not null references public.routine_exercises (id) on delete cascade,
  position integer not null default 0,
  set_type text not null default 'normal' check (set_type in ('normal', 'warmup', 'drop', 'failure')),
  target_weight_kg numeric(7, 2),
  target_reps integer check (target_reps is null or target_reps >= 0),
  target_duration_s integer check (target_duration_s is null or target_duration_s >= 0),
  target_distance_m numeric(9, 2) check (target_distance_m is null or target_distance_m >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routine_sets_user_id_idx on public.routine_sets (user_id);
create index routine_sets_routine_exercise_id_idx on public.routine_sets (routine_exercise_id);

-- Treinos ---------------------------------------------------------------------
create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  routine_id uuid references public.routines (id) on delete set null,
  name text not null default '',
  notes text not null default '',
  started_at timestamptz not null,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (finished_at is null or finished_at >= started_at)
);
create index workouts_user_id_idx on public.workouts (user_id);

create table public.workout_exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position integer not null default 0,
  superset_group integer,
  rest_seconds integer check (rest_seconds is null or rest_seconds >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_exercises_user_id_idx on public.workout_exercises (user_id);
create index workout_exercises_workout_id_idx on public.workout_exercises (workout_id);
create index workout_exercises_exercise_id_idx on public.workout_exercises (exercise_id);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  workout_exercise_id uuid not null references public.workout_exercises (id) on delete cascade,
  position integer not null default 0,
  set_type text not null default 'normal' check (set_type in ('normal', 'warmup', 'drop', 'failure')),
  weight_kg numeric(7, 2),
  reps integer check (reps is null or reps >= 0),
  duration_s integer check (duration_s is null or duration_s >= 0),
  distance_m numeric(9, 2) check (distance_m is null or distance_m >= 0),
  rpe numeric(3, 1) check (rpe is null or (rpe between 6 and 10 and rpe * 2 = floor(rpe * 2))),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_sets_user_id_idx on public.workout_sets (user_id);
create index workout_sets_workout_exercise_id_idx on public.workout_sets (workout_exercise_id);

-- RLS -------------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

alter table public.exercises enable row level security;
create policy exercises_select on public.exercises for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy exercises_insert on public.exercises for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy exercises_update on public.exercises for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy exercises_delete on public.exercises for delete to authenticated
  using (user_id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['routines', 'routine_exercises', 'routine_sets', 'workouts', 'workout_exercises', 'workout_sets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner', t);
  end loop;
end $$;

-- updated_at automático ---------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'exercises', 'routines', 'routine_exercises', 'routine_sets', 'workouts', 'workout_exercises', 'workout_sets'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
  end loop;
end $$;

-- Replicação para o PowerSync ---------------------------------------------------
create publication powersync for table
  public.profiles, public.exercises,
  public.routines, public.routine_exercises, public.routine_sets,
  public.workouts, public.workout_exercises, public.workout_sets;
```

- [ ] **Step 4: Aplicar e testar**

Run: `npx supabase db reset && npx supabase test db`
Expected: `rls.test.sql .. ok` e `All tests successful.`

Se o teste da constraint de RPE retornar `42501` em vez de `23514`, a linha não está visível para o usuário A. Confirme que o `lives_ok` anterior passou.

- [ ] **Step 5: Commit**

```bash
git add supabase
git commit -m "feat(db): schema, RLS por usuário e testes pgTAP"
```

---

### Task 9: Supabase — catálogo global de exercícios

**Goal:** Migration com o catálogo global em PT-BR (111 exercícios), com músculo, equipamento e tipo.

**Files:**
- Create: `supabase/migrations/20261128000100_exercise_catalog.sql`
- Test: `supabase/tests/catalog.test.sql`

**Acceptance Criteria:**
- [ ] Após `db reset`, o catálogo global tem 111 exercícios: 84 `weight_reps`, 15 `bodyweight_reps`, 6 `duration`, 6 `distance_duration`
- [ ] Não há nomes duplicados no catálogo
- [ ] Os testes pgTAP da Task 8 continuam passando

**Verify:** `npx supabase db reset && npx supabase test db` → `All tests successful.` (rls + catalog)

**Vocabulário fixo** (o app usa estas chaves para filtros e rótulos):
- Músculos: `peito`, `costas`, `ombros`, `biceps`, `triceps`, `antebraco`, `abdomen`, `quadriceps`, `posterior`, `gluteos`, `panturrilha`, `trapezio`, `lombar`, `corpo_inteiro`, `cardio`
- Equipamentos: `barra`, `halteres`, `maquina`, `polia`, `peso_corporal`, `kettlebell`, `smith`, `nenhum`

**Steps:**

- [ ] **Step 1: Teste do catálogo (falha)**

`supabase/tests/catalog.test.sql`:

```sql
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select is((select count(*)::int from public.exercises where user_id is null), 111, 'catálogo tem 111 exercícios');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'weight_reps'), 84, '84 weight_reps');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'bodyweight_reps'), 15, '15 bodyweight_reps');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'duration'), 6, '6 duration');
select is((select count(*)::int from public.exercises where user_id is null and tracking_type = 'distance_duration'), 6, '6 distance_duration');
select is(
  (select count(*)::int from (select name from public.exercises where user_id is null group by name having count(*) > 1) d),
  0, 'sem nomes duplicados');

select * from finish();
rollback;
```

Run: `npx supabase test db` → Expected: FAIL em `catalog.test.sql` (0 exercícios)

- [ ] **Step 2: Escrever a migration**

`supabase/migrations/20261128000100_exercise_catalog.sql`:

```sql
insert into public.exercises (user_id, name, tracking_type, primary_muscle, secondary_muscles, equipment)
select null, name, tracking_type, primary_muscle, secondary_muscles, equipment
from (values
  -- Peito
  ('Supino reto (barra)', 'weight_reps', 'peito', array['triceps','ombros'], 'barra'),
  ('Supino reto (halteres)', 'weight_reps', 'peito', array['triceps','ombros'], 'halteres'),
  ('Supino inclinado (barra)', 'weight_reps', 'peito', array['ombros','triceps'], 'barra'),
  ('Supino inclinado (halteres)', 'weight_reps', 'peito', array['ombros','triceps'], 'halteres'),
  ('Supino declinado (barra)', 'weight_reps', 'peito', array['triceps'], 'barra'),
  ('Supino reto (máquina)', 'weight_reps', 'peito', array['triceps','ombros'], 'maquina'),
  ('Supino inclinado (Smith)', 'weight_reps', 'peito', array['ombros','triceps'], 'smith'),
  ('Crucifixo (halteres)', 'weight_reps', 'peito', array['ombros'], 'halteres'),
  ('Crucifixo inclinado (halteres)', 'weight_reps', 'peito', array['ombros'], 'halteres'),
  ('Crucifixo (máquina)', 'weight_reps', 'peito', array['ombros'], 'maquina'),
  ('Crossover (polia)', 'weight_reps', 'peito', array['ombros'], 'polia'),
  ('Flexão de braço', 'bodyweight_reps', 'peito', array['triceps','ombros'], 'peso_corporal'),
  ('Paralelas (peito)', 'bodyweight_reps', 'peito', array['triceps','ombros'], 'peso_corporal'),
  ('Pullover (halter)', 'weight_reps', 'peito', array['costas'], 'halteres'),
  -- Costas e trapézio
  ('Barra fixa', 'bodyweight_reps', 'costas', array['biceps'], 'peso_corporal'),
  ('Barra fixa supinada', 'bodyweight_reps', 'costas', array['biceps'], 'peso_corporal'),
  ('Puxada frontal (polia)', 'weight_reps', 'costas', array['biceps'], 'polia'),
  ('Puxada supinada (polia)', 'weight_reps', 'costas', array['biceps'], 'polia'),
  ('Puxada triângulo (polia)', 'weight_reps', 'costas', array['biceps'], 'polia'),
  ('Remada curvada (barra)', 'weight_reps', 'costas', array['biceps','lombar'], 'barra'),
  ('Remada unilateral (halter)', 'weight_reps', 'costas', array['biceps'], 'halteres'),
  ('Remada baixa (polia)', 'weight_reps', 'costas', array['biceps'], 'polia'),
  ('Remada cavalinho (barra T)', 'weight_reps', 'costas', array['biceps'], 'barra'),
  ('Remada (máquina)', 'weight_reps', 'costas', array['biceps'], 'maquina'),
  ('Pulldown braços estendidos (polia)', 'weight_reps', 'costas', array['triceps'], 'polia'),
  ('Levantamento terra (barra)', 'weight_reps', 'costas', array['posterior','gluteos','lombar'], 'barra'),
  ('Hiperextensão lombar', 'bodyweight_reps', 'lombar', array['gluteos','posterior'], 'peso_corporal'),
  ('Encolhimento (barra)', 'weight_reps', 'trapezio', array[]::text[], 'barra'),
  ('Encolhimento (halteres)', 'weight_reps', 'trapezio', array[]::text[], 'halteres'),
  -- Ombros
  ('Desenvolvimento (barra)', 'weight_reps', 'ombros', array['triceps'], 'barra'),
  ('Desenvolvimento (halteres)', 'weight_reps', 'ombros', array['triceps'], 'halteres'),
  ('Desenvolvimento (máquina)', 'weight_reps', 'ombros', array['triceps'], 'maquina'),
  ('Desenvolvimento Arnold (halteres)', 'weight_reps', 'ombros', array['triceps'], 'halteres'),
  ('Elevação lateral (halteres)', 'weight_reps', 'ombros', array[]::text[], 'halteres'),
  ('Elevação lateral (polia)', 'weight_reps', 'ombros', array[]::text[], 'polia'),
  ('Elevação lateral (máquina)', 'weight_reps', 'ombros', array[]::text[], 'maquina'),
  ('Elevação frontal (halteres)', 'weight_reps', 'ombros', array['peito'], 'halteres'),
  ('Crucifixo invertido (halteres)', 'weight_reps', 'ombros', array['costas','trapezio'], 'halteres'),
  ('Crucifixo invertido (máquina)', 'weight_reps', 'ombros', array['costas','trapezio'], 'maquina'),
  ('Face pull (polia)', 'weight_reps', 'ombros', array['trapezio'], 'polia'),
  ('Remada alta (barra)', 'weight_reps', 'ombros', array['trapezio'], 'barra'),
  -- Bíceps e antebraço
  ('Rosca direta (barra)', 'weight_reps', 'biceps', array['antebraco'], 'barra'),
  ('Rosca direta (barra W)', 'weight_reps', 'biceps', array['antebraco'], 'barra'),
  ('Rosca alternada (halteres)', 'weight_reps', 'biceps', array['antebraco'], 'halteres'),
  ('Rosca martelo (halteres)', 'weight_reps', 'biceps', array['antebraco'], 'halteres'),
  ('Rosca concentrada (halter)', 'weight_reps', 'biceps', array[]::text[], 'halteres'),
  ('Rosca Scott (barra W)', 'weight_reps', 'biceps', array[]::text[], 'barra'),
  ('Rosca Scott (máquina)', 'weight_reps', 'biceps', array[]::text[], 'maquina'),
  ('Rosca (polia)', 'weight_reps', 'biceps', array['antebraco'], 'polia'),
  ('Rosca inclinada (halteres)', 'weight_reps', 'biceps', array[]::text[], 'halteres'),
  ('Rosca de punho (barra)', 'weight_reps', 'antebraco', array[]::text[], 'barra'),
  ('Rosca inversa (barra)', 'weight_reps', 'antebraco', array['biceps'], 'barra'),
  -- Tríceps
  ('Tríceps corda (polia)', 'weight_reps', 'triceps', array[]::text[], 'polia'),
  ('Tríceps barra (polia)', 'weight_reps', 'triceps', array[]::text[], 'polia'),
  ('Tríceps testa (barra W)', 'weight_reps', 'triceps', array[]::text[], 'barra'),
  ('Tríceps francês (halter)', 'weight_reps', 'triceps', array[]::text[], 'halteres'),
  ('Tríceps coice (halter)', 'weight_reps', 'triceps', array[]::text[], 'halteres'),
  ('Supino fechado (barra)', 'weight_reps', 'triceps', array['peito','ombros'], 'barra'),
  ('Paralelas (tríceps)', 'bodyweight_reps', 'triceps', array['peito','ombros'], 'peso_corporal'),
  ('Mergulho no banco', 'bodyweight_reps', 'triceps', array['peito'], 'peso_corporal'),
  ('Tríceps (máquina)', 'weight_reps', 'triceps', array[]::text[], 'maquina'),
  -- Quadríceps
  ('Agachamento livre (barra)', 'weight_reps', 'quadriceps', array['gluteos','posterior','lombar'], 'barra'),
  ('Agachamento frontal (barra)', 'weight_reps', 'quadriceps', array['gluteos','abdomen'], 'barra'),
  ('Agachamento (Smith)', 'weight_reps', 'quadriceps', array['gluteos'], 'smith'),
  ('Agachamento goblet (halter)', 'weight_reps', 'quadriceps', array['gluteos'], 'halteres'),
  ('Agachamento búlgaro (halteres)', 'weight_reps', 'quadriceps', array['gluteos'], 'halteres'),
  ('Leg press 45°', 'weight_reps', 'quadriceps', array['gluteos','posterior'], 'maquina'),
  ('Leg press horizontal', 'weight_reps', 'quadriceps', array['gluteos'], 'maquina'),
  ('Hack squat (máquina)', 'weight_reps', 'quadriceps', array['gluteos'], 'maquina'),
  ('Cadeira extensora', 'weight_reps', 'quadriceps', array[]::text[], 'maquina'),
  ('Afundo (halteres)', 'weight_reps', 'quadriceps', array['gluteos'], 'halteres'),
  ('Passada andando (halteres)', 'weight_reps', 'quadriceps', array['gluteos'], 'halteres'),
  ('Agachamento (peso corporal)', 'bodyweight_reps', 'quadriceps', array['gluteos'], 'peso_corporal'),
  -- Posterior e glúteos
  ('Stiff (barra)', 'weight_reps', 'posterior', array['gluteos','lombar'], 'barra'),
  ('Levantamento terra romeno (halteres)', 'weight_reps', 'posterior', array['gluteos','lombar'], 'halteres'),
  ('Mesa flexora', 'weight_reps', 'posterior', array[]::text[], 'maquina'),
  ('Cadeira flexora', 'weight_reps', 'posterior', array[]::text[], 'maquina'),
  ('Flexora em pé (máquina)', 'weight_reps', 'posterior', array[]::text[], 'maquina'),
  ('Good morning (barra)', 'weight_reps', 'posterior', array['lombar','gluteos'], 'barra'),
  ('Elevação pélvica (barra)', 'weight_reps', 'gluteos', array['posterior'], 'barra'),
  ('Elevação pélvica (máquina)', 'weight_reps', 'gluteos', array['posterior'], 'maquina'),
  ('Glúteo coice (polia)', 'weight_reps', 'gluteos', array[]::text[], 'polia'),
  ('Cadeira abdutora', 'weight_reps', 'gluteos', array[]::text[], 'maquina'),
  ('Cadeira adutora', 'weight_reps', 'quadriceps', array[]::text[], 'maquina'),
  -- Panturrilha
  ('Panturrilha em pé (máquina)', 'weight_reps', 'panturrilha', array[]::text[], 'maquina'),
  ('Panturrilha sentado (máquina)', 'weight_reps', 'panturrilha', array[]::text[], 'maquina'),
  ('Panturrilha no leg press', 'weight_reps', 'panturrilha', array[]::text[], 'maquina'),
  -- Abdômen
  ('Abdominal crunch', 'bodyweight_reps', 'abdomen', array[]::text[], 'peso_corporal'),
  ('Abdominal na polia', 'weight_reps', 'abdomen', array[]::text[], 'polia'),
  ('Abdominal infra', 'bodyweight_reps', 'abdomen', array[]::text[], 'peso_corporal'),
  ('Elevação de pernas na barra', 'bodyweight_reps', 'abdomen', array['antebraco'], 'peso_corporal'),
  ('Prancha', 'duration', 'abdomen', array['ombros'], 'peso_corporal'),
  ('Prancha lateral', 'duration', 'abdomen', array['ombros'], 'peso_corporal'),
  ('Abdominal oblíquo', 'bodyweight_reps', 'abdomen', array[]::text[], 'peso_corporal'),
  ('Abdominal (máquina)', 'weight_reps', 'abdomen', array[]::text[], 'maquina'),
  ('Roda abdominal', 'bodyweight_reps', 'abdomen', array['ombros'], 'peso_corporal'),
  ('Russian twist', 'bodyweight_reps', 'abdomen', array[]::text[], 'peso_corporal'),
  -- Corpo inteiro
  ('Kettlebell swing', 'weight_reps', 'corpo_inteiro', array['gluteos','posterior'], 'kettlebell'),
  ('Clean (barra)', 'weight_reps', 'corpo_inteiro', array['trapezio','quadriceps'], 'barra'),
  ('Thruster (barra)', 'weight_reps', 'corpo_inteiro', array['quadriceps','ombros'], 'barra'),
  ('Burpee', 'bodyweight_reps', 'corpo_inteiro', array['peito','quadriceps'], 'peso_corporal'),
  ('Farmer''s walk (halteres)', 'duration', 'corpo_inteiro', array['antebraco','trapezio'], 'halteres'),
  ('Agachamento isométrico na parede', 'duration', 'quadriceps', array['gluteos'], 'peso_corporal'),
  -- Cardio
  ('Corrida (esteira)', 'distance_duration', 'cardio', array[]::text[], 'maquina'),
  ('Corrida (rua)', 'distance_duration', 'cardio', array[]::text[], 'nenhum'),
  ('Caminhada (esteira)', 'distance_duration', 'cardio', array[]::text[], 'maquina'),
  ('Bicicleta ergométrica', 'distance_duration', 'cardio', array['quadriceps'], 'maquina'),
  ('Remo ergômetro', 'distance_duration', 'cardio', array['costas'], 'maquina'),
  ('Elíptico', 'distance_duration', 'cardio', array[]::text[], 'maquina'),
  ('Escada (simulador)', 'duration', 'cardio', array['gluteos'], 'maquina'),
  ('Pular corda', 'duration', 'cardio', array['panturrilha'], 'nenhum')
) as catalog (name, tracking_type, primary_muscle, secondary_muscles, equipment);
```

- [ ] **Step 3: Aplicar e verificar**

Run: `npx supabase db reset && npx supabase test db` → Expected: `All tests successful.` (rls.test.sql e catalog.test.sql)

- [ ] **Step 4: Commit**

```bash
git add supabase
git commit -m "feat(db): catálogo global de exercícios em PT-BR"
```

---

### Task 10: Sync rules do PowerSync e guia de setup

**Goal:** Definir os buckets do PowerSync (dados do usuário + catálogo global) e documentar como subir Supabase e PowerSync para o Plano 2.

**Files:**
- Create: `powersync/sync-rules.yaml`
- Create: `docs/setup.md`

**Acceptance Criteria:**
- [ ] `sync-rules.yaml` tem bucket `user_data`, parametrizado por `request.user_id()`, com as 8 tabelas (perfil por `id`, demais por `user_id`), e bucket global `global_catalog` com `exercises WHERE user_id IS NULL`
- [ ] `docs/setup.md` lista os passos para criar o projeto Supabase, aplicar migrations, criar a instância PowerSync, colar as sync rules e configurar variáveis `.env`
- [ ] As sync rules são aceitas pelo validador do dashboard do PowerSync (passo manual, registrado no commit ou no `docs/setup.md`)

**Verify:** Manual: colar `powersync/sync-rules.yaml` no dashboard do PowerSync → "Validate" sem erros.

**Steps:**

- [ ] **Step 1: Sync rules**

`powersync/sync-rules.yaml`:

```yaml
# Cada usuário recebe apenas os próprios dados; todos recebem o catálogo global.
bucket_definitions:
  user_data:
    parameters: SELECT request.user_id() AS user_id
    data:
      - SELECT * FROM profiles WHERE id = bucket.user_id
      - SELECT * FROM exercises WHERE user_id = bucket.user_id
      - SELECT * FROM routines WHERE user_id = bucket.user_id
      - SELECT * FROM routine_exercises WHERE user_id = bucket.user_id
      - SELECT * FROM routine_sets WHERE user_id = bucket.user_id
      - SELECT * FROM workouts WHERE user_id = bucket.user_id
      - SELECT * FROM workout_exercises WHERE user_id = bucket.user_id
      - SELECT * FROM workout_sets WHERE user_id = bucket.user_id

  global_catalog:
    data:
      - SELECT * FROM exercises WHERE user_id IS NULL
```

Observação para o Plano 2: o PowerSync entrega `text[]` (`secondary_muscles`) como texto JSON (`'["triceps","ombros"]'`). O adaptador faz `JSON.parse` na leitura e envia array no upload.

- [ ] **Step 2: Guia de setup**

`docs/setup.md`:

````markdown
# Setup do backend

## Local (desenvolvimento e testes)

1. Docker Desktop rodando.
2. `npx supabase start`. Anote API URL, anon key e DB URL.
3. `npx supabase db reset` aplica `supabase/migrations/` (schema + catálogo).
4. `npx supabase test db` roda os testes de RLS.

## Nuvem

### Supabase
1. Crie um projeto em https://supabase.com (região mais próxima, ex.: São Paulo).
2. `npx supabase link --project-ref <ref>` e `npx supabase db push` aplicam as migrations.
3. Em Authentication → Providers, mantenha **Email** habilitado. Para uso pessoal, desative "Confirm email" se quiser entrar sem confirmar.

### PowerSync
1. Crie uma conta em https://powersync.com e uma instância conectada ao Postgres do Supabase (use a connection string *direct*, não o pooler). A publicação `powersync` já é criada pela migration.
2. Em Client Auth, habilite **Supabase Auth** (o PowerSync valida o JWT do Supabase).
3. Cole `powersync/sync-rules.yaml` em Sync Rules → Validate → Deploy.

### Variáveis do app (`.env`, fora do git)
```
EXPO_PUBLIC_SUPABASE_URL=<url do projeto>
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
EXPO_PUBLIC_POWERSYNC_URL=<url da instância PowerSync>
```
A anon key é pública por design (protegida por RLS). Nunca coloque a service role key no app.
````

- [ ] **Step 3: Validar as sync rules**

Manual: com a instância PowerSync criada, cole o YAML e clique em Validate. Corrija qualquer erro apontado. Se a instância ainda não existir, deixe este passo registrado como pendente no topo de `docs/setup.md` (`> Pendente: validar sync rules no dashboard`) e siga. O Plano 2 começa por ele.

- [ ] **Step 4: Rodar tudo e commitar**

Run: `npx jest && npx tsc --noEmit` → Expected: todos passam

```bash
git add powersync docs/setup.md
git commit -m "feat(sync): sync rules do PowerSync e guia de setup"
```

---

## Cobertura da spec neste plano

| Spec | Onde |
|---|---|
| §3 Stack | Tasks 0, 1, 8 |
| §4 Arquitetura e fronteiras | Tasks 2–7 (domínio sem I/O, repos por interface) |
| §5 Modelo de dados e regras | Tasks 2–5 (domínio), 8 (Postgres) |
| §5 Métricas e recordes | Task 4 |
| §5 Pré-preenchimento | Task 5 |
| §7 Tokens visuais | Task 0 |
| §8 Lógica do timer | Task 5 (agendamento de notificações fica no Plano 3) |
| §9 RLS e sync rules | Tasks 8, 10 (auth e conector no Plano 2) |
| §10 Validação | Task 3 (fila e descarte de erros no Plano 2) |
| §11 Testes 1, 2 (memória) e 4 | Tasks 2–9 |
| §12 Risco do WASM | Task 1 |

Ficam para os Planos 2–4: adaptador PowerSync e contrato contra ele, auth, conector de upload, indicador de sync, todas as telas, notificações, gráficos, checklist E2E.
