# App de Treinos — Plano 3: Treino

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar as telas usadas na academia. O plano entrega:
- a aba Treino: iniciar treino vazio, lista de rotinas (iniciar, criar, editar, excluir) e banner do treino em andamento;
- o editor de rotinas, com superséries e alvos por série;
- a tela Treino Ativo: tabela por exercício com "Anterior", placeholders, ✓ que aceita o placeholder, tipos de série, superséries e salvamento a cada alteração;
- o timer de descanso persistido numa tabela local-only, com notificação local no mobile e som/notificação na web;
- a tela de resumo ao finalizar, com recordes batidos;
- a fonte Inter, um kit de UI do Dark atlético e ícones nas abas;
- ids gerados com `expo-crypto`.

**Architecture:**
- **Lógica pura primeiro.** Tudo que decide algo (rascunho de rotina, view model do treino ativo, conclusão de série, superséries, entrada numérica com vírgula, resumo e recordes) mora em módulos puros testados com Jest. As telas só ligam esses módulos aos repositórios.
- **`useLiveQuery(query, deps)`** roda uma consulta sobre `Repos` e a refaz a cada `repos.subscribe`. Toda tela lê por ele e escreve direto nos repositórios: cada alteração é persistida na hora (spec §6.2), o que dá recuperação de crash de graça.
- **Contexto de dados injetável.** `DataContext` sai do `DataProvider` para um módulo sem PowerSync. Os testes de componente (React Native Testing Library) montam as telas com `createMemoryRepos` pelo mesmo contexto que `useData()` lê.
- **Timer de descanso** = linha única numa tabela **local-only** `active_session` (`rest_ends_at`), exposta como `repos.restTimer`. A tela mostra `rest_ends_at − agora`. Notificações ficam atrás de `RestNotifier` (nativo via `expo-notifications`, web via Notification API + Web Audio, fake nos testes).
- **Navegação:** um grupo protegido `app/(app)` monta o `DataProvider` uma vez e contém as abas e as telas cheias (`workout/[id]`, `summary/[id]`, `routine/new`, `routine/[id]`).

**Tech Stack:** Expo SDK 58, Expo Router (rotas tipadas), TypeScript, PowerSync 1.58 (`localOnly`), Jest (`jest-expo`), React Native Testing Library, `expo-crypto`, `expo-notifications`, `@expo-google-fonts/inter` + `expo-font`, `@expo/vector-icons` (Ionicons).

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md` (§5 regras, pré-preenchimento e métricas; §6 telas; §7 visual; §8 timer). **Notas herdadas:** `docs/superpowers/plans/notas-para-plano-2.md`.

---

## Contexto para quem executa

- **Planos 1 e 2 concluídos:** domínio (`src/domain`), interfaces e contratos (`src/data/repositories`), memória (`src/data/memory`), adaptador SQL (`src/data/sql`), PowerSync (`src/data/powersync`), auth e um Perfil mínimo. **244 testes passando** antes deste plano.
- **Leia o cabeçalho de `src/data/repositories/types.ts` antes de começar.** Timestamps canônicos (`toISOString()`), patches (`undefined` mantém, `null` limpa), ids desconhecidos e isolamento por usuário valem para tudo aqui.
- **Fronteira das telas:** telas e componentes importam `useData` de `@/data/DataContext`, **nunca** de `@/data/DataProvider` nem de `@/data/powersync/*`. Assim os testes de componente não carregam o PowerSync. (`app/(app)/(tabs)/profile.tsx` continua importando de `DataProvider`, que reexporta `useData`.)
- **Domínio que este plano usa (não altere a semântica):**
  - `previousValues(await stats.lastWorkoutSets(exId, { excludeWorkoutId }))` e depois `placeholderFor(i, previous, target)`; `resolveForCompletion` no ✓; `validateSet` + `visibleFields`/`requiredFields`.
  - `restAfterCompletion` (regra da supersérie), `restEndsAtFrom`, `restRemainingSeconds`, `adjustRestEnd`.
  - `workoutVolume`, `countCompletedSets`, `computeRecords`, `newRecords`.
  - `workoutExercisesFromRoutine` copia só a estrutura (tipo de série). **Os alvos da rotina não vão para o treino:** ficam num snapshot em memória tirado no início (notas: editar a rotina no meio do treino não muda os placeholders).
- **Testes de componente (RNTL):** use sempre `await` em `render`, `renderHook`, `fireEvent.*`, `rerender` e `unmount`. Na v13 eles são síncronos (o `await` não atrapalha); na v14 são assíncronos. Use as consultas `getBy*/findBy*/queryBy*` e `toBeTruthy()/toBeNull()`, sem matchers extras.
- **`Alert` não funciona no react-native-web.** Toda confirmação usa `ConfirmDialog` (Modal do RN, que funciona nas três plataformas).
- **Fonte Inter:** cada peso é uma família (`Inter_400Regular`, `Inter_600SemiBold`...). `fontWeight` não troca o arquivo da fonte. Use `AppText`/`typography` do tema e nunca `fontWeight` com Inter.
- **Rotas tipadas** (`experiments.typedRoutes`): `.expo/types/router.d.ts` (ignorado pelo git) não se atualiza sozinho fora do servidor de desenvolvimento. Depois de criar ou mover rotas, regenere antes do `tsc` com:
  ```bash
  npx expo customize tsconfig.json && npx tsc --noEmit
  ```
  `expo customize tsconfig.json` roda a mesma geração de tipos do `expo start` (`startTypeScriptServices`) **sem** subir o Metro: gera `.expo/types/router.d.ts` e `expo-env.d.ts`, confere o `tsconfig.json` (que já tem os `include` certos, então não muda) e termina sozinho, sem prompt. Não use `expo start` (com ou sem `CI=1`/`timeout`) para isso: o Metro fica rodando e o comando é frágil no Git Bash. `npx expo export --platform web` (nas Tasks 4, 9 e 13) valida o bundle web, mas não gera os tipos. Como `.expo/` não vai para o git, num clone ou worktree novo rode `npx expo customize tsconfig.json` uma vez antes do primeiro `tsc`. Use `router.push({ pathname: '/workout/[id]', params: { id } })` em vez de montar a string.
- **Ambiente:** Windows, comandos no **Git Bash** com `npx` (o PowerShell bloqueia `.ps1`). Sem Android SDK: a verificação é web (Chrome ou Opera; o navegador embutido do app de desenvolvimento não roda SharedWorker) + testes. Android/iOS ficam para depois, manualmente.
- **APIs a conferir no `.d.ts` instalado** (o código abaixo é a melhor versão conhecida; ajuste à API real e registre no commit): `expo-notifications` (SDK 58), `@testing-library/react-native`, `@expo-google-fonts/inter`, `expo-crypto`, opções das abas do expo-router.

### Decisões tomadas neste plano

- **`restTimer` fica em `Repos`** (não num serviço à parte). Motivos: usa o mesmo banco por usuário (apagado no logout por `disconnectAndClear`, que limpa também tabelas local-only), entra no mesmo `subscribe` que o `useLiveQuery` já escuta, e ganha implementação em memória e contrato como os outros repositórios.
- **`LOCAL_ONLY_TABLES` é um export separado de `TABLES`.** Assim o upload, a paridade com o servidor e o schema sincronizado nem enxergam `active_session`. O schema do PowerSync marca essas tabelas com `localOnly: true`, e o driver de teste as cria.
- **Seletor de exercícios é um `Modal`**, não uma rota: o editor de rotina e o treino ativo recebem o resultado por callback, sem passar parâmetros entre telas.
- **Remover série:** segurar o número da série (com confirmação). **Reordenar séries fica fora deste plano**, embora a spec §6.2 o liste ("adicionar, remover e reordenar séries e exercícios"): as séries de um exercício são equivalentes e reordená-las equivale a editar valores (o tipo muda tocando no número). Reordenar **exercícios** entra (setas no editor de rotina; Subir/Descer no menu do cartão do treino ativo). Se o uso mostrar falta, reordenar séries entra num plano futuro com `updateSet({ position })`.
- **Treinos não finalizados de outros aparelhos** aparecem na aba Treino ("Treinos não finalizados", com abrir e descartar) até o Histórico existir no Plano 4.
- **Séries não concluídas ficam no treino finalizado** (o "Anterior" da spec §5 já trata série não concluída do treino anterior).

## Estrutura de arquivos

```
package.json                                     Dependências novas; jest.setupFiles
app.json                                         Plugin expo-notifications (via npx expo install, Task 0)
src/testing/jest-setup.ts                        Mock global de expo-crypto nos testes
src/testing/render.tsx                           testRepos, TestProviders, renderWithData
src/testing/fake-rest-notifier.ts                RestNotifier falso que registra chamadas
src/services/ids.ts                              appNewId() via expo-crypto
src/data/DataContext.tsx                         DataState, DataContext, DataContextProvider, useData
src/data/DataProvider.tsx                        (mod.) usa DataContextProvider; reexporta useData
src/data/powersync/synced-data.ts                (mod.) injeta newId (expo-crypto) em createSqlRepos
src/data/useLiveQuery.ts                         Consulta reativa sobre Repos
src/data/sql/schema-def.ts                       (mod.) LOCAL_ONLY_TABLES (active_session)
src/data/powersync/schema.ts                     (mod.) tabelas local-only com localOnly: true
src/data/powersync/powersync-sql-db.ts           (mod.) onChange observa também as local-only
src/data/sql/testing/node-sqlite.ts              (mod.) cria as tabelas local-only
src/data/repositories/types.ts                   (mod.) RestTimerState, RestTimerRepo, Repos.restTimer
src/data/repositories/rest-timer-rules.ts        canonicalRestEnd (validação compartilhada)
src/data/repositories/contract/rest-timer-contract.ts   Contrato do timer
src/data/memory/rest-timer.ts                    RestTimerRepo em memória
src/data/memory/store.ts, index.ts               (mod.) estado e factory
src/data/sql/rest-timer.ts                       RestTimerRepo SQL (tabela active_session)
src/data/sql/index.ts                            (mod.) restTimer
src/domain/units.ts                              (mod.) exporta METERS_PER_MILE
src/features/workout/set-fields.ts               Entrada/saída de campos (vírgula, kg/lb, m:ss), rótulos, tipos de série
src/features/supersets.ts                        Normalizar, ligar/separar e mover (genérico)
src/features/routines/routine-draft.ts           Reducer puro do rascunho de rotina
src/features/routines/RoutineEditor.tsx          Editor de rotina (criar, editar, excluir)
src/features/routines/RoutineExerciseCard.tsx    Cartão de exercício do editor
src/features/exercises/labels.ts                 Rótulos PT-BR de músculos e equipamentos
src/features/exercises/ExercisePicker.tsx        Modal de busca e seleção múltipla
src/features/workout/active-logic.ts             View model, ✓, edição, superséries, estatísticas (puro)
src/features/workout/start-workout.ts            Iniciar, snapshot de alvos, descartar
src/features/workout/useActiveWorkout.ts         Hook que liga a lógica aos repos e ao timer
src/features/workout/summary.ts                  Resumo e recordes batidos
src/features/workout/components/FieldCell.tsx    Célula numérica que grava ao sair
src/features/workout/components/SetBadge.tsx     Número/A/D/F da série
src/features/workout/components/SetRow.tsx       Linha da série no treino ativo
src/features/workout/components/ExerciseCard.tsx Cartão do exercício no treino ativo
src/features/workout/components/WorkoutHeader.tsx Cabeçalho com duração, volume, séries e Finalizar
src/features/workout/components/RestBar.tsx      Barra do descanso (−15s, +15s, Pular)
src/features/workout/components/ActiveWorkoutView.tsx Tela Treino Ativo (sem router)
src/features/workout/components/WorkoutSummaryView.tsx Tela de resumo (sem router)
src/features/home/WorkoutHome.tsx                Aba Treino (sem router)
src/features/home/RoutineCard.tsx                Cartão de rotina
src/features/home/ActiveWorkoutBanner.tsx        Banner do treino em andamento
src/services/rest-notifier/types.ts              RestNotifier, noopRestNotifier, REST_CONTENT
src/services/rest-notifier/native-notifier.ts    Núcleo nativo (testável, API injetada)
src/services/rest-notifier/web-notifier.ts       Núcleo web (testável, ambiente injetado)
src/services/rest-notifier/index.ts|.native.ts|.web.ts  createRestNotifier por plataforma
src/services/rest-notifier/RestNotifierContext.ts Contexto + useRestNotifier
src/services/rest-notifier/RestNotifierProvider.tsx Provider com o notificador real
src/ui/theme.ts                                  (mod.) fontes, tipografia, tabular, cores de supersérie
src/ui/useNow.ts                                 Relógio que re-renderiza por intervalo
src/ui/components/*.tsx                          AppText, Button, IconButton, Card, TextField, NumericField, Chip, ScreenContainer, ConfirmDialog, EmptyState
app/_layout.tsx                                  (mod.) carrega Inter; guarda protege (app)
app/(app)/_layout.tsx                            DataProvider + RestNotifierProvider + Stack
app/(app)/(tabs)/*                               (movido de app/(tabs)) abas com ícones
app/(app)/(tabs)/index.tsx                       Aba Treino
app/(app)/routine/new.tsx, [id].tsx              Editor de rotina
app/(app)/workout/[id].tsx                       Treino Ativo
app/(app)/summary/[id].tsx                       Resumo
```

Testes ficam em `__tests__/` ao lado do código. Os de componente usam `.tsx`.

---
### Task 0: Dependências, ids do app, contexto de dados injetável e `useLiveQuery`

**Goal:** Instalar as dependências do plano, gerar ids com `expo-crypto` no app, separar o contexto de dados do PowerSync para que os testes injetem repositórios em memória, e criar o hook `useLiveQuery` com testes.

**Files:**
- Modify: `package.json` (dependências e `jest.setupFiles`), `package-lock.json`, `app.json` (plugin `expo-notifications`, acrescentado pelo `npx expo install`), `src/data/DataProvider.tsx`, `src/data/powersync/synced-data.ts`
- Create: `src/testing/jest-setup.ts`, `src/services/ids.ts`, `src/data/DataContext.tsx`, `src/testing/render.tsx`, `src/data/useLiveQuery.ts`
- Test: `src/services/__tests__/ids.test.ts`, `src/data/powersync/__tests__/synced-data-ids.test.ts`, `src/data/__tests__/useLiveQuery.test.tsx`

**Acceptance Criteria:**
- [ ] `expo-crypto`, `expo-notifications`, `@expo-google-fonts/inter`, `@expo/vector-icons` e `@testing-library/react-native` (dev) estão no `package.json`, instalados com `npx expo install`; `app.json` tem `"expo-notifications"` em `plugins`.
- [ ] `appNewId()` delega a `randomUUID` do `expo-crypto`; `openSyncedData` cria os repositórios com esse gerador (injetável em `SyncedDataDeps.newId`).
- [ ] `DataContext.tsx` não importa nada de PowerSync em runtime; `useData()` fora do provider lança `useData fora de DataProvider`.
- [ ] `useLiveQuery` carrega, recarrega após mutação, descarta respostas fora de ordem, expõe erro mantendo o último dado, refaz quando `deps` muda e cancela a assinatura ao desmontar.
- [ ] Todos os testes anteriores continuam passando.

**Verify:** `npx jest && npx tsc --noEmit` → todos passam, nenhum erro de tipo

**Steps:**

- [ ] **Step 1: Instalar dependências**

```bash
npx expo install expo-crypto expo-notifications @expo-google-fonts/inter @expo/vector-icons
npx expo install @testing-library/react-native -- --save-dev
```

Se o npm avisar de peer dependency do RNTL (ex.: `react-test-renderer` na v13), instale a versão indicada com `npx expo install <pacote> -- --save-dev`, casando com a versão do `react` (19.3.0).

O `npx expo install` acrescenta sozinho ao `plugins` do `app.json` os pacotes que têm config plugin (aqui, `expo-notifications`). Confira que `app.json` ficou com `"expo-notifications"` na lista `plugins` (depois de `"expo-router"`); se não ficou, acrescente à mão. Isso registra a permissão `POST_NOTIFICATIONS` do Android 13+ no build nativo; a web ignora. Não acrescente outros plugins além dos que o `expo install` puser.

No bloco `"jest"` do `package.json`, acrescente `setupFiles` (o Jest concatena com os do preset `jest-expo`):

```json
"jest": {
  "preset": "jest-expo",
  "setupFiles": ["<rootDir>/src/testing/jest-setup.ts"],
  "moduleNameMapper": {
    "^@/(.*)$": "<rootDir>/src/$1"
  },
  "testPathIgnorePatterns": [
    "/node_modules/",
    "/supabase/"
  ]
}
```

`src/testing/jest-setup.ts`:

```ts
// Carregado antes de cada arquivo de teste (package.json → jest.setupFiles).
// expo-crypto depende de módulo nativo; nos testes, os ids vêm do gerador do domínio.
jest.mock('expo-crypto', () => {
  const { newId } = jest.requireActual('@/domain/id') as typeof import('@/domain/id');
  return { randomUUID: jest.fn(() => newId()) };
});
```

- [ ] **Step 2: Testes de ids (falham)**

`src/services/__tests__/ids.test.ts`:

```ts
import { randomUUID } from 'expo-crypto';
import { appNewId } from '@/services/ids';

describe('appNewId', () => {
  it('delega ao randomUUID do expo-crypto', () => {
    jest.mocked(randomUUID).mockReturnValueOnce('3b241101-e2bb-4255-8caf-4136c566a962');
    expect(appNewId()).toBe('3b241101-e2bb-4255-8caf-4136c566a962');
  });

  it('gera UUIDs v4 distintos', () => {
    const a = appNewId();
    const b = appNewId();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
```

`src/data/powersync/__tests__/synced-data-ids.test.ts`:

```ts
import type { AbstractPowerSyncDatabase, PowerSyncBackendConnector } from '@powersync/common';
import { openSyncedDataWith, type SyncedDataDeps } from '@/data/powersync/synced-data';

// Os padrões de produção (Supabase, env, banco nativo) não carregam no Jest; o teste injeta tudo.
jest.mock('@/services/supabase', () => ({ supabase: {} }));
jest.mock('@/services/env', () => ({ env: { powersyncUrl: 'http://x' } }));
jest.mock('@/services/last-user', () => ({ clearLastUser: jest.fn() }));
jest.mock('@/data/powersync/open-database', () => ({ openDatabase: jest.fn() }));

function fakeDb() {
  const executed: unknown[][] = [];
  const db = {
    init: async () => undefined,
    connect: async () => undefined,
    close: async () => undefined,
    execute: async (_sql: string, params: unknown[] = []) => {
      executed.push(params);
      return {};
    },
    getAll: async () => [],
    getOptional: async () => null,
    writeTransaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
    onChange: () => () => undefined,
    registerListener: () => () => undefined,
    currentStatus: { connected: false, dataFlowStatus: {} },
    getUploadQueueStats: async () => ({ count: 0 }),
  };
  return { db, executed };
}

describe('openSyncedDataWith — ids', () => {
  it('cria registros com o gerador de ids injetado', async () => {
    const { db, executed } = fakeDb();
    const deps: SyncedDataDeps = {
      openDatabase: () => db as unknown as AbstractPowerSyncDatabase,
      connector: () => ({}) as PowerSyncBackendConnector,
      signOut: async () => ({ ok: true }),
      clearLastUser: async () => undefined,
      newId: () => 'id-fixo',
      log: () => undefined,
    };
    const data = await openSyncedDataWith(deps, 'u1');
    const created = await data.repos.exercises.create({
      name: 'Meu exercício', trackingType: 'weight_reps', primaryMuscle: 'peito', secondaryMuscles: [], equipment: 'barra',
    });
    expect(created.id).toBe('id-fixo');
    expect(executed[0][0]).toBe('id-fixo');
  });
});
```

Run: `npx jest src/services src/data/powersync` → Expected: FAIL (`@/services/ids` não existe; `newId` não existe em `SyncedDataDeps`)

- [ ] **Step 3: Implementar ids e injeção no synced-data**

`src/services/ids.ts`:

```ts
import { randomUUID } from 'expo-crypto';

/** UUID v4 com gerador criptográfico (nativo no mobile, `crypto.randomUUID` na web). */
export function appNewId(): string {
  return randomUUID();
}
```

Confira em `node_modules/expo-crypto/build/*.d.ts` que `randomUUID(): string` é exportado (síncrono) no SDK 58.

Em `src/data/powersync/synced-data.ts`:
1. Acrescente o import `import { appNewId } from '@/services/ids';`.
2. Em `SyncedDataDeps`, acrescente o campo:

```ts
  /** Gerador de ids dos registros novos. Padrão: `appNewId` (expo-crypto). */
  newId?: () => string;
```

3. Em `defaultDeps`, acrescente `newId: appNewId,`.
4. Troque a criação dos repositórios por:

```ts
  const repos = createSqlRepos({ db: sqlDb, userId, newId: deps.newId });
```

O `newId` do domínio (`src/domain/id.ts`) continua como padrão de `createSqlRepos` e `createMemoryRepos`, usado nos testes.

Run: `npx jest src/services src/data/powersync` → Expected: PASS. Se `synced-data.test.ts` passar a falhar ao carregar `expo-crypto`, confira se o `setupFiles` foi lido (`npx jest --showConfig | grep setupFiles`).

- [ ] **Step 4: Separar o contexto de dados**

`src/data/DataContext.tsx`:

```tsx
import { createContext, useContext, type ReactNode } from 'react';
import type { SignOutResult } from './powersync/synced-data';
import type { SyncLabel } from './powersync/sync-label';
import type { Repos } from './repositories/types';

/**
 * Contexto lido pelas telas. Fica separado do `DataProvider` (que abre o PowerSync) para que os
 * testes montem as telas com repositórios em memória. Os imports acima são só de tipo.
 */
export interface DataState {
  repos: Repos;
  syncLabel: SyncLabel;
  /** Última mensagem de erro do sync (download/upload), ou null. */
  syncError: string | null;
  /** Ver `SyncedData.signOutAndClear`: sem `force`, devolve `pending` se há alterações não enviadas. */
  signOutAndClear: (opts?: { force?: boolean }) => Promise<SignOutResult>;
}

export const DataContext = createContext<DataState | null>(null);

export function DataContextProvider({ value, children }: { value: DataState; children: ReactNode }) {
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataState {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData fora de DataProvider');
  return value;
}
```

`src/data/DataProvider.tsx` (substitua inteiro):

```tsx
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { colors, spacing } from '@/ui/theme';
import { DataContextProvider, type DataState } from './DataContext';
import { openSyncedData, type SyncedData, type SyncLabel } from './powersync/synced-data';

export { useData } from './DataContext';

const center = { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.xl } as const;

/** Use com `key={userId}`: cada usuário tem o próprio banco, e trocar de usuário remonta tudo. */
export function DataProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [data, setData] = useState<SyncedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState<SyncLabel>('offline');
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let opened: SyncedData | null = null;
    openSyncedData(userId).then(
      (d) => {
        if (cancelled) {
          void d.close().catch(() => undefined);
          return;
        }
        opened = d;
        setData(d);
      },
      (e) => {
        console.warn('[data] falha ao abrir o banco local', e);
        if (!cancelled) setError('Não foi possível abrir os dados locais. Recarregue o app.');
      },
    );
    return () => {
      cancelled = true;
      if (opened) void opened.close().catch(() => undefined);
    };
  }, [userId]);

  useEffect(() => data?.subscribeLabel(setLabel), [data]);
  useEffect(() => data?.subscribeSyncError(setSyncError), [data]);

  const value = useMemo<DataState | null>(
    () => (data ? { repos: data.repos, syncLabel: label, syncError, signOutAndClear: data.signOutAndClear } : null),
    [data, label, syncError],
  );

  if (error) {
    return (
      <View style={center}>
        <Text style={{ color: colors.danger, textAlign: 'center' }}>{error}</Text>
      </View>
    );
  }
  if (!value) {
    return (
      <View style={center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return <DataContextProvider value={value}>{children}</DataContextProvider>;
}
```

`src/testing/render.tsx` (helper dos testes de componente; a Task 9 acrescenta o notificador):

```tsx
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { DataContextProvider, type DataState } from '@/data/DataContext';
import { createMemoryRepos } from '@/data/memory';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import type { Repos } from '@/data/repositories/types';

/** Repositórios em memória com o catálogo de teste (supino, barra fixa, prancha). */
export function testRepos(opts: { now?: () => Date } = {}): Repos {
  return createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, now: opts.now });
}

export function testDataState(repos: Repos): DataState {
  return { repos, syncLabel: 'sincronizado', syncError: null, signOutAndClear: async () => ({ status: 'done' }) };
}

export function TestProviders({ repos, children }: { repos: Repos; children: ReactNode }) {
  return <DataContextProvider value={testDataState(repos)}>{children}</DataContextProvider>;
}

/** Renderiza `ui` com os repositórios (em memória por padrão) no mesmo contexto que `useData()` lê. */
export async function renderWithData(ui: ReactElement, opts: { repos?: Repos } = {}) {
  const repos = opts.repos ?? testRepos();
  const view = await render(<TestProviders repos={repos}>{ui}</TestProviders>);
  return { ...view, repos };
}
```

- [ ] **Step 5: Testes do `useLiveQuery` (falham)**

`src/data/__tests__/useLiveQuery.test.tsx`:

```tsx
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useData } from '@/data/DataContext';
import type { Repos } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { TestProviders, testRepos } from '@/testing/render';

const wrapperFor = (repos: Repos) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <TestProviders repos={repos}>{children}</TestProviders>;
  };

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const emptyRoutine = (id: string, name: string, position: number) => ({ id, name, notes: '', position, exercises: [] });

describe('useLiveQuery', () => {
  it('carrega e recarrega depois de uma mutação', async () => {
    const repos = testRepos();
    const { result } = await renderHook(() => useLiveQuery((r) => r.routines.list(), []), { wrapper: wrapperFor(repos) });
    await waitFor(() => expect(result.current.data).toEqual([]));
    expect(result.current.loading).toBe(false);
    await act(async () => {
      await repos.routines.save(emptyRoutine('r1', 'A', 0));
    });
    await waitFor(() => expect(result.current.data?.map((r) => r.name)).toEqual(['A']));
    expect(result.current.error).toBeNull();
  });

  it('descarta respostas antigas que chegam fora de ordem', async () => {
    const repos = testRepos();
    const calls: Deferred<string>[] = [];
    const query = () => {
      const d = deferred<string>();
      calls.push(d);
      return d.promise;
    };
    const { result } = await renderHook(() => useLiveQuery(query, []), { wrapper: wrapperFor(repos) });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => {
      await repos.profile.update({ displayName: 'x' });
    });
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(async () => {
      calls[1].resolve('nova');
    });
    await waitFor(() => expect(result.current.data).toBe('nova'));
    await act(async () => {
      calls[0].resolve('velha');
    });
    expect(result.current.data).toBe('nova');
  });

  it('expõe o erro e mantém o último dado', async () => {
    const repos = testRepos();
    let fail = false;
    const query = async () => {
      if (fail) throw new Error('falhou');
      return 1;
    };
    const { result } = await renderHook(() => useLiveQuery(query, []), { wrapper: wrapperFor(repos) });
    await waitFor(() => expect(result.current.data).toBe(1));
    fail = true;
    await act(async () => {
      await repos.profile.update({ displayName: 'x' });
    });
    await waitFor(() => expect(result.current.error?.message).toBe('falhou'));
    expect(result.current.data).toBe(1);
  });

  it('refaz a consulta quando as dependências mudam', async () => {
    const repos = testRepos();
    await repos.routines.save(emptyRoutine('r1', 'A', 0));
    await repos.routines.save(emptyRoutine('r2', 'B', 1));
    const { result, rerender } = await renderHook(
      ({ id }: { id: string }) => useLiveQuery((r) => r.routines.get(id), [id]),
      { wrapper: wrapperFor(repos), initialProps: { id: 'r1' } },
    );
    await waitFor(() => expect(result.current.data?.name).toBe('A'));
    await rerender({ id: 'r2' });
    await waitFor(() => expect(result.current.data?.name).toBe('B'));
  });

  it('cancela a assinatura ao desmontar', async () => {
    const repos = testRepos();
    const off = jest.fn();
    const subscribe = jest.fn((listener: () => void) => {
      const inner = repos.subscribe(listener);
      return () => {
        off();
        inner();
      };
    });
    const spied: Repos = { ...repos, subscribe };
    const { unmount } = await renderHook(() => useLiveQuery((r) => r.routines.list(), []), { wrapper: wrapperFor(spied) });
    await waitFor(() => expect(subscribe).toHaveBeenCalledTimes(1));
    await unmount();
    expect(off).toHaveBeenCalledTimes(1);
  });
});

describe('useData', () => {
  it('lança fora do provider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(async () => {
      await renderHook(() => useData());
    }).rejects.toThrow('useData fora de DataProvider');
    spy.mockRestore();
  });
});
```

Run: `npx jest src/data/__tests__/useLiveQuery.test.tsx` → Expected: FAIL (`@/data/useLiveQuery` não existe)

- [ ] **Step 6: Implementar `useLiveQuery`**

`src/data/useLiveQuery.ts`:

```ts
import { useEffect, useState, type DependencyList } from 'react';
import { useData } from './DataContext';
import type { Repos } from './repositories/types';

export interface LiveQueryResult<T> {
  /** Último resultado; `undefined` até a primeira resposta (e depois de `deps` mudar). */
  data: T | undefined;
  error: Error | null;
  /** true enquanto uma consulta está em voo (inclusive recargas, que mantêm `data`). */
  loading: boolean;
}

const initial = <T,>(): LiveQueryResult<T> => ({ data: undefined, error: null, loading: true });

/**
 * Roda `query` sobre os repositórios e a refaz a cada mudança notificada por `repos.subscribe`.
 * - Só a consulta mais recente é aplicada: respostas antigas que chegam depois são descartadas.
 * - Nada é aplicado depois de desmontar; a assinatura é cancelada.
 * - Mudar `deps` limpa `data` e refaz a consulta. `query` deve usar só o que está em `deps`.
 * Para "carregando pela primeira vez", teste `data === undefined` (não `loading`).
 */
export function useLiveQuery<T>(query: (repos: Repos) => Promise<T>, deps: DependencyList): LiveQueryResult<T> {
  const { repos } = useData();
  const [state, setState] = useState<LiveQueryResult<T>>(initial);

  useEffect(() => {
    let active = true;
    let latest = 0;
    setState(initial<T>());
    const run = () => {
      const ticket = ++latest;
      setState((prev) => (prev.loading ? prev : { ...prev, loading: true }));
      query(repos).then(
        (data) => {
          if (active && ticket === latest) setState({ data, error: null, loading: false });
        },
        (e: unknown) => {
          if (!active || ticket !== latest) return;
          const error = e instanceof Error ? e : new Error(String(e));
          setState((prev) => ({ data: prev.data, error, loading: false }));
        },
      );
    };
    run();
    const off = repos.subscribe(run);
    return () => {
      active = false;
      off();
    };
    // `query` é recriada a cada render; quem chama declara em `deps` tudo o que ela usa.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repos, ...deps]);

  return state;
}
```

`initial` com `<T,>` (vírgula) evita que o parser leia `<T>` como JSX caso o arquivo vire `.tsx`; em `.ts` também é válido.

Run: `npx jest && npx tsc --noEmit` → Expected: PASS (todos, inclusive os 244 anteriores)

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json app.json src/testing/jest-setup.ts src/testing/render.tsx src/services/ids.ts src/services/__tests__/ids.test.ts src/data/DataContext.tsx src/data/DataProvider.tsx src/data/powersync/synced-data.ts src/data/powersync/__tests__/synced-data-ids.test.ts src/data/useLiveQuery.ts src/data/__tests__/useLiveQuery.test.tsx
git commit -m "feat(data): ids via expo-crypto, contexto de dados injetável e useLiveQuery

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 1: Tabela local-only `active_session` e `RestTimerRepo`

**Goal:** Persistir o fim do descanso (`rest_ends_at`) numa tabela local-only do PowerSync, exposta como `repos.restTimer`, com contrato rodando em memória e em SQL.

**Files:**
- Modify: `src/data/sql/schema-def.ts`, `src/data/powersync/schema.ts`, `src/data/powersync/powersync-sql-db.ts`, `src/data/sql/testing/node-sqlite.ts`, `src/data/repositories/types.ts`, `src/data/memory/store.ts`, `src/data/memory/index.ts`, `src/data/sql/index.ts`
- Create: `src/data/repositories/rest-timer-rules.ts`, `src/data/repositories/contract/rest-timer-contract.ts`, `src/data/memory/rest-timer.ts`, `src/data/sql/rest-timer.ts`
- Test: `src/data/memory/__tests__/rest-timer.test.ts`, `src/data/sql/__tests__/rest-timer.test.ts`, `src/data/powersync/__tests__/schema.test.ts` (mod.), `src/data/powersync/__tests__/schema-parity.test.ts` (mod.), `src/data/sql/__tests__/node-sqlite.test.ts` (mod.)

**Acceptance Criteria:**
- [ ] `LOCAL_ONLY_TABLES = { active_session: { workout_id, rest_ends_at } }` é exportado à parte de `TABLES`; `TABLES` não muda.
- [ ] `appSchema` contém as tabelas de `TABLES` (com `localOnly` false) e `active_session` com `localOnly` true; o teste de paridade afirma que `active_session` não existe no servidor.
- [ ] `createNodeSqliteDb()` cria também `active_session`; `powerSyncSqlDb.onChange` observa as tabelas local-only.
- [ ] `repos.restTimer`: `get()` começa `null`; `set` guarda (forma canônica), substitui (um descanso por aparelho) e rejeita horário inválido sem alterar nada; `clear` é idempotente; mutações notificam `subscribe`. O contrato passa em memória e em SQL.

**Verify:** `npx jest src/data && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Interface e regra compartilhada**

Em `src/data/repositories/types.ts`, antes de `export interface Repos`:

```ts
/** Descanso em andamento NESTE aparelho (tabela local-only, nunca sincronizada; spec §8). */
export interface RestTimerState {
  workoutId: string;
  /** Fim do descanso, ISO canônico. O tempo exibido é `restEndsAt − agora`. */
  restEndsAt: string;
}

export interface RestTimerRepo {
  /** Descanso atual, ou null. */
  get(): Promise<RestTimerState | null>;
  /** Substitui o descanso atual (há no máximo um por aparelho). Rejeita `restEndsAt` inválido sem alterar nada. */
  set(state: RestTimerState): Promise<void>;
  /** Remove o descanso. Idempotente. */
  clear(): Promise<void>;
}
```

e acrescente `restTimer: RestTimerRepo;` em `Repos` (depois de `profile`).

`src/data/repositories/rest-timer-rules.ts`:

```ts
/** Valida e normaliza o fim do descanso para `toISOString()`. Lança se não for uma data. */
export function canonicalRestEnd(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Fim de descanso inválido: ${value}`);
  return date.toISOString();
}
```

- [ ] **Step 2: Contrato e testes (falham)**

`src/data/repositories/contract/rest-timer-contract.ts`:

```ts
import type { Repos, ReposFactory } from '../types';
import { SEED_EXERCISES, USER_ID } from './fixtures';
import { eventually } from './helpers';

export function describeRestTimerContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — timer de descanso`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('começa vazio', async () => {
      expect(await repos.restTimer.get()).toBeNull();
    });

    it('guarda na forma canônica e substitui o anterior', async () => {
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30Z' });
      expect(await repos.restTimer.get()).toEqual({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await repos.restTimer.set({ workoutId: 'w2', restEndsAt: '2026-11-28T10:05:00.000Z' });
      expect(await repos.restTimer.get()).toEqual({ workoutId: 'w2', restEndsAt: '2026-11-28T10:05:00.000Z' });
    });

    it('rejeita horário inválido sem alterar o atual', async () => {
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await expect(repos.restTimer.set({ workoutId: 'w2', restEndsAt: 'depois' })).rejects.toThrow();
      expect(await repos.restTimer.get()).toEqual({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
    });

    it('limpa de forma idempotente', async () => {
      await repos.restTimer.clear();
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await repos.restTimer.clear();
      await repos.restTimer.clear();
      expect(await repos.restTimer.get()).toBeNull();
    });

    it('notifica assinantes', async () => {
      let calls = 0;
      const off = repos.subscribe(() => calls++);
      await repos.restTimer.set({ workoutId: 'w1', restEndsAt: '2026-11-28T10:01:30.000Z' });
      await eventually(() => calls > 0);
      const afterSet = calls;
      await repos.restTimer.clear();
      await eventually(() => calls > afterSet);
      off();
    });
  });
}
```

`src/data/memory/__tests__/rest-timer.test.ts`:

```ts
import { createMemoryRepos } from '@/data/memory';
import { describeRestTimerContract } from '@/data/repositories/contract/rest-timer-contract';

describeRestTimerContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
```

`src/data/sql/__tests__/rest-timer.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeRestTimerContract } from '@/data/repositories/contract/rest-timer-contract';

describeRestTimerContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});
```

Atualize `src/data/powersync/__tests__/schema.test.ts` (substitua inteiro):

```ts
import { appSchema } from '@/data/powersync/schema';
import { INDEXES, LOCAL_ONLY_TABLES, TABLES, type TableName } from '@/data/sql/schema-def';

const ALL: Record<string, Record<string, string>> = { ...TABLES, ...LOCAL_ONLY_TABLES };

describe('appSchema', () => {
  it('espelha schema-def (tabelas sincronizadas e local-only)', () => {
    const tables = appSchema.tables;
    expect(tables.map((t) => t.name).sort()).toEqual(Object.keys(ALL).sort());
    for (const table of tables) {
      const def = ALL[table.name];
      expect(table.columns.map((c) => c.name).sort()).toEqual(Object.keys(def).sort());
      for (const column of table.columns) {
        // Column.type é `ColumnType | undefined` ('TEXT' | 'INTEGER' | 'REAL').
        expect(column.type?.toLowerCase()).toBe(def[column.name]);
      }
      expect(table.localOnly).toBe(table.name in LOCAL_ONLY_TABLES);
      const expected = INDEXES[table.name as TableName] ?? {};
      expect(table.indexes.map((i) => i.name).sort()).toEqual(Object.keys(expected).sort());
      for (const index of table.indexes) {
        expect(index.columns.map((c) => c.name)).toEqual(expected[index.name]);
        expect(index.columns.every((c) => c.ascending)).toBe(true);
      }
    }
  });

  it('valida (nomes de tabela e coluna aceitos pelo PowerSync)', () => {
    expect(() => appSchema.validate()).not.toThrow();
  });
});
```

Em `src/data/powersync/__tests__/schema-parity.test.ts`, troque o import de `schema-def` por `import { LOCAL_ONLY_TABLES, TABLES } from '@/data/sql/schema-def';` e acrescente, dentro do `describe`, depois do `it.each`:

```ts
  it('tabelas local-only não existem no servidor (nunca sincronizam)', () => {
    for (const table of Object.keys(LOCAL_ONLY_TABLES)) expect(server.has(table)).toBe(false);
  });
```

(O `it.each` já percorre só `TABLES`, então as local-only ficam fora da paridade de colunas.)

Em `src/data/sql/__tests__/node-sqlite.test.ts`, troque o import por `import { LOCAL_ONLY_TABLES, TABLES } from '@/data/sql/schema-def';` e a expectativa do primeiro teste por:

```ts
    expect(rows.map((r) => r.name)).toEqual([...Object.keys(TABLES), ...Object.keys(LOCAL_ONLY_TABLES)].sort());
```

Run: `npx jest src/data` → Expected: FAIL (`restTimer` indefinido, `LOCAL_ONLY_TABLES` não exportado)

- [ ] **Step 3: Schema local-only**

Em `src/data/sql/schema-def.ts`, depois de `export type TableName = keyof typeof TABLES;`:

```ts
/**
 * Tabelas só locais (PowerSync `localOnly`): nunca sobem nem descem no sync. Ficam fora de
 * `TABLES` para que o upload, a paridade com o servidor e o schema sincronizado nem as vejam.
 * `active_session` tem uma linha só (id fixo): o descanso em andamento deste aparelho (spec §8).
 */
export const LOCAL_ONLY_TABLES = {
  active_session: { workout_id: 'text', rest_ends_at: 'text' },
} as const satisfies Record<string, TableDef>;

export type LocalTableName = keyof typeof LOCAL_ONLY_TABLES;
```

`src/data/powersync/schema.ts` (substitua inteiro):

```ts
import { column, Schema, Table } from '@powersync/common';
import {
  INDEXES, LOCAL_ONLY_TABLES, TABLES,
  type ColumnType, type LocalTableName, type TableDef, type TableName,
} from '../sql/schema-def';

const toColumn = (type: ColumnType) => (type === 'text' ? column.text : type === 'integer' ? column.integer : column.real);

const columnsOf = (def: TableDef) => Object.fromEntries(Object.entries(def).map(([col, type]) => [col, toColumn(type)]));

/** Tabela no formato "V2" do PowerSync: colunas por nome e índices como `{ nome: [colunas] }`. */
function toTable(name: TableName, def: TableDef): Table {
  return new Table(columnsOf(def), { indexes: INDEXES[name] ?? {} });
}

/** Tabela só local: o PowerSync não a envia nem a recebe. */
function toLocalTable(def: TableDef): Table {
  return new Table(columnsOf(def), { localOnly: true });
}

/** Schema do PowerSync gerado de `schema-def` (o nome de cada tabela vem da chave do objeto). */
export const appSchema = new Schema({
  ...Object.fromEntries((Object.keys(TABLES) as TableName[]).map((name) => [name, toTable(name, TABLES[name])])),
  ...Object.fromEntries(
    (Object.keys(LOCAL_ONLY_TABLES) as LocalTableName[]).map((name) => [name, toLocalTable(LOCAL_ONLY_TABLES[name])]),
  ),
});
```

`localOnly` está em `TableV2Options` e o getter `Table.localOnly` existe em `node_modules/@powersync/common/lib/db/schema/Table.d.ts` (1.58). O `onChange` do PowerSync já casa `active_session` com a view interna `ps_data_local__active_session`.

Logout: `synced-data.ts` chama `db.disconnectAndClear()` sem opções, e o padrão do PowerSync 1.58 é `clearLocal: true` (veja `DisconnectAndClearOptions` em `node_modules/@powersync/common/lib/client/AbstractPowerSyncDatabase.d.ts`: "To preserve data in local-only tables, set clearLocal to false"). Então o descanso em andamento é apagado junto com os dados do usuário, que é o comportamento desejado. Não mude `synced-data.ts` nesta task.

Em `src/data/powersync/powersync-sql-db.ts`, troque o import e a constante:

```ts
import { LOCAL_ONLY_TABLES, TABLES } from '../sql/schema-def';
```

```ts
/** Sincronizadas + local-only: o timer de descanso também precisa acordar o `useLiveQuery`. */
const WATCHED_TABLES = [...Object.keys(TABLES), ...Object.keys(LOCAL_ONLY_TABLES)];
```

Em `src/data/sql/testing/node-sqlite.ts`, troque o import e o laço de criação das tabelas:

```ts
import { INDEXES, LOCAL_ONLY_TABLES, TABLES } from '../schema-def';
```

```ts
  for (const [table, columns] of [...Object.entries(TABLES), ...Object.entries(LOCAL_ONLY_TABLES)]) {
    const cols = Object.entries(columns).map(([name, type]) => `${name} ${type.toUpperCase()}`);
    db.exec(`CREATE TABLE ${table} (id TEXT PRIMARY KEY NOT NULL, ${cols.join(', ')})`);
  }
```

- [ ] **Step 4: Implementações**

Em `src/data/memory/store.ts`, troque o import de tipos por `import type { Profile, RestTimerState } from '../repositories/types';` e acrescente ao `MemoryStore`:

```ts
  /** Descanso em andamento (ausente = nenhum). */
  restTimer?: RestTimerState;
```

`src/data/memory/rest-timer.ts`:

```ts
import { canonicalRestEnd } from '../repositories/rest-timer-rules';
import type { RestTimerRepo } from '../repositories/types';
import type { MemoryStore } from './store';

export function memoryRestTimerRepo(store: MemoryStore): RestTimerRepo {
  return {
    async get() {
      return store.restTimer ? { ...store.restTimer } : null;
    },
    async set(state) {
      const restEndsAt = canonicalRestEnd(state.restEndsAt);
      store.restTimer = { workoutId: state.workoutId, restEndsAt };
      store.changed();
    },
    async clear() {
      store.restTimer = undefined;
      store.changed();
    },
  };
}
```

Em `src/data/memory/index.ts`, importe `memoryRestTimerRepo` de `./rest-timer` e acrescente `restTimer: memoryRestTimerRepo(store),` ao objeto devolvido.

`src/data/sql/rest-timer.ts`:

```ts
import { canonicalRestEnd } from '../repositories/rest-timer-rules';
import type { RestTimerRepo } from '../repositories/types';
import { toCanonicalIso } from './timestamps';
import type { SqlDb } from './types';

/** Linha única: o banco já é por usuário (um arquivo por conta), então não há `user_id`. */
const ROW_ID = 'current';

interface ActiveSessionRow {
  workout_id: string | null;
  rest_ends_at: string | null;
}

export function sqlRestTimerRepo(db: SqlDb): RestTimerRepo {
  return {
    async get() {
      const row = await db.getOptional<ActiveSessionRow>('SELECT workout_id, rest_ends_at FROM active_session WHERE id = ?', [ROW_ID]);
      if (!row || row.workout_id === null || row.rest_ends_at === null) return null;
      return { workoutId: row.workout_id, restEndsAt: toCanonicalIso(row.rest_ends_at) };
    },
    async set(state) {
      const restEndsAt = canonicalRestEnd(state.restEndsAt);
      // Sem INSERT OR REPLACE: as views do PowerSync só aceitam INSERT/UPDATE/DELETE simples.
      await db.writeTransaction(async (tx) => {
        const existing = await tx.getOptional<{ id: string }>('SELECT id FROM active_session WHERE id = ?', [ROW_ID]);
        if (existing) {
          await tx.execute('UPDATE active_session SET workout_id = ?, rest_ends_at = ? WHERE id = ?', [state.workoutId, restEndsAt, ROW_ID]);
        } else {
          await tx.execute('INSERT INTO active_session (id, workout_id, rest_ends_at) VALUES (?, ?, ?)', [ROW_ID, state.workoutId, restEndsAt]);
        }
      });
    },
    async clear() {
      await db.execute('DELETE FROM active_session WHERE id = ?', [ROW_ID]);
    },
  };
}
```

Em `src/data/sql/index.ts`, importe `sqlRestTimerRepo` de `./rest-timer` e acrescente `restTimer: sqlRestTimerRepo(opts.db),` ao objeto devolvido.

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/data/sql/schema-def.ts src/data/powersync/schema.ts src/data/powersync/powersync-sql-db.ts src/data/sql/testing/node-sqlite.ts src/data/repositories/types.ts src/data/repositories/rest-timer-rules.ts src/data/repositories/contract/rest-timer-contract.ts src/data/memory/store.ts src/data/memory/index.ts src/data/memory/rest-timer.ts src/data/memory/__tests__/rest-timer.test.ts src/data/sql/rest-timer.ts src/data/sql/index.ts src/data/sql/__tests__/rest-timer.test.ts src/data/sql/__tests__/node-sqlite.test.ts src/data/powersync/__tests__/schema.test.ts src/data/powersync/__tests__/schema-parity.test.ts
git commit -m "feat(data): tabela local-only active_session e RestTimerRepo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 2: Campos de série — entrada com vírgula, unidades, rótulos e tipos

**Goal:** Um módulo puro que converte texto digitado em valor armazenado (kg, metros, segundos) e vice-versa, aceitando vírgula decimal e `m:ss`, além dos rótulos das colunas, do texto "Anterior" e do ciclo de tipos de série (normal → A → D → F).

**Files:**
- Modify: `src/domain/units.ts` (exportar `METERS_PER_MILE`)
- Create: `src/features/workout/set-fields.ts`
- Test: `src/features/workout/__tests__/set-fields.test.ts`

**Acceptance Criteria:**
- [ ] `parseFieldInput` aceita `82,5` e `82.5`, vazio vira `null`, rejeita texto e separador de milhar; peso em lb vira kg; distância em km/mi vira metros; tempo aceita segundos, `m:ss` e `h:mm:ss`.
- [ ] `formatFieldValue` usa vírgula decimal sem separador de milhar e converte para a unidade do perfil; `parse(format(x))` devolve `x`.
- [ ] `setBadges` numera só as séries normais e mostra A/D/F nas demais; `nextSetType` cicla normal → warmup → drop → failure → normal.
- [ ] `formatSetValues` gera o texto do "Anterior" por `tracking_type` (`80 kg × 8`, `+10 kg × 8`, `12 reps`, `1:00`, `5 km · 25:00`, `—`).

**Verify:** `npx jest src/features/workout/__tests__/set-fields.test.ts && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/workout/__tests__/set-fields.test.ts`:

```ts
import {
  FIELD_NAMES, fieldKind, fieldLabel, formatFieldValue, formatSetValues, nextSetType, parseFieldInput, setBadges,
} from '@/features/workout/set-fields';

describe('parseFieldInput', () => {
  it('aceita vírgula ou ponto e trata vazio como null', () => {
    expect(parseFieldInput('weightKg', '82,5', 'metric')).toEqual({ ok: true, value: 82.5 });
    expect(parseFieldInput('weightKg', '82.5', 'metric')).toEqual({ ok: true, value: 82.5 });
    expect(parseFieldInput('weightKg', '82,', 'metric')).toEqual({ ok: true, value: 82 });
    expect(parseFieldInput('weightKg', ',5', 'metric')).toEqual({ ok: true, value: 0.5 });
    expect(parseFieldInput('weightKg', '  ', 'metric')).toEqual({ ok: true, value: null });
    expect(parseFieldInput('weightKg', '-20', 'metric')).toEqual({ ok: true, value: -20 });
  });

  it('rejeita texto e separador de milhar', () => {
    expect(parseFieldInput('weightKg', 'abc', 'metric')).toEqual({ ok: false, error: 'Número inválido' });
    expect(parseFieldInput('weightKg', '1.000,5', 'metric')).toEqual({ ok: false, error: 'Número inválido' });
    expect(parseFieldInput('reps', '-', 'metric')).toEqual({ ok: false, error: 'Número inválido' });
  });

  it('converte para as unidades armazenadas', () => {
    expect(parseFieldInput('weightKg', '100', 'imperial')).toEqual({ ok: true, value: 45.359 });
    expect(parseFieldInput('distanceM', '5,2', 'metric')).toEqual({ ok: true, value: 5200 });
    expect(parseFieldInput('distanceM', '1', 'imperial')).toEqual({ ok: true, value: 1609.34 });
    expect(parseFieldInput('reps', '8', 'metric')).toEqual({ ok: true, value: 8 });
    expect(parseFieldInput('reps', '8,5', 'metric')).toEqual({ ok: true, value: 8.5 });
    expect(parseFieldInput('rpe', '8,5', 'metric')).toEqual({ ok: true, value: 8.5 });
  });

  it('lê tempo em segundos, m:ss ou h:mm:ss', () => {
    expect(parseFieldInput('durationS', '90', 'metric')).toEqual({ ok: true, value: 90 });
    expect(parseFieldInput('durationS', '1:30', 'metric')).toEqual({ ok: true, value: 90 });
    expect(parseFieldInput('durationS', '1:02:03', 'metric')).toEqual({ ok: true, value: 3723 });
    expect(parseFieldInput('durationS', '1:75', 'metric')).toEqual({ ok: false, error: 'Use segundos ou m:ss' });
    expect(parseFieldInput('durationS', '1,5', 'metric')).toEqual({ ok: false, error: 'Use segundos ou m:ss' });
  });
});

describe('formatFieldValue', () => {
  it('formata na unidade do perfil, com vírgula e sem milhar', () => {
    expect(formatFieldValue('weightKg', 82.5, 'metric')).toBe('82,5');
    expect(formatFieldValue('weightKg', 1250, 'metric')).toBe('1250');
    expect(formatFieldValue('weightKg', 45.359, 'imperial')).toBe('100');
    expect(formatFieldValue('weightKg', null, 'metric')).toBe('');
    expect(formatFieldValue('reps', 10, 'metric')).toBe('10');
    expect(formatFieldValue('durationS', 90, 'metric')).toBe('1:30');
    expect(formatFieldValue('distanceM', 5200, 'metric')).toBe('5,2');
    expect(formatFieldValue('rpe', 8, 'metric')).toBe('8');
  });

  it('ida e volta preserva o valor', () => {
    for (const [field, value] of [['weightKg', 82.5], ['reps', 12], ['durationS', 75], ['distanceM', 5200], ['rpe', 9.5]] as const) {
      const text = formatFieldValue(field, value, 'metric');
      expect(parseFieldInput(field, text, 'metric')).toEqual({ ok: true, value });
    }
  });
});

describe('rótulos', () => {
  it('cabeçalho das colunas por tipo e unidade', () => {
    expect(fieldLabel('weightKg', 'weight_reps', 'metric')).toBe('kg');
    expect(fieldLabel('weightKg', 'weight_reps', 'imperial')).toBe('lb');
    expect(fieldLabel('weightKg', 'bodyweight_reps', 'metric')).toBe('+kg');
    expect(fieldLabel('reps', 'weight_reps', 'metric')).toBe('Reps');
    expect(fieldLabel('durationS', 'duration', 'metric')).toBe('Tempo');
    expect(fieldLabel('distanceM', 'distance_duration', 'metric')).toBe('km');
    expect(fieldLabel('distanceM', 'distance_duration', 'imperial')).toBe('mi');
    expect(FIELD_NAMES.weightKg).toBe('Peso');
    expect(fieldKind('reps')).toBe('integer');
    expect(fieldKind('durationS')).toBe('time');
    expect(fieldKind('weightKg')).toBe('decimal');
  });
});

describe('tipos de série', () => {
  it('cicla normal → aquecimento → drop → falha → normal', () => {
    expect(nextSetType('normal')).toBe('warmup');
    expect(nextSetType('warmup')).toBe('drop');
    expect(nextSetType('drop')).toBe('failure');
    expect(nextSetType('failure')).toBe('normal');
  });

  it('numera só as normais', () => {
    expect(setBadges(['warmup', 'normal', 'normal', 'drop', 'failure', 'normal'])).toEqual(['A', '1', '2', 'D', 'F', '3']);
  });
});

describe('formatSetValues ("Anterior")', () => {
  const v = (weightKg: number | null, reps: number | null, durationS: number | null = null, distanceM: number | null = null) => ({ weightKg, reps, durationS, distanceM });

  it('por tracking_type', () => {
    expect(formatSetValues('weight_reps', v(80, 8), 'metric')).toBe('80 kg × 8');
    expect(formatSetValues('weight_reps', v(45.359, 8), 'imperial')).toBe('100 lb × 8');
    expect(formatSetValues('bodyweight_reps', v(null, 12), 'metric')).toBe('12 reps');
    expect(formatSetValues('bodyweight_reps', v(0, 12), 'metric')).toBe('12 reps');
    expect(formatSetValues('bodyweight_reps', v(10, 8), 'metric')).toBe('+10 kg × 8');
    expect(formatSetValues('bodyweight_reps', v(-20, 5), 'metric')).toBe('-20 kg × 5');
    expect(formatSetValues('duration', v(null, null, 60), 'metric')).toBe('1:00');
    expect(formatSetValues('duration', v(10, null, 60), 'metric')).toBe('10 kg · 1:00');
    expect(formatSetValues('distance_duration', v(null, null, 1500, 5000), 'metric')).toBe('5 km · 25:00');
  });

  it('sem valor mostra travessão', () => {
    expect(formatSetValues('weight_reps', null, 'metric')).toBe('—');
    expect(formatSetValues('weight_reps', v(80, null), 'metric')).toBe('—');
  });
});
```

Run: `npx jest src/features/workout/__tests__/set-fields.test.ts` → Expected: FAIL (módulo não existe)

- [ ] **Step 2: Implementar**

Em `src/domain/units.ts`, troque `const METERS_PER_MILE = 1609.344;` por:

```ts
export const METERS_PER_MILE = 1609.344;
```

`src/features/workout/set-fields.ts`:

```ts
import type { SetType, SetValues, TrackingType, UnitSystem } from '@/domain/types';
import { formatDuration, fromDisplayWeight, METERS_PER_MILE, toDisplayWeight, weightUnitLabel } from '@/domain/units';
import type { SetField } from '@/domain/validation';

export type ParseResult = { ok: true; value: number | null } | { ok: false; error: string };

/** Dígitos com no máximo um separador decimal (vírgula ou ponto). Sem separador de milhar. */
const DECIMAL = /^-?(\d+([.,]\d*)?|[.,]\d+)$/;

const roundTo = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

/** Número com vírgula decimal e sem separador de milhar (é o que aparece num campo editável). */
export function formatDecimal(n: number, maxFractionDigits: number): string {
  return String(roundTo(n, maxFractionDigits)).replace('.', ',');
}

function parseDecimal(text: string): number | null {
  return DECIMAL.test(text) ? Number(text.replace(',', '.')) : null;
}

function parseDuration(text: string): number | null {
  if (/^\d+$/.test(text)) return Number(text);
  const short = /^(\d+):([0-5]\d)$/.exec(text);
  if (short) return Number(short[1]) * 60 + Number(short[2]);
  const long = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(text);
  if (long) return Number(long[1]) * 3600 + Number(long[2]) * 60 + Number(long[3]);
  return null;
}

const toDisplayDistance = (meters: number, unit: UnitSystem) => (unit === 'metric' ? meters / 1000 : meters / METERS_PER_MILE);

/**
 * Texto digitado → valor armazenado (kg, metros, segundos). Vazio → null.
 * Não valida regras do domínio (inteiro, faixa do RPE...): isso é do `validateSet`.
 */
export function parseFieldInput(field: SetField, text: string, unit: UnitSystem): ParseResult {
  const trimmed = text.trim();
  if (trimmed === '') return { ok: true, value: null };
  if (field === 'durationS') {
    const seconds = parseDuration(trimmed);
    return seconds === null ? { ok: false, error: 'Use segundos ou m:ss' } : { ok: true, value: seconds };
  }
  const n = parseDecimal(trimmed);
  if (n === null) return { ok: false, error: 'Número inválido' };
  if (field === 'weightKg') return { ok: true, value: roundTo(fromDisplayWeight(n, unit), 3) };
  if (field === 'distanceM') return { ok: true, value: roundTo(unit === 'metric' ? n * 1000 : n * METERS_PER_MILE, 2) };
  return { ok: true, value: n };
}

/** Valor armazenado → texto do campo, na unidade do perfil. null → ''. */
export function formatFieldValue(field: SetField, value: number | null, unit: UnitSystem): string {
  if (value === null) return '';
  switch (field) {
    case 'weightKg':
      return formatDecimal(toDisplayWeight(value, unit), unit === 'metric' ? 2 : 1);
    case 'reps':
      return String(value);
    case 'durationS':
      return formatDuration(value);
    case 'distanceM':
      return formatDecimal(toDisplayDistance(value, unit), 2);
    case 'rpe':
      return formatDecimal(value, 1);
  }
}

/** Cabeçalho da coluna. Em peso corporal, o peso é carga extra (`+kg`). */
export function fieldLabel(field: SetField, trackingType: TrackingType, unit: UnitSystem): string {
  switch (field) {
    case 'weightKg':
      return trackingType === 'bodyweight_reps' ? `+${weightUnitLabel(unit)}` : weightUnitLabel(unit);
    case 'reps':
      return 'Reps';
    case 'durationS':
      return 'Tempo';
    case 'distanceM':
      return unit === 'metric' ? 'km' : 'mi';
    case 'rpe':
      return 'RPE';
  }
}

/** Nome por extenso (acessibilidade e mensagens de erro). */
export const FIELD_NAMES: Record<SetField, string> = {
  weightKg: 'Peso', reps: 'Reps', durationS: 'Tempo', distanceM: 'Distância', rpe: 'RPE',
};

/** Teclado do campo: inteiro, decimal ou tempo (`m:ss`). */
export function fieldKind(field: SetField): 'decimal' | 'integer' | 'time' {
  if (field === 'reps') return 'integer';
  if (field === 'durationS') return 'time';
  return 'decimal';
}

const CYCLE: Record<SetType, SetType> = { normal: 'warmup', warmup: 'drop', drop: 'failure', failure: 'normal' };

/** Tocar no número da série: normal → aquecimento → drop → falha → normal. */
export function nextSetType(t: SetType): SetType {
  return CYCLE[t];
}

const LETTERS: Partial<Record<SetType, string>> = { warmup: 'A', drop: 'D', failure: 'F' };

/** Rótulo de cada série: as normais são numeradas 1..n (só elas contam); as outras viram A, D ou F. */
export function setBadges(types: SetType[]): string[] {
  let n = 0;
  return types.map((t) => LETTERS[t] ?? String(++n));
}

export const SET_TYPE_NAMES: Record<SetType, string> = { normal: 'Normal', warmup: 'Aquecimento', drop: 'Drop', failure: 'Falha' };

/** Texto do "Anterior" (e de qualquer resumo de série) por `tracking_type`. */
export function formatSetValues(trackingType: TrackingType, v: SetValues | null, unit: UnitSystem): string {
  if (!v) return '—';
  const u = weightUnitLabel(unit);
  const weight = (kg: number) => formatDecimal(toDisplayWeight(kg, unit), unit === 'metric' ? 2 : 1);
  switch (trackingType) {
    case 'weight_reps':
      return v.weightKg !== null && v.reps !== null ? `${weight(v.weightKg)} ${u} × ${v.reps}` : '—';
    case 'bodyweight_reps': {
      if (v.reps === null) return '—';
      if (v.weightKg === null || v.weightKg === 0) return `${v.reps} reps`;
      const sign = v.weightKg > 0 ? '+' : '';
      return `${sign}${weight(v.weightKg)} ${u} × ${v.reps}`;
    }
    case 'duration': {
      if (v.durationS === null) return '—';
      const time = formatDuration(v.durationS);
      return v.weightKg !== null && v.weightKg !== 0 ? `${weight(v.weightKg)} ${u} · ${time}` : time;
    }
    case 'distance_duration': {
      if (v.distanceM === null || v.durationS === null) return '—';
      const distanceUnit = unit === 'metric' ? 'km' : 'mi';
      return `${formatDecimal(toDisplayDistance(v.distanceM, unit), 2)} ${distanceUnit} · ${formatDuration(v.durationS)}`;
    }
  }
}
```

Run: `npx jest src/features/workout/__tests__/set-fields.test.ts && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/domain/units.ts src/features/workout/set-fields.ts src/features/workout/__tests__/set-fields.test.ts
git commit -m "feat(treino): entrada e formatação dos campos de série (vírgula, kg/lb, m:ss)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 3: Kit de UI e tipografia (Dark atlético)

**Goal:** Tokens de fonte e tipografia no tema, um relógio `useNow` e um kit pequeno de componentes (texto, botões, cartão, campos, chip, contêiner de tela, diálogo de confirmação e estado vazio) usado por todas as telas deste plano.

**Files:**
- Modify: `src/ui/theme.ts`, `src/ui/__tests__/theme.test.ts`
- Create: `src/ui/useNow.ts`, `src/ui/components/icon.ts`, `src/ui/components/AppText.tsx`, `src/ui/components/Button.tsx`, `src/ui/components/IconButton.tsx`, `src/ui/components/Card.tsx`, `src/ui/components/TextField.tsx`, `src/ui/components/NumericField.tsx`, `src/ui/components/Chip.tsx`, `src/ui/components/ScreenContainer.tsx`, `src/ui/components/ConfirmDialog.tsx`, `src/ui/components/EmptyState.tsx`, `src/ui/components/index.ts`
- Test: `src/ui/__tests__/useNow.test.tsx`, `src/ui/components/__tests__/components.test.tsx`

**Acceptance Criteria:**
- [ ] O tema exporta `fonts` (Inter por peso), `typography`, `tabular` (`fontVariant: ['tabular-nums']`), `radii.pill` e `supersetColor(grupo)`; os tokens de cor da spec §7 não mudam.
- [ ] `Button` tem as variantes primary/secondary/danger/ghost, tamanhos md/sm, ícone opcional, `loading` e `disabled` (desabilitado não dispara).
- [ ] `ConfirmDialog` não renderiza quando invisível; confirma, cancela e tem uma ação secundária opcional. Funciona na web (Modal do RN, sem `Alert`).
- [ ] `ScreenContainer` centraliza o conteúdo com largura máxima de 720.
- [ ] `useNow(intervalo, ligado)` avança a cada intervalo e não cria timer quando desligado.

**Verify:** `npx jest src/ui && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

Em `src/ui/__tests__/theme.test.ts`, troque o import por `import { colors, fonts, radii, supersetColor, supersetPalette, tabular, typography } from '@/ui/theme';` e acrescente dentro do `describe`:

```ts
  it('Inter por peso, números tabulares e cores de supersérie', () => {
    expect(fonts.regular).toBe('Inter_400Regular');
    expect(fonts.bold).toBe('Inter_700Bold');
    expect(typography.body.fontFamily).toBe(fonts.regular);
    expect(tabular.fontVariant).toEqual(['tabular-nums']);
    expect(radii.pill).toBe(999);
    expect(supersetColor(1)).toBe(supersetPalette[0]);
    expect(supersetColor(2)).toBe(supersetPalette[1]);
    expect(supersetColor(supersetPalette.length + 1)).toBe(supersetPalette[0]);
  });
```

`src/ui/__tests__/useNow.test.tsx`:

```tsx
import { act, renderHook } from '@testing-library/react-native';
import { useNow } from '@/ui/useNow';

describe('useNow', () => {
  afterEach(() => jest.useRealTimers());

  it('avança a cada intervalo', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-28T10:00:00.000Z') });
    const { result } = await renderHook(() => useNow(1000));
    expect(result.current.toISOString()).toBe('2026-11-28T10:00:00.000Z');
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(result.current.toISOString()).toBe('2026-11-28T10:00:03.000Z');
  });

  it('desligado não cria timer', async () => {
    jest.useFakeTimers({ now: new Date('2026-11-28T10:00:00.000Z') });
    await renderHook(() => useNow(1000, false));
    expect(jest.getTimerCount()).toBe(0);
  });
});
```

`src/ui/components/__tests__/components.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Button, Chip, ConfirmDialog, EmptyState, NumericField, TextField } from '@/ui/components';

describe('Button', () => {
  it('dispara onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Salvar" onPress={onPress} />);
    await fireEvent.press(screen.getByText('Salvar'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('desabilitado ou carregando não dispara', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Button label="Desabilitado" onPress={onPress} disabled />
        <Button label="Carregando" onPress={onPress} loading />
      </>,
    );
    await fireEvent.press(screen.getByText('Desabilitado'));
    await fireEvent.press(screen.getByLabelText('Carregando'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('ConfirmDialog', () => {
  const base = { title: 'Excluir rotina?', confirmLabel: 'Excluir', onConfirm: jest.fn(), onCancel: jest.fn() };

  it('invisível não renderiza', async () => {
    await render(<ConfirmDialog {...base} visible={false} />);
    expect(screen.queryByText('Excluir rotina?')).toBeNull();
  });

  it('confirma, cancela e oferece ação secundária', async () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const onSecondary = jest.fn();
    await render(
      <ConfirmDialog {...base} visible message="Não dá para desfazer." onConfirm={onConfirm} onCancel={onCancel} secondaryLabel="Outra" onSecondary={onSecondary} />,
    );
    expect(screen.getByText('Não dá para desfazer.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Excluir'));
    await fireEvent.press(screen.getByText('Outra'));
    await fireEvent.press(screen.getByText('Cancelar'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onSecondary).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('campos, chip e estado vazio', () => {
  it('NumericField repassa o texto digitado', async () => {
    const onChangeText = jest.fn();
    await render(<NumericField value="" onChangeText={onChangeText} placeholder="80" accessibilityLabel="Peso" kind="decimal" />);
    const input = screen.getByLabelText('Peso');
    expect(input.props.placeholder).toBe('80');
    await fireEvent.changeText(input, '82,5');
    expect(onChangeText).toHaveBeenCalledWith('82,5');
  });

  it('TextField mostra rótulo e erro', async () => {
    await render(<TextField label="Nome" error="Obrigatório" value="" onChangeText={() => undefined} accessibilityLabel="Nome da rotina" />);
    expect(screen.getByText('Nome')).toBeTruthy();
    expect(screen.getByText('Obrigatório')).toBeTruthy();
  });

  it('Chip informa a seleção', async () => {
    const onPress = jest.fn();
    await render(<Chip label="Peito" selected onPress={onPress} />);
    const chip = screen.getByLabelText('Peito');
    expect(chip.props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });

  it('EmptyState com ação', async () => {
    const onAction = jest.fn();
    await render(<EmptyState icon="clipboard-outline" title="Nada aqui" message="Crie algo." actionLabel="Criar" onAction={onAction} />);
    await fireEvent.press(screen.getByText('Criar'));
    expect(onAction).toHaveBeenCalled();
  });
});
```

Run: `npx jest src/ui` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Tema e relógio**

`src/ui/theme.ts` (substitua inteiro):

```ts
import type { TextStyle } from 'react-native';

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
  dangerSoft: 'rgba(229,72,77,0.14)',
  success: '#30A46C',
  border: '#2A2F38',
} as const;

export const radii = { card: 16, control: 8, pill: 999 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

/** Inter carregada por peso (cada peso é uma família). Nunca use `fontWeight` com estas famílias. */
export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const typography = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34 },
  title: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  heading: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.6, textTransform: 'uppercase' },
} satisfies Record<string, TextStyle>;

/** Números de largura fixa: timer e tabelas não "dançam" quando os dígitos mudam. */
export const tabular: TextStyle = { fontVariant: ['tabular-nums'] };

/** Cor da barra lateral de cada supersérie, pelo número do grupo (1, 2, 3...). */
export const supersetPalette = ['#7C5CFF', '#14B8A6', '#F472B6', '#F5A524'] as const;

export function supersetColor(group: number): string {
  return supersetPalette[(Math.max(1, group) - 1) % supersetPalette.length];
}
```

`src/ui/useNow.ts`:

```ts
import { useEffect, useState } from 'react';

/** Hora atual, re-renderizando a cada `intervalMs`. Desligado (`enabled = false`), não cria timer. */
export function useNow(intervalMs = 1000, enabled = true): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!enabled) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, enabled]);
  return now;
}
```

- [ ] **Step 3: Componentes**

`src/ui/components/icon.ts`:

```ts
import type Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

export type IconName = ComponentProps<typeof Ionicons>['name'];
```

`src/ui/components/AppText.tsx`:

```tsx
import { StyleSheet, Text, type TextProps } from 'react-native';
import { colors, tabular as tabularStyle, typography } from '../theme';

export type TextVariant = keyof typeof typography;
export type TextTone = 'default' | 'muted' | 'faint' | 'primary' | 'danger' | 'success' | 'warmup';

const TONES: Record<TextTone, string> = {
  default: colors.text,
  muted: colors.textMuted,
  faint: colors.textFaint,
  primary: colors.primary,
  danger: colors.danger,
  success: colors.success,
  warmup: colors.warmup,
};

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Números tabulares (timer, tabelas). */
  tabular?: boolean;
  center?: boolean;
}

export function AppText({ variant = 'body', tone = 'default', tabular = false, center = false, style, ...rest }: AppTextProps) {
  return <Text {...rest} style={[typography[variant], { color: TONES[tone] }, tabular && tabularStyle, center && styles.center, style]} />;
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
```

`src/ui/components/Button.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, radii, spacing } from '../theme';
import { AppText } from './AppText';
import type { IconName } from './icon';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
}

const BG: Record<ButtonVariant, string> = {
  primary: colors.primary,
  secondary: colors.surfaceAlt,
  danger: colors.dangerSoft,
  ghost: 'transparent',
};

const FG: Record<ButtonVariant, string> = {
  primary: '#FFFFFF',
  secondary: colors.text,
  danger: colors.danger,
  ghost: colors.primary,
};

export function Button({
  label, onPress, variant = 'primary', size = 'md', icon, disabled = false, loading = false, fullWidth = false, accessibilityLabel,
}: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        { backgroundColor: BG[variant] },
        fullWidth && styles.full,
        pressed && !inactive && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={FG[variant]} />
      ) : (
        <View style={styles.content}>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={FG[variant]} /> : null}
          <AppText variant="label" style={[styles.text, size === 'md' && styles.textMd, { color: FG[variant] }]}>{label}</AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  md: { minHeight: 48, paddingHorizontal: spacing.lg },
  sm: { minHeight: 34, paddingHorizontal: spacing.md },
  full: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  text: { fontFamily: fonts.semibold },
  textMd: { fontSize: 15 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
});
```

`src/ui/components/IconButton.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet } from 'react-native';
import { colors, radii } from '../theme';
import type { IconName } from './icon';

export interface IconButtonProps {
  icon: IconName;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  color?: string;
  size?: number;
  disabled?: boolean;
}

export function IconButton({ icon, accessibilityLabel, onPress, onLongPress, color = colors.textMuted, size = 20, disabled = false }: IconButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.base, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { width: 36, height: 36, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.surfaceAlt },
  disabled: { opacity: 0.3 },
});
```

`src/ui/components/Card.tsx`:

```tsx
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '../theme';

export interface CardProps {
  children: ReactNode;
  /** Barra colorida à esquerda (ex.: supersérie). */
  accentColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, accentColor, style }: CardProps) {
  return <View style={[styles.card, accentColor ? { borderLeftWidth: 3, borderLeftColor: accentColor } : null, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md, overflow: 'hidden' },
});
```

`src/ui/components/TextField.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, radii, spacing } from '../theme';
import { AppText } from './AppText';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string | null;
}

export function TextField({ label, error, style, onFocus, onBlur, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.root}>
      {label ? <AppText variant="caption" tone="muted">{label}</AppText> : null}
      <TextInput
        placeholderTextColor={colors.textFaint}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, focused && styles.focused, !!error && styles.error, style]}
      />
      {error ? <AppText variant="label" tone="danger">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.regular,
    fontSize: 16,
    borderRadius: radii.control,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    outlineWidth: 0,
  },
  focused: { borderColor: colors.primary },
  error: { borderColor: colors.danger },
});
```

`src/ui/components/NumericField.tsx`:

```tsx
import { StyleSheet, TextInput } from 'react-native';
import { colors, fonts, radii, tabular } from '../theme';

export interface NumericFieldProps {
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  accessibilityLabel: string;
  /** Teclado: decimal (peso, distância, RPE), inteiro (reps) ou tempo (`m:ss`). */
  kind: 'decimal' | 'integer' | 'time';
  placeholder?: string;
  /** Borda vermelha (campo obrigatório ou inválido). */
  error?: boolean;
  /** Linha concluída: o campo some no fundo azul da linha. */
  highlighted?: boolean;
}

const KEYBOARD = { decimal: 'decimal-pad', integer: 'number-pad', time: 'numbers-and-punctuation' } as const;
const INPUT_MODE = { decimal: 'decimal', integer: 'numeric', time: 'text' } as const;

export function NumericField({ value, onChangeText, onBlur, accessibilityLabel, kind, placeholder, error = false, highlighted = false }: NumericFieldProps) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onBlur={onBlur}
      accessibilityLabel={accessibilityLabel}
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
      keyboardType={KEYBOARD[kind]}
      inputMode={INPUT_MODE[kind]}
      selectTextOnFocus
      style={[styles.input, highlighted && styles.highlighted, error && styles.error]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    ...tabular,
    height: 36,
    minWidth: 0,
    width: '100%',
    paddingHorizontal: 4,
    textAlign: 'center',
    color: colors.text,
    fontFamily: fonts.semibold,
    fontSize: 15,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: 'transparent',
    outlineWidth: 0,
  },
  highlighted: { backgroundColor: 'transparent' },
  error: { borderColor: colors.danger },
});
```

`src/ui/components/Chip.tsx`:

```tsx
import { Pressable, StyleSheet } from 'react-native';
import { colors, radii, spacing } from '../theme';
import { AppText } from './AppText';

export interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
}

export function Chip({ label, selected, onPress }: ChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}
    >
      <AppText variant="label" style={{ color: selected ? '#FFFFFF' : colors.textMuted }}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radii.pill, backgroundColor: colors.surfaceAlt },
  selected: { backgroundColor: colors.primary },
  pressed: { opacity: 0.8 },
});
```

`src/ui/components/ScreenContainer.tsx`:

```tsx
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../theme';

export interface ScreenContainerProps {
  children: ReactNode;
  /** Fica acima do conteúdo, fora da rolagem (ex.: barra de ações). */
  header?: ReactNode;
  /** Fica abaixo do conteúdo, fora da rolagem (ex.: botão principal). */
  footer?: ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Fundo escuro em tela cheia e uma coluna centralizada de no máximo 720px (web larga). */
export function ScreenContainer({ children, header, footer, scroll = true, contentStyle }: ScreenContainerProps) {
  return (
    <View style={styles.root}>
      <View style={styles.column}>
        {header}
        {scroll ? (
          <ScrollView style={styles.flex} contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.content, contentStyle]}>{children}</View>
        )}
        {footer}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 720 },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl * 3 },
});
```

`src/ui/components/ConfirmDialog.tsx`:

```tsx
import { Modal, StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  cancelLabel?: string;
  destructive?: boolean;
  /** Terceira opção (ex.: "Descartar e iniciar novo"). */
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/** Confirmação multiplataforma. `Alert.alert` com botões não funciona no react-native-web. */
export function ConfirmDialog({
  visible, title, message, confirmLabel, onConfirm, onCancel, cancelLabel = 'Cancelar', destructive = false, secondaryLabel, onSecondary,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} accessibilityRole="alert">
          <AppText variant="title">{title}</AppText>
          {message ? <AppText tone="muted">{message}</AppText> : null}
          <View style={styles.actions}>
            <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} onPress={onConfirm} fullWidth />
            {secondaryLabel && onSecondary ? <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} fullWidth /> : null}
            <Button label={cancelLabel} variant="ghost" onPress={onCancel} fullWidth />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.xl, gap: spacing.md },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
```

`src/ui/components/EmptyState.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { colors, spacing } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';
import type { IconName } from './icon';

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, message, actionLabel, onAction }: EmptyStateProps) {
  return (
    <View style={styles.root}>
      <View style={styles.iconCircle}>
        <Ionicons name={icon} size={28} color={colors.primary} />
      </View>
      <AppText variant="heading" center>{title}</AppText>
      {message ? <AppText tone="muted" center>{message}</AppText> : null}
      {actionLabel && onAction ? <Button label={actionLabel} variant="secondary" size="sm" onPress={onAction} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl, paddingHorizontal: spacing.lg },
  iconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
});
```

`src/ui/components/index.ts`:

```ts
export { AppText, type AppTextProps, type TextTone, type TextVariant } from './AppText';
export { Button, type ButtonProps, type ButtonVariant } from './Button';
export { Card, type CardProps } from './Card';
export { Chip, type ChipProps } from './Chip';
export { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog';
export { EmptyState, type EmptyStateProps } from './EmptyState';
export { IconButton, type IconButtonProps } from './IconButton';
export type { IconName } from './icon';
export { NumericField, type NumericFieldProps } from './NumericField';
export { ScreenContainer, type ScreenContainerProps } from './ScreenContainer';
export { TextField, type TextFieldProps } from './TextField';
```

Notas de API: confira em `node_modules/@expo/vector-icons/build/Ionicons.d.ts` que o import default `@expo/vector-icons/Ionicons` existe; senão use `import { Ionicons } from '@expo/vector-icons'`. `outlineWidth` está em `ViewStyle` no RN 0.88 (tira o contorno azul do foco na web); se o `tsc` reclamar, remova a linha.

Run: `npx jest src/ui && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/ui/theme.ts src/ui/__tests__/theme.test.ts src/ui/useNow.ts src/ui/__tests__/useNow.test.tsx src/ui/components
git commit -m "feat(ui): tipografia Inter, useNow e kit de componentes do Dark atlético

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 4: Casca do app — Inter, grupo `(app)` com o `DataProvider` e ícones das abas

**Goal:** Carregar a Inter no layout raiz, subir o `DataProvider` para um grupo protegido `app/(app)` que contém as abas e as futuras telas cheias, e dar ícones e tipografia às abas (barra lateral em telas largas).

**Files:**
- Modify: `app/_layout.tsx`
- Move: `app/(tabs)/` → `app/(app)/(tabs)/` (as quatro rotas das abas e o `_layout.tsx`)
- Create: `app/(app)/_layout.tsx`
- Modify: `app/(app)/(tabs)/_layout.tsx` (substituído)

**Acceptance Criteria:**
- [ ] O layout raiz carrega `Inter_400Regular`, `Inter_500Medium`, `Inter_600SemiBold` e `Inter_700Bold`; enquanto carrega mostra um indicador; se a fonte falhar, segue com a fonte do sistema.
- [ ] `Stack.Protected guard={!!user}` protege `(app)`; `sign-in` continua protegido por `!user`.
- [ ] `app/(app)/_layout.tsx` monta `DataProvider key={user.id}` uma vez, em volta de um `Stack` sem cabeçalho; o layout das abas não monta mais o `DataProvider`.
- [ ] As abas têm ícones Ionicons (contorno/preenchido quando ativa), títulos em Inter e, com largura ≥ 1024, ficam na lateral.
- [ ] `npx expo export --platform web` termina sem erro.

**Verify:** `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit && npx expo export --platform web` → testes passam, sem erro de tipo, export concluído

**Steps:**

- [ ] **Step 1: Mover as abas para o grupo**

```bash
mkdir -p "app/(app)"
git mv "app/(tabs)" "app/(app)/(tabs)"
```

Movem-se `_layout.tsx`, `index.tsx`, `history.tsx`, `exercises.tsx` e `profile.tsx`. As URLs não mudam: grupos entre parênteses não aparecem no caminho (`/`, `/history`, `/profile`...). `app/sign-in.tsx` fica onde está, fora do grupo. `profile.tsx` continua importando `useData` de `@/data/DataProvider` (que o reexporta) e agora lê o `DataProvider` montado em `app/(app)/_layout.tsx`. Até o Step 5, os tipos em `.expo/types/router.d.ts` ainda citam `/(tabs)`: é esperado, eles são regenerados no Step 5.

- [ ] **Step 2: Layout do grupo `(app)`**

`app/(app)/_layout.tsx`:

```tsx
import { Stack } from 'expo-router';
import { DataProvider } from '@/data/DataProvider';
import { useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

/**
 * Tudo que precisa de dados mora aqui dentro: as abas e as telas cheias (treino, resumo, rotina).
 * Um único DataProvider por usuário; trocar de conta remonta (`key`) e abre outro arquivo.
 */
export default function AppLayout() {
  const { user } = useSession();
  // O guarda do layout raiz já garante sessão; isto só cobre o instante da troca de rota no logout.
  if (!user) return null;
  return (
    <DataProvider key={user.id} userId={user.id}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </DataProvider>
  );
}
```

As telas cheias das próximas tasks (`workout/[id]`, `summary/[id]`, `routine/*`) entram no `Stack` automaticamente, sem listá-las aqui.

- [ ] **Step 3: Abas com ícones**

`app/(app)/(tabs)/_layout.tsx` (substitua inteiro):

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useWindowDimensions, type ColorValue } from 'react-native';
import type { IconName } from '@/ui/components';
import { colors, fonts } from '@/ui/theme';

// `tabBarIcon` recebe `color: ColorValue` (types.d.ts das abas do expo-router); declarar `string`
// aqui quebra o `tsc` (parâmetro de função é contravariante com strictFunctionTypes).
function tabIcon(outline: IconName, filled: IconName) {
  return function TabIcon({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) {
    return <Ionicons name={focused ? filled : outline} size={size} color={color} />;
  };
}

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  // Spec §6: na web larga, as abas viram barra lateral.
  const wide = width >= 1024;
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontFamily: fonts.bold, fontSize: 20 },
        sceneStyle: { backgroundColor: colors.bg },
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.surfaceAlt, borderRightColor: colors.surfaceAlt },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Treino', tabBarIcon: tabIcon('barbell-outline', 'barbell') }} />
      <Tabs.Screen name="history" options={{ title: 'Histórico', tabBarIcon: tabIcon('time-outline', 'time') }} />
      <Tabs.Screen name="exercises" options={{ title: 'Exercícios', tabBarIcon: tabIcon('list-outline', 'list') }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: tabIcon('person-circle-outline', 'person-circle') }} />
    </Tabs>
  );
}
```

A prop `color` do Ionicons aceita `string | OpaqueColorValue` (= `ColorValue`); se o `.d.ts` instalado aceitar só `string`, passe `color={color as string}`. `tabBarPosition`, `tabBarVariant`, `sceneStyle` e `tabBarLabelStyle` existem em `node_modules/expo-router/build/react-navigation/bottom-tabs/types.d.ts` (SDK 58). Se algum nome divergir, ajuste; se a barra lateral não renderizar bem, mantenha `bottom` e registre no commit.

- [ ] **Step 4: Layout raiz com Inter e guarda do grupo**

`app/_layout.tsx` (substitua inteiro):

```tsx
import '@azure/core-asynciterator-polyfill';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SessionProvider, useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

function Splash() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

function RootNavigator() {
  const { user, loading } = useSession();
  if (loading) return <Splash />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  // Com erro na fonte, segue com a fonte do sistema (o texto continua legível).
  if (!fontsLoaded && !fontError) return <Splash />;
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <RootNavigator />
    </SessionProvider>
  );
}
```

Confira em `node_modules/@expo-google-fonts/inter/index.d.ts` os nomes exportados (`useFonts`, `Inter_400Regular`...).

- [ ] **Step 5: Verificar**

Run: `npx jest && npx expo customize tsconfig.json && npx tsc --noEmit && npx expo export --platform web` → Expected: testes passam, `tsc` limpo (rotas tipadas regeneradas com o prefixo `(app)`), export concluído.

Conferência manual opcional (não bloqueia a task; a verificação completa no navegador é a Task 14): abra `npx expo start --web` no Chrome/Opera, confira e encerre o servidor com Ctrl+C: login → abas com ícones e títulos em Inter; Perfil continua mostrando o sync. Em janela larga (≥ 1024px) as abas ficam à esquerda.

- [ ] **Step 6: Commit**

```bash
git add -A "app/(tabs)" "app/(app)" app/_layout.tsx
git commit -m "feat(app): grupo (app) com DataProvider, fonte Inter e ícones nas abas

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 5: Seletor de exercícios

**Goal:** Um `Modal` reutilizável que busca no catálogo (`repos.exercises.list({ query, primaryMuscle })`), filtra por músculo com chips em PT-BR e permite seleção múltipla na ordem dos toques. Usado pelo editor de rotina e pelo treino ativo.

**Files:**
- Create: `src/features/exercises/labels.ts`, `src/features/exercises/ExercisePicker.tsx`
- Test: `src/features/exercises/__tests__/labels.test.ts`, `src/features/exercises/__tests__/ExercisePicker.test.tsx`

**Acceptance Criteria:**
- [ ] Todo `primary_muscle`, `secondary_muscles` e `equipment` do catálogo (`supabase/migrations/20261128000100_exercise_catalog.sql`) tem rótulo PT-BR, e todo músculo primário tem chip de filtro.
- [ ] A busca filtra ignorando acentos e caixa (regra do repositório); o chip de músculo filtra por `primaryMuscle`; "Todos" limpa o filtro.
- [ ] Tocar seleciona/desseleciona e mostra a ordem; "Adicionar (n)" devolve os exercícios na ordem dos toques; sem seleção, o botão fica desabilitado.
- [ ] O conteúdo só é montado com o modal visível (não consulta o catálogo à toa) e a seleção zera ao fechar.

**Verify:** `npx jest src/features/exercises && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/exercises/__tests__/labels.test.ts`:

```ts
/** @jest-environment node */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EQUIPMENT_LABELS, MUSCLE_FILTERS, MUSCLE_LABELS, equipmentLabel, muscleLabel } from '@/features/exercises/labels';

const CATALOG = join(__dirname, '../../../../supabase/migrations/20261128000100_exercise_catalog.sql');
const ROW = /\('([^']+)', '(\w+)', '(\w+)', array\[([^\]]*)\](?:::text\[\])?, '(\w+)'\)/g;

function catalogVocabulary() {
  const primary = new Set<string>();
  const secondary = new Set<string>();
  const equipment = new Set<string>();
  let rows = 0;
  for (const m of readFileSync(CATALOG, 'utf8').matchAll(ROW)) {
    rows++;
    primary.add(m[3]);
    for (const s of m[4].split(',').map((x) => x.trim().replace(/'/g, '')).filter(Boolean)) secondary.add(s);
    equipment.add(m[5]);
  }
  return { rows, primary, secondary, equipment };
}

describe('rótulos do catálogo', () => {
  const vocab = catalogVocabulary();

  it('o parser lê o catálogo inteiro', () => {
    expect(vocab.rows).toBeGreaterThanOrEqual(100);
  });

  it('todo músculo e equipamento tem rótulo PT-BR', () => {
    for (const m of [...vocab.primary, ...vocab.secondary]) expect(MUSCLE_LABELS[m]).toBeDefined();
    for (const e of vocab.equipment) expect(EQUIPMENT_LABELS[e]).toBeDefined();
  });

  it('todo músculo primário tem chip de filtro', () => {
    for (const m of vocab.primary) expect(MUSCLE_FILTERS).toContain(m);
  });

  it('valor desconhecido cai no próprio valor', () => {
    expect(muscleLabel('peito')).toBe('Peito');
    expect(muscleLabel('xyz')).toBe('xyz');
    expect(equipmentLabel('maquina')).toBe('Máquina');
  });
});
```

`src/features/exercises/__tests__/ExercisePicker.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { renderWithData } from '@/testing/render';

const [BENCH, PULLUP, PLANK] = GLOBAL_EXERCISES;

async function open() {
  const onConfirm = jest.fn();
  const onClose = jest.fn();
  await renderWithData(<ExercisePicker visible onClose={onClose} onConfirm={onConfirm} />);
  await screen.findByText(BENCH.name);
  return { onConfirm, onClose };
}

describe('ExercisePicker', () => {
  it('lista o catálogo e busca ignorando acentos', async () => {
    await open();
    expect(screen.getByText(PULLUP.name)).toBeTruthy();
    expect(screen.getByText(PLANK.name)).toBeTruthy();
    await fireEvent.changeText(screen.getByPlaceholderText('Buscar exercício'), 'SUPÍ');
    await waitFor(() => expect(screen.queryByText(PLANK.name)).toBeNull());
    expect(screen.getByText(BENCH.name)).toBeTruthy();
  });

  it('filtra por músculo e "Todos" limpa', async () => {
    await open();
    await fireEvent.press(screen.getByLabelText('Costas'));
    await waitFor(() => expect(screen.queryByText(BENCH.name)).toBeNull());
    expect(screen.getByText(PULLUP.name)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Todos'));
    await screen.findByText(BENCH.name);
  });

  it('devolve a seleção na ordem dos toques', async () => {
    const { onConfirm } = await open();
    await fireEvent.press(screen.getByText(PLANK.name));
    await fireEvent.press(screen.getByText(BENCH.name));
    await fireEvent.press(screen.getByText('Adicionar (2)'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm.mock.calls[0][0].map((e: { id: string }) => e.id)).toEqual([PLANK.id, BENCH.id]);
  });

  it('desmarcar remove da seleção e sem seleção não confirma', async () => {
    const { onConfirm } = await open();
    await fireEvent.press(screen.getByText(PLANK.name));
    await fireEvent.press(screen.getByText(PLANK.name));
    await fireEvent.press(screen.getByText('Selecione exercícios'));
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('fechar chama onClose', async () => {
    const { onClose } = await open();
    await fireEvent.press(screen.getByLabelText('Fechar'));
    expect(onClose).toHaveBeenCalled();
  });
});
```

Run: `npx jest src/features/exercises` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Rótulos**

`src/features/exercises/labels.ts`:

```ts
import type { TrackingType } from '@/domain/types';

/** Vocabulário do catálogo (supabase/migrations/..._exercise_catalog.sql) → PT-BR. A ordem é a dos chips. */
export const MUSCLE_LABELS: Record<string, string> = {
  peito: 'Peito',
  costas: 'Costas',
  ombros: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebraco: 'Antebraço',
  trapezio: 'Trapézio',
  abdomen: 'Abdômen',
  lombar: 'Lombar',
  quadriceps: 'Quadríceps',
  posterior: 'Posterior de coxa',
  gluteos: 'Glúteos',
  panturrilha: 'Panturrilha',
  corpo_inteiro: 'Corpo inteiro',
  cardio: 'Cardio',
};

export const MUSCLE_FILTERS: string[] = Object.keys(MUSCLE_LABELS);

export const EQUIPMENT_LABELS: Record<string, string> = {
  barra: 'Barra',
  halteres: 'Halteres',
  maquina: 'Máquina',
  smith: 'Smith',
  polia: 'Polia',
  peso_corporal: 'Peso corporal',
  kettlebell: 'Kettlebell',
  nenhum: 'Nenhum',
};

export const TRACKING_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Peso e repetições',
  bodyweight_reps: 'Peso corporal',
  duration: 'Duração',
  distance_duration: 'Distância e tempo',
};

export const muscleLabel = (key: string): string => MUSCLE_LABELS[key] ?? key;
export const equipmentLabel = (key: string): string => EQUIPMENT_LABELS[key] ?? key;
```

- [ ] **Step 3: Componente**

`src/features/exercises/ExercisePicker.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import type { Exercise } from '@/domain/types';
import { AppText, Button, Chip, IconButton, TextField } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { equipmentLabel, MUSCLE_FILTERS, muscleLabel } from './labels';

export interface ExercisePickerProps {
  visible: boolean;
  onClose: () => void;
  /** Exercícios escolhidos, na ordem em que foram tocados. */
  onConfirm: (exercises: Exercise[]) => void;
  title?: string;
}

/** Modal de busca e seleção múltipla. O corpo só existe com o modal aberto (estado zera ao fechar). */
export function ExercisePicker(props: ExercisePickerProps) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      {props.visible ? <PickerBody {...props} /> : null}
    </Modal>
  );
}

function PickerBody({ onClose, onConfirm, title = 'Adicionar exercícios' }: ExercisePickerProps) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [selected, setSelected] = useState<Exercise[]>([]);
  const list = useLiveQuery(
    (repos) => repos.exercises.list({ query: query.trim() || undefined, primaryMuscle: muscle ?? undefined }),
    [query, muscle],
  );

  const toggle = (exercise: Exercise) =>
    setSelected((prev) => (prev.some((e) => e.id === exercise.id) ? prev.filter((e) => e.id !== exercise.id) : [...prev, exercise]));

  return (
    <View style={styles.root}>
      <View style={styles.column}>
        <View style={styles.header}>
          <IconButton icon="close" accessibilityLabel="Fechar" onPress={onClose} color={colors.text} size={24} />
          <AppText variant="title" style={styles.title}>{title}</AppText>
        </View>
        <View style={styles.search}>
          <TextField
            placeholder="Buscar exercício"
            accessibilityLabel="Buscar exercício"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsBar} contentContainerStyle={styles.chips}>
          <Chip label="Todos" selected={muscle === null} onPress={() => setMuscle(null)} />
          {MUSCLE_FILTERS.map((m) => (
            <Chip key={m} label={muscleLabel(m)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
          ))}
        </ScrollView>
        <FlatList
          data={list.data ?? []}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListEmptyComponent={list.data === undefined ? null : <AppText tone="muted" center style={styles.empty}>Nenhum exercício encontrado.</AppText>}
          renderItem={({ item }) => (
            <ExerciseRow exercise={item} order={selected.findIndex((e) => e.id === item.id)} onPress={() => toggle(item)} />
          )}
        />
        <View style={styles.footer}>
          <Button
            label={selected.length === 0 ? 'Selecione exercícios' : `Adicionar (${selected.length})`}
            onPress={() => selected.length > 0 && onConfirm(selected)}
            disabled={selected.length === 0}
            fullWidth
          />
        </View>
      </View>
    </View>
  );
}

function ExerciseRow({ exercise, order, onPress }: { exercise: Exercise; order: number; onPress: () => void }) {
  const isSelected = order >= 0;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={exercise.name}
      onPress={onPress}
      style={({ pressed }) => [styles.row, isSelected && styles.rowSelected, pressed && styles.pressed]}
    >
      <View style={[styles.avatar, isSelected && styles.avatarSelected]}>
        <AppText variant="heading" style={{ color: isSelected ? '#FFFFFF' : colors.textMuted }}>
          {isSelected ? String(order + 1) : exercise.name.charAt(0).toUpperCase()}
        </AppText>
      </View>
      <View style={styles.rowText}>
        <AppText variant="heading" numberOfLines={1}>{exercise.name}</AppText>
        <AppText variant="label" tone="muted" numberOfLines={1}>
          {`${muscleLabel(exercise.primaryMuscle)} · ${equipmentLabel(exercise.equipment)}${exercise.userId ? ' · Personalizado' : ''}`}
        </AppText>
      </View>
      {isSelected ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 720 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  title: { flex: 1 },
  search: { paddingHorizontal: spacing.lg },
  chipsBar: { flexGrow: 0, marginTop: spacing.md },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.xs },
  empty: { marginTop: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.control },
  rowSelected: { backgroundColor: colors.primarySoft },
  pressed: { backgroundColor: colors.surface },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  avatarSelected: { backgroundColor: colors.primary },
  rowText: { flex: 1, gap: 2 },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.surfaceAlt, backgroundColor: colors.bg },
});
```

Run: `npx jest src/features/exercises && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/features/exercises
git commit -m "feat(exercicios): seletor de exercícios com busca, filtro por músculo e seleção múltipla

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 6: Superséries e rascunho de rotina (reducer puro)

**Goal:** Regras puras de supersérie (normalizar, ligar/separar com o próximo, mover) reaproveitadas pela rotina e pelo treino ativo, e um reducer `routineDraftReducer` sobre `RoutineDetail` com todas as edições do editor de rotina.

**Files:**
- Create: `src/features/supersets.ts`, `src/features/routines/routine-draft.ts`
- Test: `src/features/__tests__/supersets.test.ts`, `src/features/routines/__tests__/routine-draft.test.ts`

**Acceptance Criteria:**
- [ ] `normalizeSupersets` mantém só grupos contíguos com 2+ membros, divide um número que reaparece mais adiante e renumera 1..k na ordem.
- [ ] `toggleSupersetWithNext` liga o item ao próximo (o grupo inteiro do próximo entra junto) ou, se já estão juntos, separa nesse ponto; no último item não faz nada.
- [ ] O reducer renomeia, adiciona exercícios (3 séries vazias cada), remove (desfazendo grupo que fica com 1), move (normalizando grupos), adiciona série copiando os alvos da última, remove série renumerando, cicla tipo, define alvo e descanso, e liga/separa supersérie. É puro: os ids vêm nas ações.
- [ ] `validateDraft` exige nome e ao menos um exercício; `nextRoutinePosition` devolve `max + 1`.

**Verify:** `npx jest src/features/__tests__/supersets.test.ts src/features/routines && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/__tests__/supersets.test.ts`:

```ts
import { moveItem, normalizeSupersets, toggleSupersetWithNext } from '@/features/supersets';

const items = (...groups: (number | null)[]) => groups.map((g, i) => ({ id: String.fromCharCode(97 + i), supersetGroup: g }));
const groupsOf = (list: { supersetGroup: number | null }[]) => list.map((x) => x.supersetGroup);

describe('normalizeSupersets', () => {
  it('mantém grupos contíguos e renumera na ordem', () => {
    expect(groupsOf(normalizeSupersets(items(5, 5, null, 3, 3)))).toEqual([1, 1, null, 2, 2]);
  });

  it('desfaz grupo com um membro só', () => {
    expect(groupsOf(normalizeSupersets(items(1, null, 2, 2)))).toEqual([null, null, 1, 1]);
  });

  it('o mesmo número separado por outro item vira grupos distintos', () => {
    expect(groupsOf(normalizeSupersets(items(1, 1, null, 1, 1)))).toEqual([1, 1, null, 2, 2]);
  });

  it('não altera a entrada', () => {
    const input = items(4, 4);
    normalizeSupersets(input);
    expect(groupsOf(input)).toEqual([4, 4]);
  });
});

describe('toggleSupersetWithNext', () => {
  it('liga dois itens soltos', () => {
    expect(groupsOf(toggleSupersetWithNext(items(null, null, null), 'a'))).toEqual([1, 1, null]);
  });

  it('o próximo entra no grupo do atual, e o grupo inteiro do próximo vem junto', () => {
    expect(groupsOf(toggleSupersetWithNext(items(1, 1, null), 'b'))).toEqual([1, 1, 1]);
    expect(groupsOf(toggleSupersetWithNext(items(null, 1, 1), 'a'))).toEqual([1, 1, 1]);
  });

  it('separa no ponto pedido', () => {
    expect(groupsOf(toggleSupersetWithNext(items(1, 1, 1), 'b'))).toEqual([1, 1, null]);
    expect(groupsOf(toggleSupersetWithNext(items(1, 1, 1), 'a'))).toEqual([null, 1, 1]);
  });

  it('último item ou id desconhecido não muda nada', () => {
    expect(groupsOf(toggleSupersetWithNext(items(null, null), 'b'))).toEqual([null, null]);
    expect(groupsOf(toggleSupersetWithNext(items(1, 1), 'x'))).toEqual([1, 1]);
  });
});

describe('moveItem', () => {
  it('troca com o vizinho e respeita os limites', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });
});
```

`src/features/routines/__tests__/routine-draft.test.ts`:

```ts
import type { RoutineDetail } from '@/domain/types';
import {
  addExercisesAction, emptyRoutine, nextRestOption, nextRoutinePosition, normalizeDraft, routineDraftReducer, validateDraft,
} from '@/features/routines/routine-draft';

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

function withTwoExercises(): RoutineDetail {
  const newId = counter();
  return routineDraftReducer(emptyRoutine('r1'), addExercisesAction(['bench', 'pullup'], newId));
}

describe('routineDraftReducer', () => {
  it('renomeia', () => {
    expect(routineDraftReducer(emptyRoutine('r1'), { type: 'rename', name: 'Push' }).name).toBe('Push');
  });

  it('adiciona exercícios com 3 séries normais vazias', () => {
    const d = withTwoExercises();
    expect(d.exercises.map((e) => [e.id, e.exerciseId, e.position])).toEqual([['id-1', 'bench', 0], ['id-5', 'pullup', 1]]);
    expect(d.exercises[0].sets.map((s) => [s.id, s.position, s.setType, s.targetReps])).toEqual([
      ['id-2', 0, 'normal', null], ['id-3', 1, 'normal', null], ['id-4', 2, 'normal', null],
    ]);
    expect(d.exercises[0].supersetGroup).toBeNull();
    expect(d.exercises[0].restSeconds).toBeNull();
  });

  it('define alvo, cicla tipo e adiciona série copiando os alvos da última', () => {
    let d = withTwoExercises();
    d = routineDraftReducer(d, { type: 'setTarget', routineExerciseId: 'id-1', setId: 'id-4', field: 'targetWeightKg', value: 60 });
    d = routineDraftReducer(d, { type: 'setTarget', routineExerciseId: 'id-1', setId: 'id-4', field: 'targetReps', value: 10 });
    d = routineDraftReducer(d, { type: 'cycleSetType', routineExerciseId: 'id-1', setId: 'id-2' });
    d = routineDraftReducer(d, { type: 'addSet', routineExerciseId: 'id-1', setId: 'novo' });
    const sets = d.exercises[0].sets;
    expect(sets[0].setType).toBe('warmup');
    expect(sets.map((s) => s.id)).toEqual(['id-2', 'id-3', 'id-4', 'novo']);
    expect(sets[3]).toEqual({ id: 'novo', position: 3, setType: 'normal', targetWeightKg: 60, targetReps: 10, targetDurationS: null, targetDistanceM: null });
  });

  it('remove série e renumera', () => {
    const d = routineDraftReducer(withTwoExercises(), { type: 'removeSet', routineExerciseId: 'id-1', setId: 'id-3' });
    expect(d.exercises[0].sets.map((s) => [s.id, s.position])).toEqual([['id-2', 0], ['id-4', 1]]);
  });

  it('descanso e supersérie', () => {
    let d = withTwoExercises();
    d = routineDraftReducer(d, { type: 'setRest', routineExerciseId: 'id-5', restSeconds: 120 });
    d = routineDraftReducer(d, { type: 'toggleSupersetWithNext', routineExerciseId: 'id-1' });
    expect(d.exercises.map((e) => e.supersetGroup)).toEqual([1, 1]);
    expect(d.exercises[1].restSeconds).toBe(120);
    d = routineDraftReducer(d, { type: 'toggleSupersetWithNext', routineExerciseId: 'id-1' });
    expect(d.exercises.map((e) => e.supersetGroup)).toEqual([null, null]);
  });

  it('remover exercício renumera e desfaz o grupo que sobra com 1', () => {
    let d = routineDraftReducer(withTwoExercises(), { type: 'toggleSupersetWithNext', routineExerciseId: 'id-1' });
    d = routineDraftReducer(d, { type: 'removeExercise', routineExerciseId: 'id-1' });
    expect(d.exercises.map((e) => [e.id, e.position, e.supersetGroup])).toEqual([['id-5', 0, null]]);
  });

  it('move exercício e renumera as posições', () => {
    const d = routineDraftReducer(withTwoExercises(), { type: 'moveExercise', routineExerciseId: 'id-5', direction: -1 });
    expect(d.exercises.map((e) => [e.id, e.position])).toEqual([['id-5', 0], ['id-1', 1]]);
  });
});

describe('normalizeDraft', () => {
  it('ordena por position e renumera exercícios e séries a partir de 0', () => {
    const d: RoutineDetail = {
      id: 'r', name: 'X', notes: '', position: 3,
      exercises: [
        { id: 'b', exerciseId: 'e2', position: 7, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
        { id: 'a', exerciseId: 'e1', position: 2, supersetGroup: null, restSeconds: null, notes: '', sets: [
          { id: 's2', position: 9, setType: 'normal', targetWeightKg: null, targetReps: null, targetDurationS: null, targetDistanceM: null },
          { id: 's1', position: 4, setType: 'normal', targetWeightKg: null, targetReps: null, targetDurationS: null, targetDistanceM: null },
        ] },
      ],
    };
    const n = normalizeDraft(d);
    expect(n.exercises.map((e) => [e.id, e.position])).toEqual([['a', 0], ['b', 1]]);
    expect(n.exercises[0].sets.map((s) => [s.id, s.position])).toEqual([['s1', 0], ['s2', 1]]);
    expect(n.position).toBe(3);
  });
});

describe('auxiliares', () => {
  it('validateDraft exige nome e exercício', () => {
    expect(validateDraft(emptyRoutine('r'))).toBe('Dê um nome à rotina.');
    expect(validateDraft({ ...emptyRoutine('r'), name: '  Push ' })).toBe('Adicione ao menos um exercício.');
    expect(validateDraft({ ...withTwoExercises(), name: 'Push' })).toBeNull();
  });

  it('nextRoutinePosition', () => {
    expect(nextRoutinePosition([])).toBe(0);
    expect(nextRoutinePosition([{ position: 0 }, { position: 4 }])).toBe(5);
  });

  it('nextRestOption cicla padrão → 30s → ... → 5min → padrão', () => {
    expect(nextRestOption(null)).toBe(30);
    expect(nextRestOption(90)).toBe(120);
    expect(nextRestOption(300)).toBeNull();
    expect(nextRestOption(100)).toBeNull();
  });
});
```

Run: `npx jest src/features/__tests__/supersets.test.ts src/features/routines` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Superséries**

`src/features/supersets.ts`:

```ts
/** Qualquer item com supersérie: exercício de rotina ou de treino. */
export interface Groupable {
  id: string;
  supersetGroup: number | null;
}

const maxGroup = (items: Groupable[]) => items.reduce((m, x) => Math.max(m, x.supersetGroup ?? 0), 0);

/**
 * Normaliza os grupos de uma lista JÁ na ordem final:
 * - um grupo só vale para membros contíguos; o mesmo número reaparecendo depois de outro item vira grupo novo;
 * - grupo com um membro só é desfeito (null);
 * - os grupos são renumerados 1..k na ordem em que aparecem.
 * Não altera a entrada.
 */
export function normalizeSupersets<T extends Groupable>(items: T[]): T[] {
  const runs: { group: number; start: number; end: number }[] = [];
  items.forEach((item, i) => {
    if (item.supersetGroup === null) return;
    const last = runs[runs.length - 1];
    if (last && last.group === item.supersetGroup && last.end === i - 1) last.end = i;
    else runs.push({ group: item.supersetGroup, start: i, end: i });
  });
  const result: T[] = items.map((item) => ({ ...item, supersetGroup: null }));
  let next = 1;
  for (const run of runs) {
    if (run.end === run.start) continue;
    for (let i = run.start; i <= run.end; i++) result[i] = { ...result[i], supersetGroup: next };
    next++;
  }
  return result;
}

/**
 * Liga `id` ao próximo item (o grupo inteiro do próximo entra junto) ou, se os dois já estão no
 * mesmo grupo, separa o grupo nesse ponto. Devolve a lista normalizada; no último item, só normaliza.
 */
export function toggleSupersetWithNext<T extends Groupable>(items: T[], id: string): T[] {
  const i = items.findIndex((x) => x.id === id);
  if (i < 0 || i === items.length - 1) return normalizeSupersets(items);
  const current = items[i];
  const next = items[i + 1];
  const draft: T[] = items.map((x) => ({ ...x }));
  if (current.supersetGroup !== null && current.supersetGroup === next.supersetGroup) {
    const fresh = maxGroup(items) + 1;
    for (let j = i + 1; j < draft.length && items[j].supersetGroup === current.supersetGroup; j++) {
      draft[j] = { ...draft[j], supersetGroup: fresh };
    }
    return normalizeSupersets(draft);
  }
  const group = current.supersetGroup ?? maxGroup(items) + 1;
  draft[i] = { ...draft[i], supersetGroup: group };
  draft[i + 1] = { ...draft[i + 1], supersetGroup: group };
  if (next.supersetGroup !== null) {
    for (let j = i + 2; j < draft.length && items[j].supersetGroup === next.supersetGroup; j++) {
      draft[j] = { ...draft[j], supersetGroup: group };
    }
  }
  return normalizeSupersets(draft);
}

/** Troca o item com o vizinho (−1 sobe, +1 desce). Fora dos limites, devolve a mesma lista. */
export function moveItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const copy = [...items];
  [copy[index], copy[target]] = [copy[target], copy[index]];
  return copy;
}
```

- [ ] **Step 3: Rascunho de rotina**

`src/features/routines/routine-draft.ts`:

```ts
import { byPosition, type RoutineDetail, type RoutineExercise, type RoutineSet } from '@/domain/types';
import { moveItem, normalizeSupersets, toggleSupersetWithNext } from '@/features/supersets';
import { nextSetType } from '@/features/workout/set-fields';

export type TargetField = 'targetWeightKg' | 'targetReps' | 'targetDurationS' | 'targetDistanceM';

/** Ações do editor. Os ids novos vêm prontos na ação: o reducer é puro (StrictMode-safe). */
export type DraftAction =
  | { type: 'rename'; name: string }
  | { type: 'addExercises'; items: { id: string; exerciseId: string; setIds: string[] }[] }
  | { type: 'removeExercise'; routineExerciseId: string }
  | { type: 'moveExercise'; routineExerciseId: string; direction: -1 | 1 }
  | { type: 'addSet'; routineExerciseId: string; setId: string }
  | { type: 'removeSet'; routineExerciseId: string; setId: string }
  | { type: 'cycleSetType'; routineExerciseId: string; setId: string }
  | { type: 'setTarget'; routineExerciseId: string; setId: string; field: TargetField; value: number | null }
  | { type: 'setRest'; routineExerciseId: string; restSeconds: number | null }
  | { type: 'toggleSupersetWithNext'; routineExerciseId: string };

export const DEFAULT_ROUTINE_SETS = 3;

/** Opções do botão de descanso; `null` = padrão do perfil. */
export const REST_OPTIONS: (number | null)[] = [null, 30, 45, 60, 90, 120, 150, 180, 240, 300];

export function nextRestOption(current: number | null): number | null {
  const i = REST_OPTIONS.indexOf(current);
  return i < 0 ? null : REST_OPTIONS[(i + 1) % REST_OPTIONS.length];
}

export function emptyRoutine(id: string): RoutineDetail {
  return { id, name: '', notes: '', position: 0, exercises: [] };
}

const emptySet = (id: string, position: number): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: null, targetReps: null, targetDurationS: null, targetDistanceM: null,
});

/** Ordena exercícios e séries por position, renumera a partir de 0 e normaliza as superséries. */
export function normalizeDraft(d: RoutineDetail): RoutineDetail {
  const exercises = [...d.exercises].sort(byPosition).map((e, i) => ({
    ...e,
    position: i,
    sets: [...e.sets].sort(byPosition).map((s, j) => ({ ...s, position: j })),
  }));
  return { ...d, exercises: normalizeSupersets(exercises) };
}

const mapExercise = (d: RoutineDetail, id: string, fn: (e: RoutineExercise) => RoutineExercise): RoutineDetail => ({
  ...d,
  exercises: d.exercises.map((e) => (e.id === id ? fn(e) : e)),
});

const mapSet = (e: RoutineExercise, setId: string, fn: (s: RoutineSet) => RoutineSet): RoutineExercise => ({
  ...e,
  sets: e.sets.map((s) => (s.id === setId ? fn(s) : s)),
});

const ordered = (d: RoutineDetail) => [...d.exercises].sort(byPosition);

const withTarget = (s: RoutineSet, field: TargetField, value: number | null): RoutineSet => {
  const next = { ...s };
  next[field] = value;
  return next;
};

export function routineDraftReducer(state: RoutineDetail, action: DraftAction): RoutineDetail {
  switch (action.type) {
    case 'rename':
      return { ...state, name: action.name };
    case 'addExercises': {
      const start = state.exercises.length;
      const added: RoutineExercise[] = action.items.map((item, k) => ({
        id: item.id,
        exerciseId: item.exerciseId,
        position: start + k,
        supersetGroup: null,
        restSeconds: null,
        notes: '',
        sets: item.setIds.map((setId, j) => emptySet(setId, j)),
      }));
      return { ...state, exercises: [...ordered(state), ...added] };
    }
    case 'removeExercise':
      return normalizeDraft({ ...state, exercises: state.exercises.filter((e) => e.id !== action.routineExerciseId) });
    case 'moveExercise': {
      const list = ordered(state);
      const index = list.findIndex((e) => e.id === action.routineExerciseId);
      const moved = moveItem(list, index, action.direction).map((e, i) => ({ ...e, position: i }));
      return { ...state, exercises: normalizeSupersets(moved) };
    }
    case 'addSet':
      return mapExercise(state, action.routineExerciseId, (e) => {
        const sets = [...e.sets].sort(byPosition);
        const last = sets.length > 0 ? sets[sets.length - 1] : null;
        const position = last ? last.position + 1 : 0;
        const base = emptySet(action.setId, position);
        const copy = last
          ? { ...base, targetWeightKg: last.targetWeightKg, targetReps: last.targetReps, targetDurationS: last.targetDurationS, targetDistanceM: last.targetDistanceM }
          : base;
        return { ...e, sets: [...sets, copy] };
      });
    case 'removeSet':
      return mapExercise(state, action.routineExerciseId, (e) => ({
        ...e,
        sets: [...e.sets].sort(byPosition).filter((s) => s.id !== action.setId).map((s, j) => ({ ...s, position: j })),
      }));
    case 'cycleSetType':
      return mapExercise(state, action.routineExerciseId, (e) => mapSet(e, action.setId, (s) => ({ ...s, setType: nextSetType(s.setType) })));
    case 'setTarget':
      return mapExercise(state, action.routineExerciseId, (e) => mapSet(e, action.setId, (s) => withTarget(s, action.field, action.value)));
    case 'setRest':
      return mapExercise(state, action.routineExerciseId, (e) => ({ ...e, restSeconds: action.restSeconds }));
    case 'toggleSupersetWithNext':
      return { ...state, exercises: toggleSupersetWithNext(ordered(state), action.routineExerciseId) };
  }
}

/** Cria a ação de adicionar exercícios, gerando os ids (exercício + séries vazias). */
export function addExercisesAction(exerciseIds: string[], newId: () => string, setsPerExercise = DEFAULT_ROUTINE_SETS): DraftAction {
  return {
    type: 'addExercises',
    items: exerciseIds.map((exerciseId) => ({
      id: newId(),
      exerciseId,
      setIds: Array.from({ length: setsPerExercise }, () => newId()),
    })),
  };
}

/** Mensagem do primeiro problema que impede salvar, ou null. */
export function validateDraft(d: RoutineDetail): string | null {
  if (d.name.trim() === '') return 'Dê um nome à rotina.';
  if (d.exercises.length === 0) return 'Adicione ao menos um exercício.';
  return null;
}

export function nextRoutinePosition(routines: { position: number }[]): number {
  return routines.length === 0 ? 0 : Math.max(...routines.map((r) => r.position)) + 1;
}
```

Nota de ids: em `addExercisesAction`, o `id` do exercício é gerado antes dos ids das séries (por isso o teste espera `id-1` para o supino e `id-2..id-4` para as séries).

Run: `npx jest src/features/__tests__/supersets.test.ts src/features/routines && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/features/supersets.ts src/features/__tests__/supersets.test.ts src/features/routines/routine-draft.ts src/features/routines/__tests__/routine-draft.test.ts
git commit -m "feat(rotinas): regras de supersérie e reducer puro do rascunho de rotina

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 7: Editor de rotina (criar, editar, excluir)

**Goal:** Telas `routine/new` e `routine/[id]` sobre um componente `RoutineEditor` que usa o reducer da Task 6, o seletor da Task 5 e células numéricas que gravam ao sair do campo. Salva com `repos.routines.save` e exclui com confirmação.

**Files:**
- Create: `src/features/workout/components/FieldCell.tsx`, `src/features/workout/components/SetBadge.tsx`, `src/features/routines/RoutineExerciseCard.tsx`, `src/features/routines/RoutineEditor.tsx`, `app/(app)/routine/new.tsx`, `app/(app)/routine/[id].tsx`
- Test: `src/features/workout/components/__tests__/FieldCell.test.tsx`, `src/features/routines/__tests__/RoutineEditor.test.tsx`

**Acceptance Criteria:**
- [ ] `FieldCell` mostra o valor armazenado formatado; enquanto o usuário digita mostra o rascunho; ao sair do campo, grava o valor convertido (vírgula, unidade) só se mudou; texto inválido fica vermelho e não grava.
- [ ] Criar rotina: nome, adicionar exercícios pelo seletor (3 séries cada), alvos por série (colunas de `visibleFields`), tipo de série tocando no número, descanso por exercício (padrão, 30s ... 5min), mover, supersérie com o próximo, remover série e exercício; "Salvar" grava com `position = max + 1` e volta.
- [ ] Sem nome ou sem exercício, mostra o erro e não grava.
- [ ] Editar carrega a rotina existente e salva no mesmo id e position; "Excluir rotina" pede confirmação e apaga.

**Verify:** `npx jest src/features && npx expo customize tsconfig.json && npx tsc --noEmit` → todos passam, sem erro de tipo

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/workout/components/__tests__/FieldCell.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FieldCell } from '@/features/workout/components/FieldCell';

describe('FieldCell', () => {
  it('mostra o valor gravado e grava o digitado ao sair, convertendo', async () => {
    const onCommit = jest.fn();
    await render(<FieldCell field="weightKg" value={80} unit="metric" accessibilityLabel="Peso" onCommit={onCommit} />);
    const input = screen.getByLabelText('Peso');
    expect(input.props.value).toBe('80');
    await fireEvent.changeText(input, '82,5');
    expect(screen.getByLabelText('Peso').props.value).toBe('82,5');
    await fireEvent(screen.getByLabelText('Peso'), 'blur');
    expect(onCommit).toHaveBeenCalledWith(82.5);
  });

  it('não grava se nada mudou e não grava texto inválido', async () => {
    const onCommit = jest.fn();
    const onDraftChange = jest.fn();
    await render(<FieldCell field="reps" value={8} unit="metric" accessibilityLabel="Reps" onCommit={onCommit} onDraftChange={onDraftChange} />);
    await fireEvent.changeText(screen.getByLabelText('Reps'), '8');
    await fireEvent(screen.getByLabelText('Reps'), 'blur');
    expect(onCommit).not.toHaveBeenCalled();
    expect(onDraftChange).toHaveBeenLastCalledWith(undefined);
    await fireEvent.changeText(screen.getByLabelText('Reps'), 'oito');
    expect(onDraftChange).toHaveBeenLastCalledWith('oito');
    await fireEvent(screen.getByLabelText('Reps'), 'blur');
    expect(onCommit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Reps').props.value).toBe('oito');
  });

  it('peso em lb grava em kg', async () => {
    const onCommit = jest.fn();
    await render(<FieldCell field="weightKg" value={null} unit="imperial" accessibilityLabel="Peso" onCommit={onCommit} />);
    await fireEvent.changeText(screen.getByLabelText('Peso'), '100');
    await fireEvent(screen.getByLabelText('Peso'), 'blur');
    expect(onCommit).toHaveBeenCalledWith(45.359);
  });
});
```

`src/features/routines/__tests__/RoutineEditor.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import type { RoutineDetail } from '@/domain/types';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { emptyRoutine } from '@/features/routines/routine-draft';
import { renderWithData, testRepos } from '@/testing/render';

const BENCH = GLOBAL_EXERCISES[0].name;
const PULLUP = GLOBAL_EXERCISES[1].name;

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

const callbacks = () => ({ onSaved: jest.fn(), onCancel: jest.fn(), onDeleted: jest.fn() });

describe('RoutineEditor', () => {
  it('cria uma rotina com supersérie e alvo', async () => {
    const cb = callbacks();
    const { repos } = await renderWithData(<RoutineEditor initial={emptyRoutine('r-new')} isNew newId={counter()} {...cb} />);

    await fireEvent.changeText(screen.getByLabelText('Nome da rotina'), 'Push');
    await fireEvent.press(screen.getByText('Adicionar exercício'));
    await fireEvent.press(await screen.findByText(BENCH));
    await fireEvent.press(screen.getByText(PULLUP));
    await fireEvent.press(screen.getByText('Adicionar (2)'));

    await fireEvent.press(await screen.findByLabelText(`Agrupar ${BENCH} com o próximo`));
    const reps = screen.getByLabelText(`Alvo Reps, série 1, ${BENCH}`);
    await fireEvent.changeText(reps, '8');
    await fireEvent(reps, 'blur');
    await fireEvent.press(screen.getByLabelText(`Descanso de ${PULLUP}`));

    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalledTimes(1));

    const saved = await repos.routines.get('r-new');
    expect(saved?.name).toBe('Push');
    expect(saved?.position).toBe(0);
    expect(saved?.exercises.map((e) => [e.exerciseId, e.position, e.supersetGroup])).toEqual([[BENCH_ID, 0, 1], [PULLUP_ID, 1, 1]]);
    expect(saved?.exercises[0].sets.map((s) => s.targetReps)).toEqual([8, null, null]);
    expect(saved?.exercises[1].restSeconds).toBe(30);
  });

  it('não salva sem nome', async () => {
    const cb = callbacks();
    const { repos } = await renderWithData(<RoutineEditor initial={emptyRoutine('r-new')} isNew newId={counter()} {...cb} />);
    await fireEvent.press(screen.getByText('Salvar'));
    expect(await screen.findByText('Dê um nome à rotina.')).toBeTruthy();
    expect(cb.onSaved).not.toHaveBeenCalled();
    expect(await repos.routines.list()).toEqual([]);
  });

  it('nova rotina vai para o fim da lista', async () => {
    const repos = testRepos();
    await repos.routines.save({ id: 'r0', name: 'Antiga', notes: '', position: 4, exercises: [] });
    const cb = callbacks();
    const initial: RoutineDetail = {
      id: 'r-new', name: 'Pull', notes: '', position: 0,
      exercises: [{ id: 'e1', exerciseId: PULLUP_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
    };
    await renderWithData(<RoutineEditor initial={initial} isNew newId={counter()} {...cb} />, { repos });
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalled());
    expect((await repos.routines.get('r-new'))?.position).toBe(5);
  });

  it('edita e exclui com confirmação', async () => {
    const repos = testRepos();
    const routine: RoutineDetail = {
      id: 'r1', name: 'Legs', notes: '', position: 2,
      exercises: [{ id: 'e1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
    };
    await repos.routines.save(routine);
    const cb = callbacks();
    await renderWithData(<RoutineEditor initial={routine} isNew={false} newId={counter()} {...cb} />, { repos });

    await fireEvent.changeText(screen.getByLabelText('Nome da rotina'), 'Pernas');
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(cb.onSaved).toHaveBeenCalled());
    expect(await repos.routines.get('r1')).toMatchObject({ name: 'Pernas', position: 2 });

    await fireEvent.press(screen.getByText('Excluir rotina'));
    expect(await screen.findByText('Excluir rotina?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Excluir'));
    await waitFor(() => expect(cb.onDeleted).toHaveBeenCalled());
    expect(await repos.routines.get('r1')).toBeNull();
  });
});
```

Run: `npx jest src/features/workout/components src/features/routines` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Célula numérica e selo da série**

`src/features/workout/components/FieldCell.tsx`:

```tsx
import { useState } from 'react';
import type { UnitSystem } from '@/domain/types';
import type { SetField } from '@/domain/validation';
import { NumericField } from '@/ui/components';
import { fieldKind, formatFieldValue, parseFieldInput } from '../set-fields';

export interface FieldCellProps {
  field: SetField;
  /** Valor armazenado (kg, metros, segundos). */
  value: number | null;
  unit: UnitSystem;
  accessibilityLabel: string;
  placeholder?: string;
  error?: boolean;
  completed?: boolean;
  /** Valor convertido, chamado ao sair do campo e só se mudou. */
  onCommit: (value: number | null) => void;
  /** Texto ainda não gravado (`undefined` depois de gravar). Permite ao ✓ usar o que está digitado. */
  onDraftChange?: (text: string | undefined) => void;
}

/**
 * Fora de edição mostra o valor gravado (vindo do repositório). Enquanto o usuário digita, mostra o
 * rascunho. Ao sair, converte e grava; texto inválido fica vermelho e continua no campo.
 */
export function FieldCell({ field, value, unit, accessibilityLabel, placeholder = '', error = false, completed = false, onCommit, onDraftChange }: FieldCellProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const commit = () => {
    if (draft === null) return;
    const parsed = parseFieldInput(field, draft, unit);
    if (!parsed.ok) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setDraft(null);
    onDraftChange?.(undefined);
    if (parsed.value !== value) onCommit(parsed.value);
  };

  return (
    <NumericField
      value={draft ?? formatFieldValue(field, value, unit)}
      kind={fieldKind(field)}
      placeholder={placeholder}
      accessibilityLabel={accessibilityLabel}
      error={error || invalid}
      highlighted={completed}
      onChangeText={(text) => {
        setDraft(text);
        setInvalid(false);
        onDraftChange?.(text);
      }}
      onBlur={commit}
    />
  );
}
```

`src/features/workout/components/SetBadge.tsx`:

```tsx
import { StyleSheet, View } from 'react-native';
import type { SetType } from '@/domain/types';
import { AppText } from '@/ui/components';
import { colors, radii } from '@/ui/theme';

const COLORS: Record<SetType, string> = { normal: colors.text, warmup: colors.warmup, drop: '#A78BFA', failure: colors.danger };

/** Número da série (normais) ou A/D/F, na cor do tipo. */
export function SetBadge({ label, setType }: { label: string; setType: SetType }) {
  return (
    <View style={[styles.badge, setType !== 'normal' && styles.special]}>
      <AppText variant="heading" tabular style={{ color: COLORS[setType] }}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { minWidth: 28, height: 28, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  special: { backgroundColor: colors.surfaceAlt },
});
```

- [ ] **Step 3: Cartão de exercício e editor**

`src/features/routines/RoutineExerciseCard.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { byPosition, type Exercise, type RoutineExercise, type UnitSystem } from '@/domain/types';
import { formatDuration } from '@/domain/units';
import { visibleFields, type SetField } from '@/domain/validation';
import { FieldCell } from '@/features/workout/components/FieldCell';
import { SetBadge } from '@/features/workout/components/SetBadge';
import { FIELD_NAMES, fieldLabel, setBadges } from '@/features/workout/set-fields';
import { AppText, Button, Card, IconButton } from '@/ui/components';
import { colors, spacing, supersetColor } from '@/ui/theme';
import { nextRestOption, type DraftAction, type TargetField } from './routine-draft';

type TargetableField = Exclude<SetField, 'rpe'>;

const TARGET_OF: Record<TargetableField, TargetField> = {
  weightKg: 'targetWeightKg',
  reps: 'targetReps',
  durationS: 'targetDurationS',
  distanceM: 'targetDistanceM',
};

export interface RoutineExerciseCardProps {
  routineExercise: RoutineExercise;
  exercise: Exercise | null;
  unit: UnitSystem;
  isFirst: boolean;
  isLast: boolean;
  linkedWithNext: boolean;
  dispatch: (action: DraftAction) => void;
  newId: () => string;
}

export function RoutineExerciseCard({ routineExercise: re, exercise, unit, isFirst, isLast, linkedWithNext, dispatch, newId }: RoutineExerciseCardProps) {
  const name = exercise?.name ?? 'Exercício';
  const trackingType = exercise?.trackingType ?? 'weight_reps';
  const fields = visibleFields(trackingType).filter((f): f is TargetableField => f !== 'rpe');
  const sets = [...re.sets].sort(byPosition);
  const badges = setBadges(sets.map((s) => s.setType));
  const accent = re.supersetGroup !== null ? supersetColor(re.supersetGroup) : undefined;

  return (
    <Card accentColor={accent}>
      <View style={styles.header}>
        <View style={styles.title}>
          {re.supersetGroup !== null ? <AppText variant="caption" style={{ color: accent }}>Supersérie</AppText> : null}
          <AppText variant="heading" tone="primary" numberOfLines={2}>{name}</AppText>
        </View>
        <IconButton icon="arrow-up" accessibilityLabel={`Mover ${name} para cima`} disabled={isFirst} onPress={() => dispatch({ type: 'moveExercise', routineExerciseId: re.id, direction: -1 })} />
        <IconButton icon="arrow-down" accessibilityLabel={`Mover ${name} para baixo`} disabled={isLast} onPress={() => dispatch({ type: 'moveExercise', routineExerciseId: re.id, direction: 1 })} />
        <IconButton
          icon={linkedWithNext ? 'unlink-outline' : 'link-outline'}
          accessibilityLabel={linkedWithNext ? `Separar ${name} do próximo` : `Agrupar ${name} com o próximo`}
          disabled={isLast}
          onPress={() => dispatch({ type: 'toggleSupersetWithNext', routineExerciseId: re.id })}
        />
        <IconButton icon="trash-outline" accessibilityLabel={`Remover ${name}`} color={colors.danger} onPress={() => dispatch({ type: 'removeExercise', routineExerciseId: re.id })} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Descanso de ${name}`}
        onPress={() => dispatch({ type: 'setRest', routineExerciseId: re.id, restSeconds: nextRestOption(re.restSeconds) })}
        style={styles.rest}
      >
        <Ionicons name="timer-outline" size={16} color={colors.primary} />
        <AppText variant="label" tone="primary">Descanso: {re.restSeconds === null ? 'padrão do perfil' : formatDuration(re.restSeconds)}</AppText>
      </Pressable>

      <View style={styles.row}>
        <AppText variant="caption" tone="faint" style={styles.colSet}>Série</AppText>
        {fields.map((f) => (
          <AppText key={f} variant="caption" tone="faint" center style={styles.colField}>{fieldLabel(f, trackingType, unit)}</AppText>
        ))}
        <View style={styles.colAction} />
      </View>

      {sets.map((s, i) => (
        <View key={s.id} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Tipo da série ${i + 1} de ${name}`}
            onPress={() => dispatch({ type: 'cycleSetType', routineExerciseId: re.id, setId: s.id })}
            style={styles.colSet}
          >
            <SetBadge label={badges[i]} setType={s.setType} />
          </Pressable>
          {fields.map((f) => (
            <View key={f} style={styles.colField}>
              <FieldCell
                field={f}
                value={s[TARGET_OF[f]]}
                unit={unit}
                placeholder="—"
                accessibilityLabel={`Alvo ${FIELD_NAMES[f]}, série ${i + 1}, ${name}`}
                onCommit={(value) => dispatch({ type: 'setTarget', routineExerciseId: re.id, setId: s.id, field: TARGET_OF[f], value })}
              />
            </View>
          ))}
          <View style={styles.colAction}>
            <IconButton icon="close" accessibilityLabel={`Remover série ${i + 1} de ${name}`} onPress={() => dispatch({ type: 'removeSet', routineExerciseId: re.id, setId: s.id })} />
          </View>
        </View>
      ))}

      <Button label="Adicionar série" icon="add" variant="ghost" size="sm" onPress={() => dispatch({ type: 'addSet', routineExerciseId: re.id, setId: newId() })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { flex: 1, gap: 2 },
  rest: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  colSet: { width: 44 },
  colField: { flex: 1 },
  colAction: { width: 36, alignItems: 'center' },
});
```

`src/features/routines/RoutineEditor.tsx`:

```tsx
import { useMemo, useReducer, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import { byPosition, type Exercise, type RoutineDetail } from '@/domain/types';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { appNewId } from '@/services/ids';
import { AppText, Button, ConfirmDialog, EmptyState, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { addExercisesAction, nextRoutinePosition, normalizeDraft, routineDraftReducer, validateDraft } from './routine-draft';
import { RoutineExerciseCard } from './RoutineExerciseCard';

export interface RoutineEditorProps {
  initial: RoutineDetail;
  isNew: boolean;
  onSaved: () => void;
  onCancel: () => void;
  onDeleted: () => void;
  newId?: () => string;
}

export function RoutineEditor({ initial, isNew, onSaved, onCancel, onDeleted, newId = appNewId }: RoutineEditorProps) {
  const { repos } = useData();
  const [draft, dispatch] = useReducer(routineDraftReducer, initial, normalizeDraft);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const catalog = useLiveQuery((r) => r.exercises.list({ includeArchived: true }), []);
  const profile = useLiveQuery((r) => r.profile.get(), []);
  const byId = useMemo(() => new Map((catalog.data ?? []).map((e) => [e.id, e])), [catalog.data]);
  const unit = profile.data?.unitSystem ?? 'metric';
  const exercises = [...draft.exercises].sort(byPosition);

  const save = async () => {
    const problem = validateDraft(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const position = isNew ? nextRoutinePosition(await repos.routines.list()) : draft.position;
      await repos.routines.save(normalizeDraft({ ...draft, name: draft.name.trim(), position }));
      onSaved();
    } catch {
      setError('Não foi possível salvar a rotina.');
      setSaving(false);
    }
  };

  const remove = async () => {
    setConfirmDelete(false);
    await repos.routines.delete(draft.id);
    onDeleted();
  };

  const addPicked = (picked: Exercise[]) => {
    setPickerOpen(false);
    dispatch(addExercisesAction(picked.map((e) => e.id), newId));
  };

  const header = (
    <View style={styles.topBar}>
      <Button label="Cancelar" variant="ghost" size="sm" onPress={onCancel} />
      <AppText variant="heading" center style={styles.topTitle}>{isNew ? 'Nova rotina' : 'Editar rotina'}</AppText>
      <Button label="Salvar" size="sm" onPress={() => void save()} loading={saving} />
    </View>
  );

  return (
    <View style={styles.root}>
      <ScreenContainer header={header}>
        <TextField
          label="Nome"
          placeholder="Ex.: Treino A — Peito e tríceps"
          accessibilityLabel="Nome da rotina"
          value={draft.name}
          onChangeText={(name) => dispatch({ type: 'rename', name })}
        />
        {error ? <AppText tone="danger">{error}</AppText> : null}
        {exercises.length === 0 ? (
          <EmptyState icon="barbell-outline" title="Sem exercícios" message="Adicione os exercícios desta rotina." />
        ) : (
          exercises.map((e, i) => (
            <RoutineExerciseCard
              key={e.id}
              routineExercise={e}
              exercise={byId.get(e.exerciseId) ?? null}
              unit={unit}
              isFirst={i === 0}
              isLast={i === exercises.length - 1}
              linkedWithNext={e.supersetGroup !== null && exercises[i + 1]?.supersetGroup === e.supersetGroup}
              dispatch={dispatch}
              newId={newId}
            />
          ))
        )}
        <Button label="Adicionar exercício" icon="add" variant="secondary" onPress={() => setPickerOpen(true)} fullWidth />
        {!isNew ? <Button label="Excluir rotina" icon="trash-outline" variant="danger" onPress={() => setConfirmDelete(true)} fullWidth /> : null}
      </ScreenContainer>
      <ExercisePicker visible={pickerOpen} onClose={() => setPickerOpen(false)} onConfirm={addPicked} />
      <ConfirmDialog
        visible={confirmDelete}
        title="Excluir rotina?"
        message="Os treinos já feitos com ela continuam no histórico."
        confirmLabel="Excluir"
        destructive
        onConfirm={() => void remove()}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt,
  },
  topTitle: { flex: 1 },
});
```

Run: `npx jest src/features/workout/components src/features/routines` → Expected: PASS

- [ ] **Step 4: Rotas**

`app/(app)/routine/new.tsx`:

```tsx
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { emptyRoutine } from '@/features/routines/routine-draft';
import { appNewId } from '@/services/ids';
import { colors } from '@/ui/theme';

export default function NewRoutineScreen() {
  const router = useRouter();
  const [initial] = useState(() => emptyRoutine(appNewId()));
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <RoutineEditor initial={initial} isNew onSaved={close} onCancel={close} onDeleted={close} />
    </SafeAreaView>
  );
}
```

`app/(app)/routine/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import type { RoutineDetail } from '@/domain/types';
import { RoutineEditor } from '@/features/routines/RoutineEditor';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function EditRoutineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const routine = useLiveQuery((r) => r.routines.get(id), [id]);
  // O editor trabalha sobre um rascunho: congela a primeira leitura (mudanças vindas do sync
  // durante a edição não sobrescrevem o que o usuário está digitando).
  const [initial, setInitial] = useState<RoutineDetail | null>(null);
  useEffect(() => {
    if (initial === null && routine.data) setInitial(routine.data);
  }, [routine.data, initial]);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {initial ? (
        <RoutineEditor key={initial.id} initial={initial} isNew={false} onSaved={close} onCancel={close} onDeleted={close} />
      ) : routine.data === null ? (
        <EmptyState icon="alert-circle-outline" title="Rotina não encontrada" message="Ela pode ter sido excluída." actionLabel="Voltar" onAction={close} />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
    </SafeAreaView>
  );
}
```

Run: `npx jest src/features && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, `tsc` limpo

- [ ] **Step 5: Commit**

```bash
git add src/features/workout/components/FieldCell.tsx src/features/workout/components/SetBadge.tsx src/features/workout/components/__tests__/FieldCell.test.tsx src/features/routines/RoutineExerciseCard.tsx src/features/routines/RoutineEditor.tsx src/features/routines/__tests__/RoutineEditor.test.tsx "app/(app)/routine"
git commit -m "feat(rotinas): editor de rotina com superséries, alvos, descanso e exclusão

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 8: Lógica pura do Treino Ativo

**Goal:** Um módulo puro com tudo que a tela Treino Ativo decide: snapshot dos alvos da rotina, view model por exercício (colunas, "Anterior", placeholders, selos), o fluxo do ✓ (resolver → validar → patch), edição de campo, estatísticas do cabeçalho, decisão de finalizar e as mudanças de posição/supersérie ao mover, agrupar e remover exercícios.

**Files:**
- Create: `src/features/workout/active-logic.ts`
- Test: `src/features/workout/__tests__/active-logic.test.ts`

**Acceptance Criteria:**
- [ ] `snapshotTargets` casa a k-ésima ocorrência de um exercício no treino com a k-ésima na rotina (por position); sem rotina, `{}`.
- [ ] `buildExerciseVMs` ordena por position, usa `visibleFields` como colunas, placeholder = "Anterior" da mesma posição senão o alvo congelado, e marca `linkedWithNext`/`isFirst`/`isLast`. Exercício que não existe mais vira "Exercício indisponível".
- [ ] `completeSetPatch` aceita o placeholder em campos vazios, aplica o que foi digitado (`overrides`) e devolve os erros de `validateSet` quando não há valor; `uncompleteSetPatch` limpa `completedAt`.
- [ ] `fieldUpdatePatch` aceita vazio em série não concluída, mas mantém válida uma série concluída.
- [ ] `headerStats` (duração, volume sem aquecimento, séries concluídas) e `finishDecision` (`confirm-discard` sem série concluída).
- [ ] `moveExerciseChanges`, `supersetChanges` e `removeExerciseChanges` devolvem só os patches necessários (`position`/`supersetGroup`).

**Verify:** `npx jest src/features/workout/__tests__/active-logic.test.ts && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/workout/__tests__/active-logic.test.ts`:

```ts
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import type { Exercise, RoutineDetail, RoutineSet, WorkoutDetail, WorkoutExercise, WorkoutSet } from '@/domain/types';
import {
  buildExerciseVMs, completeSetPatch, elapsedSeconds, fieldUpdatePatch, finishDecision, headerStats,
  moveExerciseChanges, removeExerciseChanges, snapshotTargets, supersetChanges, uncompleteSetPatch,
} from '@/features/workout/active-logic';

const PLANK_ID = GLOBAL_EXERCISES[2].id;
const NOW = new Date('2026-11-28T10:02:05.000Z');
const byId = new Map<string, Exercise>(GLOBAL_EXERCISES.map((e) => [e.id, e]));

const set = (id: string, position: number, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id, workoutExerciseId: 'we', position, setType: 'normal', weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: null, ...extra,
});
const wex = (id: string, exerciseId: string, position: number, sets: WorkoutSet[], supersetGroup: number | null = null): WorkoutExercise => ({
  id, workoutId: 'w', exerciseId, position, supersetGroup, restSeconds: null, notes: '', sets,
});
const workout = (exercises: WorkoutExercise[]): WorkoutDetail => ({
  id: 'w', routineId: 'r', name: 'Push', notes: '', startedAt: '2026-11-28T10:00:00.000Z', finishedAt: null, exercises,
});
const target = (id: string, position: number, weight: number | null, reps: number | null): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: weight, targetReps: reps, targetDurationS: null, targetDistanceM: null,
});
const done = '2026-11-28T10:01:00.000Z';

describe('snapshotTargets', () => {
  const routine: RoutineDetail = {
    id: 'r', name: 'Push', notes: '', position: 0,
    exercises: [
      { id: 're3', exerciseId: BENCH_ID, position: 2, supersetGroup: null, restSeconds: null, notes: '', sets: [target('t5', 0, 40, 15)] },
      { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [target('t2', 1, 60, 8), target('t1', 0, 60, 10)] },
      { id: 're2', exerciseId: PULLUP_ID, position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [target('t3', 0, null, 12)] },
    ],
  };

  it('casa a k-ésima ocorrência de cada exercício', () => {
    const w = workout([wex('we1', BENCH_ID, 0, []), wex('we2', PULLUP_ID, 1, []), wex('we3', BENCH_ID, 2, [])]);
    const snap = snapshotTargets(routine, w);
    expect(snap.we1).toEqual([
      { weightKg: 60, reps: 10, durationS: null, distanceM: null },
      { weightKg: 60, reps: 8, durationS: null, distanceM: null },
    ]);
    expect(snap.we2).toEqual([{ weightKg: null, reps: 12, durationS: null, distanceM: null }]);
    expect(snap.we3).toEqual([{ weightKg: 40, reps: 15, durationS: null, distanceM: null }]);
  });

  it('sem rotina não há alvos', () => {
    expect(snapshotTargets(null, workout([wex('we1', BENCH_ID, 0, [])]))).toEqual({});
  });
});

describe('buildExerciseVMs', () => {
  const previousSets = {
    [BENCH_ID]: [
      set('p0', 0, { weightKg: 80, reps: 8, completedAt: done }),
      set('p1', 1, { weightKg: 85, reps: 6 }),
      set('p2', 2, { weightKg: 85, reps: 6, completedAt: done }),
    ],
  };
  const targets = { we1: [null, { weightKg: 60, reps: 10, durationS: null, distanceM: null }, null] };

  it('placeholder = anterior da mesma posição, senão o alvo', () => {
    const w = workout([wex('we1', BENCH_ID, 0, [set('s2', 2), set('s0', 0, { setType: 'warmup' }), set('s1', 1)])]);
    const [vm] = buildExerciseVMs({ workout: w, exercisesById: byId, previousSets, targets });
    expect(vm.name).toBe('Supino reto (barra)');
    expect(vm.fields).toEqual(['weightKg', 'reps']);
    expect(vm.rows.map((r) => r.set.id)).toEqual(['s0', 's1', 's2']);
    expect(vm.rows.map((r) => r.badge)).toEqual(['A', '1', '2']);
    expect(vm.rows[0].placeholder).toEqual({ weightKg: 80, reps: 8, durationS: null, distanceM: null });
    expect(vm.rows[1].previous).toBeNull();
    expect(vm.rows[1].placeholder).toEqual({ weightKg: 60, reps: 10, durationS: null, distanceM: null });
    expect(vm.rows[2].placeholder).toEqual({ weightKg: 85, reps: 6, durationS: null, distanceM: null });
  });

  it('ordem, supersérie e exercício indisponível', () => {
    const w = workout([
      wex('we2', PULLUP_ID, 1, [], 1),
      wex('we1', BENCH_ID, 0, [], 1),
      wex('we3', 'sumiu', 2, []),
    ]);
    const vms = buildExerciseVMs({ workout: w, exercisesById: byId, previousSets: {}, targets: {} });
    expect(vms.map((v) => [v.workoutExercise.id, v.linkedWithNext, v.isFirst, v.isLast])).toEqual([
      ['we1', true, true, false], ['we2', false, false, false], ['we3', false, false, true],
    ]);
    expect(vms[1].fields).toEqual(['weightKg', 'reps']);
    expect(vms[2].name).toBe('Exercício indisponível');
    expect(vms[2].trackingType).toBe('weight_reps');
  });
});

describe('✓ e edição', () => {
  const placeholder = { weightKg: 80, reps: 8, durationS: null, distanceM: null };

  it('campos vazios aceitam o placeholder', () => {
    expect(completeSetPatch('weight_reps', { set: set('s', 0), placeholder }, {}, NOW)).toEqual({
      ok: true,
      patch: { weightKg: 80, reps: 8, durationS: null, distanceM: null, rpe: null, completedAt: NOW.toISOString() },
    });
  });

  it('o digitado vence o placeholder', () => {
    const result = completeSetPatch('weight_reps', { set: set('s', 0, { reps: 10 }), placeholder }, { weightKg: 82.5 }, NOW);
    expect(result).toMatchObject({ ok: true, patch: { weightKg: 82.5, reps: 10 } });
  });

  it('sem valor algum devolve os campos obrigatórios', () => {
    expect(completeSetPatch('weight_reps', { set: set('s', 0), placeholder: null }, {}, NOW)).toEqual({
      ok: false, errors: { weightKg: 'Obrigatório', reps: 'Obrigatório' },
    });
    expect(completeSetPatch('duration', { set: set('s', 0), placeholder: null }, {}, NOW)).toEqual({
      ok: false, errors: { durationS: 'Obrigatório' },
    });
  });

  it('valor inválido não conclui', () => {
    const result = completeSetPatch('weight_reps', { set: set('s', 0), placeholder }, { reps: 8.5 }, NOW);
    expect(result).toEqual({ ok: false, errors: { reps: 'Use um número inteiro ≥ 0' } });
  });

  it('desmarcar limpa completedAt', () => {
    expect(uncompleteSetPatch()).toEqual({ completedAt: null });
  });

  it('edição de campo', () => {
    expect(fieldUpdatePatch('weight_reps', set('s', 0, { weightKg: 80 }), 'weightKg', null)).toEqual({ ok: true, patch: { weightKg: null } });
    expect(fieldUpdatePatch('weight_reps', set('s', 0, { weightKg: 80, reps: 8, completedAt: done }), 'reps', null)).toEqual({ ok: false, error: 'Obrigatório' });
    expect(fieldUpdatePatch('weight_reps', set('s', 0), 'weightKg', -5)).toEqual({ ok: false, error: 'Não pode ser negativo' });
    expect(fieldUpdatePatch('bodyweight_reps', set('s', 0), 'weightKg', -20)).toEqual({ ok: true, patch: { weightKg: -20 } });
    expect(fieldUpdatePatch('weight_reps', set('s', 0), 'rpe', 8.5)).toEqual({ ok: true, patch: { rpe: 8.5 } });
  });
});

describe('cabeçalho e finalizar', () => {
  const w = workout([
    wex('we1', BENCH_ID, 0, [
      set('a', 0, { setType: 'warmup', weightKg: 40, reps: 10, completedAt: done }),
      set('b', 1, { weightKg: 80, reps: 8, completedAt: done }),
      set('c', 2, { weightKg: 80, reps: 8 }),
    ]),
    wex('we2', PLANK_ID, 1, [set('d', 0, { durationS: 60, completedAt: done })]),
  ]);

  it('duração, volume sem aquecimento e séries concluídas', () => {
    expect(elapsedSeconds(w.startedAt, NOW)).toBe(125);
    expect(headerStats(w, (id) => byId.get(id)?.trackingType, NOW)).toEqual({ durationS: 125, volumeKg: 640, completedSets: 3 });
  });

  it('sem série concluída pede para descartar', () => {
    expect(finishDecision(w)).toBe('finish');
    expect(finishDecision(workout([wex('we1', BENCH_ID, 0, [set('x', 0)])]))).toBe('confirm-discard');
  });
});

describe('mudanças de estrutura', () => {
  const w = () => workout([wex('a', BENCH_ID, 0, [], 1), wex('b', PULLUP_ID, 1, [], 1), wex('c', PLANK_ID, 2, [])]);

  it('mover para fora do grupo desfaz o grupo e renumera', () => {
    expect(moveExerciseChanges(w(), 'c', -1)).toEqual([
      { id: 'a', patch: { supersetGroup: null } },
      { id: 'c', patch: { position: 1 } },
      { id: 'b', patch: { position: 2, supersetGroup: null } },
    ]);
    expect(moveExerciseChanges(w(), 'a', -1)).toEqual([]);
  });

  it('ligar e separar supersérie', () => {
    expect(supersetChanges(w(), 'b')).toEqual([{ id: 'c', patch: { supersetGroup: 1 } }]);
    expect(supersetChanges(w(), 'a')).toEqual([
      { id: 'a', patch: { supersetGroup: null } },
      { id: 'b', patch: { supersetGroup: null } },
    ]);
  });

  it('remover desfaz o grupo que sobra com 1', () => {
    expect(removeExerciseChanges(w(), 'b')).toEqual([{ id: 'a', patch: { supersetGroup: null } }]);
  });
});
```

Run: `npx jest src/features/workout/__tests__/active-logic.test.ts` → Expected: FAIL (módulo não existe)

- [ ] **Step 2: Implementar**

`src/features/workout/active-logic.ts`:

```ts
import type { WorkoutExercisePatch, WorkoutSetPatch } from '@/data/repositories/types';
import { countCompletedSets, isCompleted, workoutVolume } from '@/domain/metrics';
import { placeholderFor, previousValues, resolveForCompletion, targetValues } from '@/domain/prefill';
import {
  byPosition,
  type Exercise, type RoutineDetail, type RoutineExercise, type SetValues, type TrackingType,
  type WorkoutDetail, type WorkoutExercise, type WorkoutSet,
} from '@/domain/types';
import { isValid, validateSet, visibleFields, type SetErrors, type SetField, type SetInput } from '@/domain/validation';
import { moveItem, normalizeSupersets, toggleSupersetWithNext } from '@/features/supersets';
import { setBadges } from './set-fields';

/** Alvos da rotina congelados no início: id do exercício do treino → alvo por índice de série. */
export type TargetsSnapshot = Record<string, (SetValues | null)[]>;

/** Valores digitados que ainda não chegaram ao repositório (o ✓ os usa). */
export type SetOverrides = Partial<Record<SetField, number | null>>;

const orderedExercises = (w: WorkoutDetail) => [...w.exercises].sort(byPosition);

/** Casa a k-ésima ocorrência de um exercício no treino com a k-ésima na rotina (ambas por position). */
export function snapshotTargets(routine: RoutineDetail | null, workout: WorkoutDetail): TargetsSnapshot {
  if (!routine) return {};
  const pools = new Map<string, RoutineExercise[]>();
  for (const re of [...routine.exercises].sort(byPosition)) pools.set(re.exerciseId, [...(pools.get(re.exerciseId) ?? []), re]);
  const used = new Map<string, number>();
  const snapshot: TargetsSnapshot = {};
  for (const we of orderedExercises(workout)) {
    const k = used.get(we.exerciseId) ?? 0;
    used.set(we.exerciseId, k + 1);
    const re = pools.get(we.exerciseId)?.[k];
    if (re) snapshot[we.id] = [...re.sets].sort(byPosition).map(targetValues);
  }
  return snapshot;
}

export interface SetRowVM {
  set: WorkoutSet;
  /** Índice 0-based na ordem de position (é o que casa com "Anterior" e com o alvo). */
  index: number;
  badge: string;
  previous: SetValues | null;
  placeholder: SetValues | null;
  completed: boolean;
}

export interface ExerciseVM {
  workoutExercise: WorkoutExercise;
  name: string;
  trackingType: TrackingType;
  /** Colunas de valores (sem RPE, que é sempre a penúltima coluna). */
  fields: SetField[];
  rows: SetRowVM[];
  supersetGroup: number | null;
  linkedWithNext: boolean;
  isFirst: boolean;
  isLast: boolean;
}

export interface BuildInput {
  workout: WorkoutDetail;
  exercisesById: ReadonlyMap<string, Exercise>;
  /** `stats.lastWorkoutSets(exerciseId, { excludeWorkoutId })` por exerciseId: todas as séries, concluídas ou não. */
  previousSets: Readonly<Record<string, WorkoutSet[]>>;
  targets: TargetsSnapshot;
}

export function buildExerciseVMs({ workout, exercisesById, previousSets, targets }: BuildInput): ExerciseVM[] {
  const ordered = orderedExercises(workout);
  return ordered.map((we, i) => {
    const exercise = exercisesById.get(we.exerciseId);
    const trackingType = exercise?.trackingType ?? 'weight_reps';
    const previous = previousValues(previousSets[we.exerciseId] ?? []);
    const sets = [...we.sets].sort(byPosition);
    const badges = setBadges(sets.map((s) => s.setType));
    const next = ordered[i + 1];
    return {
      workoutExercise: we,
      name: exercise?.name ?? 'Exercício indisponível',
      trackingType,
      fields: visibleFields(trackingType),
      rows: sets.map((set, index) => ({
        set,
        index,
        badge: badges[index],
        previous: previous[index] ?? null,
        placeholder: placeholderFor(index, previous, targets[we.id]?.[index] ?? null),
        completed: isCompleted(set),
      })),
      supersetGroup: we.supersetGroup,
      linkedWithNext: we.supersetGroup !== null && next !== undefined && next.supersetGroup === we.supersetGroup,
      isFirst: i === 0,
      isLast: i === ordered.length - 1,
    };
  });
}

const valuesOf = (s: WorkoutSet): SetInput => ({ weightKg: s.weightKg, reps: s.reps, durationS: s.durationS, distanceM: s.distanceM, rpe: s.rpe });

export type CompletionResult = { ok: true; patch: WorkoutSetPatch } | { ok: false; errors: SetErrors };

/**
 * ✓ numa série: o que foi digitado (`overrides`) vence o que está gravado; campos ainda vazios
 * aceitam o placeholder. Sem valor válido, devolve os erros (o campo é destacado) e não conclui.
 */
export function completeSetPatch(
  trackingType: TrackingType,
  row: Pick<SetRowVM, 'set' | 'placeholder'>,
  overrides: SetOverrides,
  now: Date,
): CompletionResult {
  const input: SetInput = { ...valuesOf(row.set), ...overrides };
  const resolved = resolveForCompletion(input, row.placeholder);
  const errors = validateSet(trackingType, { ...resolved, rpe: input.rpe });
  if (!isValid(errors)) return { ok: false, errors };
  return { ok: true, patch: { ...resolved, rpe: input.rpe, completedAt: now.toISOString() } };
}

export function uncompleteSetPatch(): WorkoutSetPatch {
  return { completedAt: null };
}

export type FieldUpdateResult = { ok: true; patch: WorkoutSetPatch } | { ok: false; error: string };

/** Edição de um campo. Série não concluída aceita vazio; concluída precisa continuar válida. */
export function fieldUpdatePatch(trackingType: TrackingType, set: WorkoutSet, field: SetField, value: number | null): FieldUpdateResult {
  const input = valuesOf(set);
  input[field] = value;
  const error = validateSet(trackingType, input)[field];
  if (error && !(value === null && !isCompleted(set))) return { ok: false, error };
  const patch: WorkoutSetPatch = {};
  patch[field] = value;
  return { ok: true, patch };
}

export function elapsedSeconds(startedAt: string, now: Date): number {
  const ms = now.getTime() - new Date(startedAt).getTime();
  return Number.isNaN(ms) ? 0 : Math.max(0, Math.floor(ms / 1000));
}

export interface HeaderStats {
  durationS: number;
  volumeKg: number;
  completedSets: number;
}

export function headerStats(workout: WorkoutDetail, trackingTypeOf: (exerciseId: string) => TrackingType | undefined, now: Date): HeaderStats {
  return {
    durationS: elapsedSeconds(workout.startedAt, now),
    volumeKg: workoutVolume(workout, trackingTypeOf),
    completedSets: countCompletedSets(workout),
  };
}

export type FinishDecision = 'finish' | 'confirm-discard';

/** Spec §6.3: sem nenhuma série concluída, pergunta se quer descartar. */
export function finishDecision(workout: WorkoutDetail): FinishDecision {
  return countCompletedSets(workout) === 0 ? 'confirm-discard' : 'finish';
}

export interface ExerciseChange {
  id: string;
  patch: WorkoutExercisePatch;
}

/** Patches que levam `before` a `after` (só `position` e `supersetGroup`, só o que mudou). */
function diffExercises(before: WorkoutExercise[], after: { id: string; position: number; supersetGroup: number | null }[]): ExerciseChange[] {
  const byId = new Map(before.map((e) => [e.id, e]));
  const changes: ExerciseChange[] = [];
  for (const a of after) {
    const b = byId.get(a.id);
    if (!b) continue;
    const patch: WorkoutExercisePatch = {};
    if (b.supersetGroup !== a.supersetGroup) patch.supersetGroup = a.supersetGroup;
    if (b.position !== a.position) patch.position = a.position;
    if (Object.keys(patch).length > 0) changes.push({ id: a.id, patch });
  }
  return changes;
}

export function moveExerciseChanges(workout: WorkoutDetail, workoutExerciseId: string, direction: -1 | 1): ExerciseChange[] {
  const list = orderedExercises(workout);
  const index = list.findIndex((e) => e.id === workoutExerciseId);
  if (index < 0) return [];
  const moved = normalizeSupersets(moveItem(list, index, direction)).map((e, i) => ({ ...e, position: i }));
  return diffExercises(list, moved);
}

export function supersetChanges(workout: WorkoutDetail, workoutExerciseId: string): ExerciseChange[] {
  const list = orderedExercises(workout);
  return diffExercises(list, toggleSupersetWithNext(list, workoutExerciseId));
}

/** Depois de remover `workoutExerciseId`, os grupos que sobrarem com um membro são desfeitos. */
export function removeExerciseChanges(workout: WorkoutDetail, workoutExerciseId: string): ExerciseChange[] {
  const list = orderedExercises(workout);
  return diffExercises(list, normalizeSupersets(list.filter((e) => e.id !== workoutExerciseId)));
}
```

Nota sobre a ordem dos campos no patch: `diffExercises` cria `supersetGroup` antes de `position`, mas `toEqual` não depende da ordem das chaves. A ordem dos itens segue a nova ordem da lista.

Run: `npx jest src/features/workout/__tests__/active-logic.test.ts && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/features/workout/active-logic.ts src/features/workout/__tests__/active-logic.test.ts
git commit -m "feat(treino): lógica pura do treino ativo (placeholders, ✓, superséries, estatísticas)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 9: Notificador do descanso (nativo, web e fake)

**Goal:** Esconder as notificações atrás de `RestNotifier { schedule(endsAt); cancel() }`: notificação local com som e vibração no mobile (`expo-notifications`, canal Android, permissão no primeiro uso), aviso sonoro + Notification API na web, e um fake para os testes. O notificador chega às telas por contexto.

**Files:**
- Create: `src/services/rest-notifier/types.ts`, `src/services/rest-notifier/native-notifier.ts`, `src/services/rest-notifier/web-notifier.ts`, `src/services/rest-notifier/index.ts`, `src/services/rest-notifier/index.native.ts`, `src/services/rest-notifier/index.web.ts`, `src/services/rest-notifier/RestNotifierContext.ts`, `src/services/rest-notifier/RestNotifierProvider.tsx`, `src/testing/fake-rest-notifier.ts`
- Modify: `src/testing/render.tsx`, `app/(app)/_layout.tsx`
- Test: `src/services/rest-notifier/__tests__/native-notifier.test.ts`, `src/services/rest-notifier/__tests__/web-notifier.test.ts`

**Acceptance Criteria:**
- [ ] Nativo: no primeiro `schedule`, cria o canal no Android (não no iOS) e pede permissão só se ainda não concedida e se pode perguntar; agenda uma notificação com id fixo para `endsAt`; cada `schedule` cancela a anterior; `endsAt` no passado não agenda; sem permissão não agenda; erros da API são registrados e não propagam.
- [ ] Web: `schedule` substitui o timer anterior, toca o aviso no fim e mostra a notificação se houver permissão; pede permissão uma vez (se `default`); `cancel` desarma.
- [ ] `RestNotifierContext` tem um padrão que não faz nada; `RestNotifierProvider` (em `app/(app)/_layout.tsx`) fornece o notificador da plataforma; `TestProviders`/`renderWithData` aceitam um `notifier`.
- [ ] `app.json` registra o plugin `expo-notifications` (acrescentado na Task 0; esta task só confere).

**Verify:** `npx jest src/services && npx tsc --noEmit && npx expo export --platform web` → todos passam, export concluído

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/services/rest-notifier/__tests__/native-notifier.test.ts`:

```ts
import { createNativeRestNotifier, REST_CHANNEL_ID, REST_NOTIFICATION_ID, type NativeNotificationsApi } from '@/services/rest-notifier/native-notifier';

const NOW = new Date('2026-11-28T10:00:00.000Z');

function fakeApi(permission: { granted: boolean; canAskAgain: boolean }, grantOnRequest = true) {
  const calls: string[] = [];
  const api: NativeNotificationsApi = {
    getPermissions: async () => {
      calls.push('getPermissions');
      return permission;
    },
    requestPermissions: async () => {
      calls.push('requestPermissions');
      return { granted: grantOnRequest };
    },
    ensureChannel: async (id) => void calls.push(`channel ${id}`),
    scheduleAt: async (id, date) => void calls.push(`schedule ${id} ${date.toISOString()}`),
    cancel: async (id) => void calls.push(`cancel ${id}`),
  };
  return { api, calls };
}

const opts = (isAndroid: boolean) => ({ isAndroid, now: () => NOW, log: () => undefined });

describe('createNativeRestNotifier', () => {
  it('Android: cria o canal, usa a permissão concedida e agenda com id fixo', async () => {
    const { api, calls } = fakeApi({ granted: true, canAskAgain: true });
    const notifier = createNativeRestNotifier(api, opts(true));
    await notifier.schedule('2026-11-28T10:01:30.000Z');
    await notifier.schedule('2026-11-28T10:02:00.000Z');
    expect(calls).toEqual([
      `cancel ${REST_NOTIFICATION_ID}`,
      `channel ${REST_CHANNEL_ID}`,
      'getPermissions',
      `schedule ${REST_NOTIFICATION_ID} 2026-11-28T10:01:30.000Z`,
      `cancel ${REST_NOTIFICATION_ID}`,
      `schedule ${REST_NOTIFICATION_ID} 2026-11-28T10:02:00.000Z`,
    ]);
  });

  it('iOS: sem canal; pede permissão quando pode', async () => {
    const { api, calls } = fakeApi({ granted: false, canAskAgain: true });
    await createNativeRestNotifier(api, opts(false)).schedule('2026-11-28T10:01:30.000Z');
    expect(calls).toEqual([
      `cancel ${REST_NOTIFICATION_ID}`,
      'getPermissions',
      'requestPermissions',
      `schedule ${REST_NOTIFICATION_ID} 2026-11-28T10:01:30.000Z`,
    ]);
  });

  it('sem permissão não agenda', async () => {
    const denied = fakeApi({ granted: false, canAskAgain: false });
    await createNativeRestNotifier(denied.api, opts(false)).schedule('2026-11-28T10:01:30.000Z');
    expect(denied.calls.some((c) => c.startsWith('schedule'))).toBe(false);
    expect(denied.calls).not.toContain('requestPermissions');

    const refused = fakeApi({ granted: false, canAskAgain: true }, false);
    await createNativeRestNotifier(refused.api, opts(false)).schedule('2026-11-28T10:01:30.000Z');
    expect(refused.calls.some((c) => c.startsWith('schedule'))).toBe(false);
  });

  it('fim no passado só cancela', async () => {
    const { api, calls } = fakeApi({ granted: true, canAskAgain: true });
    await createNativeRestNotifier(api, opts(false)).schedule('2026-11-28T09:59:59.000Z');
    expect(calls).toEqual([`cancel ${REST_NOTIFICATION_ID}`]);
  });

  it('cancel desarma e erros não propagam', async () => {
    const { api, calls } = fakeApi({ granted: true, canAskAgain: true });
    const notifier = createNativeRestNotifier({ ...api, scheduleAt: async () => { throw new Error('falhou'); } }, opts(false));
    await expect(notifier.schedule('2026-11-28T10:01:30.000Z')).resolves.toBeUndefined();
    await notifier.cancel();
    expect(calls[calls.length - 1]).toBe(`cancel ${REST_NOTIFICATION_ID}`);
  });
});
```

`src/services/rest-notifier/__tests__/web-notifier.test.ts`:

```ts
import { createWebRestNotifier, type WebNotifierEnv, type WebPermission } from '@/services/rest-notifier/web-notifier';

function fakeEnv(initial: WebPermission, afterRequest: WebPermission = 'granted') {
  let permission = initial;
  const timers = new Map<number, { fn: () => void; ms: number }>();
  let nextHandle = 1;
  const events: string[] = [];
  const env: WebNotifierEnv = {
    now: () => new Date('2026-11-28T10:00:00.000Z').getTime(),
    setTimer: (fn, ms) => {
      const handle = nextHandle++;
      timers.set(handle, { fn, ms });
      return handle;
    },
    clearTimer: (handle) => void timers.delete(handle as number),
    permission: () => permission,
    requestPermission: async () => {
      events.push('request');
      permission = afterRequest;
      return permission;
    },
    notify: (title) => void events.push(`notify ${title}`),
    unlockAudio: () => void events.push('unlock'),
    beep: () => void events.push('beep'),
  };
  const fire = () => {
    for (const [handle, t] of [...timers]) {
      timers.delete(handle);
      t.fn();
    }
  };
  return { env, timers, events, fire };
}

describe('createWebRestNotifier', () => {
  it('agenda no tempo certo, avisa com som e notificação e pede permissão uma vez', async () => {
    const { env, timers, events, fire } = fakeEnv('default');
    const notifier = createWebRestNotifier(env);
    await notifier.schedule('2026-11-28T10:01:30.000Z');
    expect([...timers.values()].map((t) => t.ms)).toEqual([90000]);
    expect(events).toEqual(['unlock', 'request']);
    fire();
    expect(events).toEqual(['unlock', 'request', 'beep', 'notify Descanso terminado']);
    await notifier.schedule('2026-11-28T10:02:00.000Z');
    expect(events.filter((e) => e === 'request')).toHaveLength(1);
  });

  it('substitui o timer anterior e cancel desarma', async () => {
    const { env, timers } = fakeEnv('granted');
    const notifier = createWebRestNotifier(env);
    await notifier.schedule('2026-11-28T10:01:30.000Z');
    await notifier.schedule('2026-11-28T10:01:45.000Z');
    expect([...timers.values()].map((t) => t.ms)).toEqual([105000]);
    await notifier.cancel();
    expect(timers.size).toBe(0);
  });

  it('sem permissão só toca o som; fim no passado não agenda', async () => {
    const { env, events, timers, fire } = fakeEnv('denied');
    const notifier = createWebRestNotifier(env);
    await notifier.schedule('2026-11-28T09:59:00.000Z');
    expect(timers.size).toBe(0);
    await notifier.schedule('2026-11-28T10:00:10.000Z');
    fire();
    expect(events).toEqual(['unlock', 'unlock', 'beep']);
  });
});
```

Run: `npx jest src/services` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Interface, núcleos e fake**

`src/services/rest-notifier/types.ts`:

```ts
/** Aviso de fim do descanso. `endsAt` é ISO canônico (o mesmo `rest_ends_at` da tabela local). */
export interface RestNotifier {
  /** Agenda o aviso para `endsAt`, substituindo qualquer aviso anterior. Nunca rejeita. */
  schedule(endsAt: string): Promise<void>;
  /** Cancela o aviso pendente. Nunca rejeita. */
  cancel(): Promise<void>;
}

export const noopRestNotifier: RestNotifier = {
  schedule: async () => undefined,
  cancel: async () => undefined,
};

export const REST_CONTENT = { title: 'Descanso terminado', body: 'Hora da próxima série.' } as const;
```

`src/services/rest-notifier/native-notifier.ts`:

```ts
import { REST_CONTENT, type RestNotifier } from './types';

export const REST_NOTIFICATION_ID = 'rest-timer';
export const REST_CHANNEL_ID = 'rest-timer';

/** O que o núcleo precisa do expo-notifications (injetado para ser testável). */
export interface NativeNotificationsApi {
  getPermissions(): Promise<{ granted: boolean; canAskAgain: boolean }>;
  requestPermissions(): Promise<{ granted: boolean }>;
  /** Só Android: cria/atualiza o canal (no Android 8+, som e vibração são do canal). */
  ensureChannel(id: string, name: string): Promise<void>;
  scheduleAt(identifier: string, date: Date, content: { title: string; body: string }): Promise<void>;
  cancel(identifier: string): Promise<void>;
}

export interface NativeNotifierOptions {
  isAndroid: boolean;
  now?: () => Date;
  log?: (message: string, error?: unknown) => void;
}

export function createNativeRestNotifier(api: NativeNotificationsApi, opts: NativeNotifierOptions): RestNotifier {
  const now = opts.now ?? (() => new Date());
  const log = opts.log ?? ((message, error) => console.warn(message, error));
  let permission: Promise<boolean> | null = null;

  /** Canal e permissão, uma vez por sessão do app (pede no primeiro descanso, não na abertura). */
  const ensurePermission = (): Promise<boolean> => {
    permission ??= (async () => {
      if (opts.isAndroid) await api.ensureChannel(REST_CHANNEL_ID, 'Descanso');
      const current = await api.getPermissions();
      if (current.granted) return true;
      if (!current.canAskAgain) return false;
      return (await api.requestPermissions()).granted;
    })().catch((e: unknown) => {
      log('[rest] falha ao preparar notificações', e);
      permission = null;
      return false;
    });
    return permission;
  };

  const cancel = async () => {
    try {
      await api.cancel(REST_NOTIFICATION_ID);
    } catch (e) {
      log('[rest] falha ao cancelar a notificação', e);
    }
  };

  return {
    async schedule(endsAt) {
      await cancel();
      const date = new Date(endsAt);
      if (!(date.getTime() > now().getTime())) return;
      if (!(await ensurePermission())) return;
      try {
        await api.scheduleAt(REST_NOTIFICATION_ID, date, REST_CONTENT);
      } catch (e) {
        log('[rest] falha ao agendar a notificação', e);
      }
    },
    cancel,
  };
}
```

`src/services/rest-notifier/web-notifier.ts`:

```ts
import { REST_CONTENT, type RestNotifier } from './types';

export type WebPermission = 'granted' | 'denied' | 'default' | 'unsupported';

/** O que o núcleo precisa do navegador (injetado para ser testável). */
export interface WebNotifierEnv {
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  permission(): WebPermission;
  requestPermission(): Promise<WebPermission>;
  notify(title: string, body: string): void;
  /** Cria/retoma o AudioContext durante o toque do usuário (política de autoplay). */
  unlockAudio(): void;
  beep(): void;
}

/**
 * Web: timer em memória + som + notificação do navegador (se permitida). Com a aba em segundo plano
 * o navegador pode atrasar o timer: limitação aceita (spec §8 e §12). O tempo na tela vem sempre de
 * `rest_ends_at`, então a contagem continua certa ao voltar para a aba ou recarregar.
 */
export function createWebRestNotifier(env: WebNotifierEnv): RestNotifier {
  let handle: unknown = null;
  let asked = false;

  const clear = () => {
    if (handle === null) return;
    env.clearTimer(handle);
    handle = null;
  };

  return {
    async schedule(endsAt) {
      clear();
      env.unlockAudio();
      const ms = new Date(endsAt).getTime() - env.now();
      if (!(ms > 0)) return;
      handle = env.setTimer(() => {
        handle = null;
        env.beep();
        if (env.permission() === 'granted') env.notify(REST_CONTENT.title, REST_CONTENT.body);
      }, ms);
      if (!asked && env.permission() === 'default') {
        asked = true;
        await env.requestPermission().catch(() => 'denied');
      }
    },
    async cancel() {
      clear();
    },
  };
}
```

`src/testing/fake-rest-notifier.ts`:

```ts
import type { RestNotifier } from '@/services/rest-notifier/types';

export interface FakeRestNotifier extends RestNotifier {
  /** `schedule <endsAt>` e `cancel`, em ordem. */
  calls: string[];
  /** Último `endsAt` agendado e ainda não cancelado. */
  scheduled: string | null;
}

export function createFakeRestNotifier(): FakeRestNotifier {
  const fake: FakeRestNotifier = {
    calls: [],
    scheduled: null,
    async schedule(endsAt) {
      fake.calls.push(`schedule ${endsAt}`);
      fake.scheduled = endsAt;
    },
    async cancel() {
      fake.calls.push('cancel');
      fake.scheduled = null;
    },
  };
  return fake;
}
```

Run: `npx jest src/services` → Expected: PASS

- [ ] **Step 3: Implementações por plataforma e contexto**

`src/services/rest-notifier/index.native.ts`:

```ts
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { createNativeRestNotifier, REST_CHANNEL_ID } from './native-notifier';
import type { RestNotifier } from './types';

// Com o app aberto, mostra a notificação e toca o som também (a contagem na tela já avisa,
// mas o celular costuma estar no bolso ou na mesa).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function createRestNotifier(): RestNotifier {
  return createNativeRestNotifier(
    {
      async getPermissions() {
        const p = await Notifications.getPermissionsAsync();
        return { granted: p.granted, canAskAgain: p.canAskAgain };
      },
      async requestPermissions() {
        return { granted: (await Notifications.requestPermissionsAsync()).granted };
      },
      async ensureChannel(id, name) {
        await Notifications.setNotificationChannelAsync(id, {
          name,
          importance: Notifications.AndroidImportance.MAX,
          sound: 'default',
          enableVibrate: true,
          vibrationPattern: [0, 400, 200, 400],
        });
      },
      async scheduleAt(identifier, date, content) {
        await Notifications.scheduleNotificationAsync({
          identifier,
          content: { title: content.title, body: content.body, sound: 'default' },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: REST_CHANNEL_ID },
        });
      },
      async cancel(identifier) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      },
    },
    { isAndroid: Platform.OS === 'android' },
  );
}
```

Confira no `.d.ts` do `expo-notifications` instalado (SDK 58): os campos de `NotificationBehavior` (`shouldShowBanner`/`shouldShowList` substituíram `shouldShowAlert` no SDK 53), `SchedulableTriggerInputTypes.DATE` e `channelId` no trigger, e `AndroidImportance.MAX`. Ajuste ao que estiver lá.

`src/services/rest-notifier/index.web.ts`:

```ts
import type { RestNotifier } from './types';
import { createWebRestNotifier, type WebPermission } from './web-notifier';

type AudioContextCtor = typeof AudioContext;

export function createRestNotifier(): RestNotifier {
  const hasNotification = typeof window !== 'undefined' && 'Notification' in window;
  let audio: AudioContext | null = null;

  return createWebRestNotifier({
    now: () => Date.now(),
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (handle) => window.clearTimeout(handle as number),
    permission: () => (hasNotification ? (Notification.permission as WebPermission) : 'unsupported'),
    requestPermission: async () => (hasNotification ? ((await Notification.requestPermission()) as WebPermission) : 'unsupported'),
    notify: (title, body) => {
      try {
        new Notification(title, { body, tag: 'rest-timer' });
      } catch {
        // Chrome no Android só aceita notificação via service worker: fica só o som.
      }
    },
    unlockAudio: () => {
      const Ctor: AudioContextCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
      if (!Ctor) return;
      audio ??= new Ctor();
      if (audio.state === 'suspended') void audio.resume();
    },
    beep: () => {
      if (!audio) return;
      const start = audio.currentTime;
      for (const offset of [0, 0.3]) {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, start + offset);
        gain.gain.exponentialRampToValueAtTime(0.4, start + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.25);
        osc.connect(gain).connect(audio.destination);
        osc.start(start + offset);
        osc.stop(start + offset + 0.26);
      }
    },
  });
}
```

`src/services/rest-notifier/index.ts` (resolução do TypeScript; o Metro escolhe `.native.ts`/`.web.ts`, mesmo padrão de `open-database.ts`):

```ts
export { createRestNotifier } from './index.native';
```

`src/services/rest-notifier/RestNotifierContext.ts`:

```ts
import { createContext, useContext } from 'react';
import { noopRestNotifier, type RestNotifier } from './types';

/** Sem provider (ex.: testes que não ligam para o aviso), o notificador não faz nada. */
export const RestNotifierContext = createContext<RestNotifier>(noopRestNotifier);

export const useRestNotifier = (): RestNotifier => useContext(RestNotifierContext);
```

`src/services/rest-notifier/RestNotifierProvider.tsx`:

```tsx
import { useState, type ReactNode } from 'react';
import { createRestNotifier } from './index';
import { RestNotifierContext } from './RestNotifierContext';

/** Um notificador por sessão de login (montado dentro do grupo `(app)`). */
export function RestNotifierProvider({ children }: { children: ReactNode }) {
  const [notifier] = useState(createRestNotifier);
  return <RestNotifierContext.Provider value={notifier}>{children}</RestNotifierContext.Provider>;
}
```

`import { createRestNotifier } from './index'` resolve para `index.native.ts`/`index.web.ts` no Metro. Se o Metro escolher `index.ts` na web (confira no navegador que o som toca), troque o import por `'.'`.

`app/(app)/_layout.tsx` (substitua inteiro; é o arquivo da Task 4 com o `RestNotifierProvider` em volta do `Stack`):

```tsx
import { Stack } from 'expo-router';
import { DataProvider } from '@/data/DataProvider';
import { useSession } from '@/services/SessionProvider';
import { RestNotifierProvider } from '@/services/rest-notifier/RestNotifierProvider';
import { colors } from '@/ui/theme';

/**
 * Tudo que precisa de dados mora aqui dentro: as abas e as telas cheias (treino, resumo, rotina).
 * Um único DataProvider por usuário; trocar de conta remonta (`key`) e abre outro arquivo.
 * O notificador do descanso fica dentro do DataProvider: trocar de conta também o recria.
 */
export default function AppLayout() {
  const { user } = useSession();
  // O guarda do layout raiz já garante sessão; isto só cobre o instante da troca de rota no logout.
  if (!user) return null;
  return (
    <DataProvider key={user.id} userId={user.id}>
      <RestNotifierProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
          <Stack.Screen name="(tabs)" />
        </Stack>
      </RestNotifierProvider>
    </DataProvider>
  );
}
```

`src/testing/render.tsx` (substitua inteiro):

```tsx
import { render } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';
import { DataContextProvider, type DataState } from '@/data/DataContext';
import { createMemoryRepos } from '@/data/memory';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import type { Repos } from '@/data/repositories/types';
import { RestNotifierContext } from '@/services/rest-notifier/RestNotifierContext';
import { noopRestNotifier, type RestNotifier } from '@/services/rest-notifier/types';

/** Repositórios em memória com o catálogo de teste (supino, barra fixa, prancha). */
export function testRepos(opts: { now?: () => Date } = {}): Repos {
  return createMemoryRepos({ userId: USER_ID, seedExercises: GLOBAL_EXERCISES, now: opts.now });
}

export function testDataState(repos: Repos): DataState {
  return { repos, syncLabel: 'sincronizado', syncError: null, signOutAndClear: async () => ({ status: 'done' }) };
}

export interface TestProvidersProps {
  repos: Repos;
  notifier?: RestNotifier;
  children: ReactNode;
}

export function TestProviders({ repos, notifier = noopRestNotifier, children }: TestProvidersProps) {
  return (
    <DataContextProvider value={testDataState(repos)}>
      <RestNotifierContext.Provider value={notifier}>{children}</RestNotifierContext.Provider>
    </DataContextProvider>
  );
}

/** Renderiza `ui` com os repositórios (em memória por padrão) no mesmo contexto que `useData()` lê. */
export async function renderWithData(ui: ReactElement, opts: { repos?: Repos; notifier?: RestNotifier } = {}) {
  const repos = opts.repos ?? testRepos();
  const view = await render(<TestProviders repos={repos} notifier={opts.notifier}>{ui}</TestProviders>);
  return { ...view, repos };
}
```

Confira que `app.json` tem `"expo-notifications"` na lista `plugins` (a Task 0 o acrescentou com `npx expo install`). Não mexa no `app.json` nesta task; se o plugin estiver faltando, a Task 0 ficou incompleta: acrescente-o depois de `"expo-router"` e inclua `app.json` no commit abaixo.

Run: `npx jest && npx tsc --noEmit && npx expo export --platform web` → Expected: PASS, export concluído

- [ ] **Step 4: Commit**

```bash
git add src/services/rest-notifier src/testing/fake-rest-notifier.ts src/testing/render.tsx "app/(app)/_layout.tsx"
git commit -m "feat(descanso): notificador do descanso (nativo, web e fake) por contexto

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 10: Iniciar treino, snapshot dos alvos e hook `useActiveWorkout`

**Goal:** Funções para iniciar (vazio ou por rotina), congelar os alvos da rotina em memória e descartar; e o hook `useActiveWorkout(workoutId)` que liga a lógica da Task 8 aos repositórios, ao timer de descanso (`repos.restTimer`) e ao `RestNotifier`, gravando cada alteração na hora.

**Files:**
- Create: `src/features/workout/start-workout.ts`, `src/features/workout/useActiveWorkout.ts`
- Test: `src/features/workout/__tests__/start-workout.test.ts`, `src/features/workout/__tests__/useActiveWorkout.test.tsx`

**Acceptance Criteria:**
- [ ] `startRoutineWorkout` copia a estrutura da rotina (`workoutExercisesFromRoutine`) e congela os alvos; editar a rotina depois não muda `loadTargets`. Sem snapshot em memória (app reiniciado), `loadTargets` relê a rotina uma vez e congela.
- [ ] `startEmptyWorkout` nomeia por período do dia ("Treino da manhã/tarde/noite").
- [ ] `discardWorkout` apaga o treino e, se o descanso pertence a ele, limpa `restTimer` e cancela o aviso.
- [ ] No hook: ✓ com campos vazios aceita o placeholder (anterior > alvo congelado); sem valor, guarda os erros por série e não conclui; o descanso começa pela regra de `restAfterCompletion` (supersérie só no fim da rodada, grupos irregulares), com `rest_seconds` do exercício ou o padrão do perfil, gravado em `restTimer` e agendado no notificador.
- [ ] −15s/+15s reagendam; Pular e o fim pelo −15s limpam e cancelam; `expireRest` só limpa se o fim ainda é o mesmo.
- [ ] `finish()` devolve `confirm-discard` sem série concluída; senão grava `finishedAt`, encerra o descanso e devolve `finish`. `discard()` apaga.

**Verify:** `npx jest src/features/workout && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/workout/__tests__/start-workout.test.ts`:

```ts
import { BENCH_ID, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import type { RoutineDetail } from '@/domain/types';
import {
  defaultWorkoutName, discardWorkout, forgetTargets, loadTargets, startEmptyWorkout, startRoutineWorkout,
} from '@/features/workout/start-workout';
import { createFakeRestNotifier } from '@/testing/fake-rest-notifier';
import { testRepos } from '@/testing/render';

const routine = (reps: number): RoutineDetail => ({
  id: 'r1', name: 'Push', notes: '', position: 0,
  exercises: [
    { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: 1, restSeconds: 120, notes: '', sets: [
      { id: 'rs1', position: 0, setType: 'warmup', targetWeightKg: 40, targetReps: reps, targetDurationS: null, targetDistanceM: null },
      { id: 'rs2', position: 1, setType: 'normal', targetWeightKg: 60, targetReps: reps, targetDurationS: null, targetDistanceM: null },
    ] },
    { id: 're2', exerciseId: PULLUP_ID, position: 1, supersetGroup: 1, restSeconds: null, notes: '', sets: [
      { id: 'rs3', position: 0, setType: 'normal', targetWeightKg: null, targetReps: reps, targetDurationS: null, targetDistanceM: null },
    ] },
  ],
});

describe('start-workout', () => {
  it('nome padrão pelo período do dia', () => {
    expect(defaultWorkoutName(new Date(2026, 10, 28, 9, 0))).toBe('Treino da manhã');
    expect(defaultWorkoutName(new Date(2026, 10, 28, 14, 0))).toBe('Treino da tarde');
    expect(defaultWorkoutName(new Date(2026, 10, 28, 20, 0))).toBe('Treino da noite');
  });

  it('treino vazio', async () => {
    const repos = testRepos();
    const w = await startEmptyWorkout(repos, new Date(2026, 10, 28, 20, 0));
    expect(w).toMatchObject({ name: 'Treino da noite', routineId: null, finishedAt: null, exercises: [] });
  });

  it('por rotina: copia a estrutura e congela os alvos', async () => {
    const repos = testRepos();
    await repos.routines.save(routine(10));
    const w = await startRoutineWorkout(repos, 'r1');
    expect(w.name).toBe('Push');
    expect(w.routineId).toBe('r1');
    expect(w.exercises.map((e) => [e.exerciseId, e.supersetGroup, e.restSeconds, e.sets.map((s) => s.setType)])).toEqual([
      [BENCH_ID, 1, 120, ['warmup', 'normal']],
      [PULLUP_ID, 1, null, ['normal']],
    ]);
    expect(w.exercises[0].sets[1].weightKg).toBeNull();

    await repos.routines.save(routine(5));
    const frozen = await loadTargets(repos, w);
    expect(frozen[w.exercises[0].id]?.[1]).toEqual({ weightKg: 60, reps: 10, durationS: null, distanceM: null });

    forgetTargets(w.id); // simula o app reiniciado
    const reread = await loadTargets(repos, w);
    expect(reread[w.exercises[1].id]?.[0]).toEqual({ weightKg: null, reps: 5, durationS: null, distanceM: null });
  });

  it('rotina inexistente rejeita', async () => {
    await expect(startRoutineWorkout(testRepos(), 'nada')).rejects.toThrow('Rotina não encontrada');
  });

  it('descartar apaga o treino e só encerra o descanso dele', async () => {
    const repos = testRepos();
    const notifier = createFakeRestNotifier();
    const a = await startEmptyWorkout(repos);
    const b = await startEmptyWorkout(repos);
    await repos.restTimer.set({ workoutId: b.id, restEndsAt: '2026-11-28T10:01:30.000Z' });

    await discardWorkout(repos, notifier, a.id);
    expect(await repos.workouts.get(a.id)).toBeNull();
    expect(await repos.restTimer.get()).not.toBeNull();
    expect(notifier.calls).toEqual([]);

    await discardWorkout(repos, notifier, b.id);
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.calls).toEqual(['cancel']);
  });
});
```

`src/features/workout/__tests__/useActiveWorkout.test.tsx`:

```tsx
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import type { Repos } from '@/data/repositories/types';
import type { RoutineSet } from '@/domain/types';
import { startEmptyWorkout, startRoutineWorkout } from '@/features/workout/start-workout';
import { useActiveWorkout } from '@/features/workout/useActiveWorkout';
import { createFakeRestNotifier, type FakeRestNotifier } from '@/testing/fake-rest-notifier';
import { TestProviders, testRepos } from '@/testing/render';

const NOW = new Date('2026-11-28T10:00:00.000Z');
const clock = () => NOW;
const PLANK = GLOBAL_EXERCISES[2];

const target = (id: string, position: number, weight: number | null, reps: number | null): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: weight, targetReps: reps, targetDurationS: null, targetDistanceM: null,
});

async function mount(repos: Repos, workoutId: string, notifier: FakeRestNotifier) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestProviders repos={repos} notifier={notifier}>{children}</TestProviders>
  );
  const hook = await renderHook(() => useActiveWorkout(workoutId, { now: clock }), { wrapper });
  await waitFor(() => expect(hook.result.current.workout).not.toBeNull());
  return hook;
}

/** Supino (2 séries, alvo 60×10, descanso 120) + barra fixa (1 série, alvo 12 reps, descanso 60) em supersérie. */
async function supersetSetup() {
  const repos = testRepos({ now: clock });
  await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
  await repos.routines.save({
    id: 'r1', name: 'Push', notes: '', position: 0,
    exercises: [
      { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: 1, restSeconds: 120, notes: '', sets: [target('a', 0, 60, 10), target('b', 1, 60, 10)] },
      { id: 're2', exerciseId: PULLUP_ID, position: 1, supersetGroup: 1, restSeconds: 60, notes: '', sets: [target('c', 0, null, 12)] },
    ],
  });
  const workout = await startRoutineWorkout(repos, 'r1');
  const notifier = createFakeRestNotifier();
  const hook = await mount(repos, workout.id, notifier);
  return { repos, workout, notifier, ...hook };
}

describe('useActiveWorkout', () => {
  it('placeholders: anterior primeiro, depois o alvo congelado no início', async () => {
    const { result, repos } = await supersetSetup();
    const [bench, pullup] = result.current.exercises;
    expect(bench.rows[0].placeholder).toMatchObject({ weightKg: 80, reps: 8 });
    expect(bench.rows[1].placeholder).toMatchObject({ weightKg: 60, reps: 10 });
    expect(pullup.rows[0].placeholder).toMatchObject({ reps: 12 });

    const routine = await repos.routines.get('r1');
    await act(async () => {
      await repos.routines.save({ ...routine!, exercises: routine!.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, targetReps: 5 })) })) });
    });
    await act(async () => {
      await result.current.actions.cycleSetType(bench.rows[0].set.id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].badge).toBe('A'));
    expect(result.current.exercises[1].rows[0].placeholder).toMatchObject({ reps: 12 });
  });

  it('✓ aceita o placeholder e o descanso respeita a supersérie', async () => {
    const { result, repos, workout, notifier } = await supersetSetup();
    const ids = () => ({
      bench0: result.current.exercises[0].rows[0].set.id,
      bench1: result.current.exercises[0].rows[1].set.id,
      pullup0: result.current.exercises[1].rows[0].set.id,
    });

    await act(async () => {
      await result.current.actions.toggleComplete(ids().bench0);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
    expect(result.current.exercises[0].rows[0].set).toMatchObject({ weightKg: 80, reps: 8, completedAt: NOW.toISOString() });
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.calls).toEqual([]);

    await act(async () => {
      await result.current.actions.toggleComplete(ids().pullup0);
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    expect(await repos.restTimer.get()).toEqual({ workoutId: workout.id, restEndsAt: '2026-11-28T10:01:00.000Z' });
    expect(notifier.scheduled).toBe('2026-11-28T10:01:00.000Z');

    // Grupo irregular: a 2ª série do supino encerra a rodada 2 (a barra fixa não tem 2ª série).
    await act(async () => {
      await result.current.actions.toggleComplete(ids().bench1);
    });
    await waitFor(() => expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:02:00.000Z'));
    expect(result.current.stats).toMatchObject({ completedSets: 3, volumeKg: 80 * 8 + 60 * 10 });
  });

  it('sem valor algum não conclui e guarda os erros da série', async () => {
    const repos = testRepos({ now: clock });
    const workout = await startEmptyWorkout(repos);
    const { result } = await mount(repos, workout.id, createFakeRestNotifier());
    await act(async () => {
      await result.current.actions.addExercises([PLANK]);
    });
    await waitFor(() => expect(result.current.exercises).toHaveLength(1));
    const setId = result.current.exercises[0].rows[0].set.id;
    await act(async () => {
      await result.current.actions.toggleComplete(setId);
    });
    expect(result.current.errors[setId]).toEqual({ durationS: 'Obrigatório' });
    expect(result.current.exercises[0].rows[0].completed).toBe(false);

    await act(async () => {
      await result.current.actions.toggleComplete(setId, { durationS: 45 });
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
    expect(result.current.errors[setId]).toBeUndefined();
    expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:01:30.000Z');
  });

  it('desmarcar não apaga os valores', async () => {
    const { result } = await supersetSetup();
    const id = result.current.exercises[0].rows[0].set.id;
    await act(async () => {
      await result.current.actions.toggleComplete(id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
    await act(async () => {
      await result.current.actions.toggleComplete(id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(false));
    expect(result.current.exercises[0].rows[0].set).toMatchObject({ weightKg: 80, reps: 8 });
  });

  it('−15s/+15s reagendam, Pular limpa e expirar só limpa o mesmo fim', async () => {
    const { result, repos, notifier } = await supersetSetup();
    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[1].rows[0].set.id);
    });
    await waitFor(() => expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:01:00.000Z'));

    await act(async () => {
      await result.current.actions.adjustRest(15);
    });
    await waitFor(() => expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:01:15.000Z'));
    expect(notifier.scheduled).toBe('2026-11-28T10:01:15.000Z');

    await act(async () => {
      await result.current.actions.expireRest('2026-11-28T10:01:00.000Z');
    });
    expect(await repos.restTimer.get()).not.toBeNull();

    await act(async () => {
      await result.current.actions.adjustRest(-90);
    });
    await waitFor(() => expect(result.current.rest).toBeNull());
    expect(notifier.calls[notifier.calls.length - 1]).toBe('cancel');

    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[0].rows[1].set.id);
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    await act(async () => {
      await result.current.actions.skipRest();
    });
    await waitFor(() => expect(result.current.rest).toBeNull());
    expect(notifier.scheduled).toBeNull();
  });

  it('finalizar: sem série concluída pede para descartar; com série, grava finishedAt', async () => {
    const { result, repos, workout, notifier } = await supersetSetup();
    let decision = '';
    await act(async () => {
      decision = await result.current.actions.finish();
    });
    expect(decision).toBe('confirm-discard');
    expect((await repos.workouts.get(workout.id))?.finishedAt).toBeNull();

    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[1].rows[0].set.id);
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    await act(async () => {
      decision = await result.current.actions.finish();
    });
    expect(decision).toBe('finish');
    expect((await repos.workouts.get(workout.id))?.finishedAt).toBe(NOW.toISOString());
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.scheduled).toBeNull();
  });

  it('estrutura: superséries, mover, remover e descartar', async () => {
    const { result, repos, workout } = await supersetSetup();
    const benchId = result.current.exercises[0].workoutExercise.id;
    await act(async () => {
      await result.current.actions.toggleSuperset(benchId);
    });
    await waitFor(() => expect(result.current.exercises.map((e) => e.supersetGroup)).toEqual([null, null]));
    await act(async () => {
      await result.current.actions.moveExercise(benchId, 1);
    });
    await waitFor(() => expect(result.current.exercises[1].workoutExercise.id).toBe(benchId));
    await act(async () => {
      await result.current.actions.removeExercise(benchId);
    });
    await waitFor(() => expect(result.current.exercises).toHaveLength(1));
    await act(async () => {
      await result.current.actions.addSet(result.current.exercises[0].workoutExercise.id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows).toHaveLength(2));
    await act(async () => {
      await result.current.actions.discard();
    });
    expect(await repos.workouts.get(workout.id)).toBeNull();
    await waitFor(() => expect(result.current.notFound).toBe(true));
  });
});
```

Run: `npx jest src/features/workout` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Iniciar, congelar alvos e descartar**

`src/features/workout/start-workout.ts`:

```ts
import type { Repos } from '@/data/repositories/types';
import { workoutExercisesFromRoutine } from '@/domain/routine-copy';
import type { WorkoutDetail } from '@/domain/types';
import type { RestNotifier } from '@/services/rest-notifier/types';
import { snapshotTargets, type TargetsSnapshot } from './active-logic';

/**
 * Alvos da rotina congelados no início do treino, em memória (notas do Plano 2): editar a rotina no
 * meio do treino não muda os placeholders. Se o app reiniciar, a memória se perde e `loadTargets`
 * relê a rotina uma vez (melhor esforço) e congela a partir daí.
 */
const targetsByWorkout = new Map<string, TargetsSnapshot>();

export function rememberTargets(workoutId: string, targets: TargetsSnapshot): void {
  targetsByWorkout.set(workoutId, targets);
}

export function forgetTargets(workoutId: string): void {
  targetsByWorkout.delete(workoutId);
}

export async function loadTargets(repos: Repos, workout: WorkoutDetail): Promise<TargetsSnapshot> {
  const cached = targetsByWorkout.get(workout.id);
  if (cached) return cached;
  const routine = workout.routineId ? await repos.routines.get(workout.routineId) : null;
  const targets = snapshotTargets(routine, workout);
  targetsByWorkout.set(workout.id, targets);
  return targets;
}

export function defaultWorkoutName(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Treino da manhã';
  if (hour < 18) return 'Treino da tarde';
  return 'Treino da noite';
}

export function startEmptyWorkout(repos: Repos, now: Date = new Date()): Promise<WorkoutDetail> {
  return repos.workouts.start({ name: defaultWorkoutName(now), routineId: null, exercises: [] });
}

/** Copia a estrutura da rotina (spec §5) e congela os alvos para os placeholders. */
export async function startRoutineWorkout(repos: Repos, routineId: string): Promise<WorkoutDetail> {
  const routine = await repos.routines.get(routineId);
  if (!routine) throw new Error('Rotina não encontrada');
  const workout = await repos.workouts.start({
    name: routine.name,
    routineId: routine.id,
    exercises: workoutExercisesFromRoutine(routine),
  });
  rememberTargets(workout.id, snapshotTargets(routine, workout));
  return workout;
}

/** Encerra o descanso deste aparelho se ele pertence a `workoutId`. */
export async function stopRestFor(repos: Repos, notifier: RestNotifier, workoutId: string): Promise<void> {
  const rest = await repos.restTimer.get();
  if (rest?.workoutId !== workoutId) return;
  await repos.restTimer.clear();
  await notifier.cancel();
}

export async function discardWorkout(repos: Repos, notifier: RestNotifier, workoutId: string): Promise<void> {
  await stopRestFor(repos, notifier, workoutId);
  await repos.workouts.delete(workoutId);
  forgetTargets(workoutId);
}
```

- [ ] **Step 3: Hook**

`src/features/workout/useActiveWorkout.ts`:

```ts
import { useMemo, useRef, useState } from 'react';
import { useData } from '@/data/DataContext';
import type { Profile, RestTimerState } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { adjustRestEnd, restAfterCompletion, restEndsAtFrom } from '@/domain/rest';
import type { Exercise, UnitSystem, WorkoutDetail, WorkoutSet } from '@/domain/types';
import type { SetErrors, SetField } from '@/domain/validation';
import { useRestNotifier } from '@/services/rest-notifier/RestNotifierContext';
import {
  buildExerciseVMs, completeSetPatch, fieldUpdatePatch, finishDecision, headerStats, moveExerciseChanges,
  removeExerciseChanges, supersetChanges, uncompleteSetPatch,
  type ExerciseChange, type ExerciseVM, type FinishDecision, type SetOverrides, type TargetsSnapshot,
} from './active-logic';
import { nextSetType } from './set-fields';
import { discardWorkout, forgetTargets, loadTargets, stopRestFor } from './start-workout';

interface ActiveData {
  workout: WorkoutDetail;
  profile: Profile;
  rest: RestTimerState | null;
  exercisesById: Map<string, Exercise>;
  previousSets: Record<string, WorkoutSet[]>;
  targets: TargetsSnapshot;
}

export interface ActiveWorkoutActions {
  /** ✓: conclui (aceitando placeholders e `overrides` digitados) ou desmarca. */
  toggleComplete(setId: string, overrides?: SetOverrides): Promise<void>;
  updateField(setId: string, field: SetField, value: number | null): Promise<void>;
  cycleSetType(setId: string): Promise<void>;
  addSet(workoutExerciseId: string): Promise<void>;
  removeSet(setId: string): Promise<void>;
  addExercises(exercises: Exercise[]): Promise<void>;
  removeExercise(workoutExerciseId: string): Promise<void>;
  moveExercise(workoutExerciseId: string, direction: -1 | 1): Promise<void>;
  toggleSuperset(workoutExerciseId: string): Promise<void>;
  adjustRest(deltaSeconds: number): Promise<void>;
  skipRest(): Promise<void>;
  /** A contagem chegou a zero na tela: limpa o descanso se o fim ainda é `restEndsAt`. */
  expireRest(restEndsAt: string): Promise<void>;
  finish(): Promise<FinishDecision>;
  discard(): Promise<void>;
}

export interface ActiveWorkoutState {
  /** true só até a primeira leitura. */
  loading: boolean;
  /** O treino não existe (descartado, apagado em outro aparelho, id inválido). */
  notFound: boolean;
  workout: WorkoutDetail | null;
  exercises: ExerciseVM[];
  stats: { volumeKg: number; completedSets: number };
  unit: UnitSystem;
  rest: RestTimerState | null;
  /** Erros de validação por id de série (campo destacado). */
  errors: Record<string, SetErrors>;
  actions: ActiveWorkoutActions;
}

/**
 * Liga a lógica pura do treino ativo aos repositórios. Toda ação grava na hora (spec §6.2: o estado é
 * salvo a cada alteração), então fechar o app no meio não perde nada. `now` é injetável nos testes.
 */
export function useActiveWorkout(workoutId: string, opts: { now?: () => Date } = {}): ActiveWorkoutState {
  const { repos } = useData();
  const notifier = useRestNotifier();
  const clock = opts.now ?? (() => new Date());
  const [errors, setErrors] = useState<Record<string, SetErrors>>({});
  // "Anterior" e exercícios só mudam quando OUTRO treino termina: cache por montagem da tela.
  const previousCache = useRef(new Map<string, WorkoutSet[]>());
  const exerciseCache = useRef(new Map<string, Exercise | null>());

  const query = useLiveQuery(async (r): Promise<ActiveData | null> => {
    const workout = await r.workouts.get(workoutId);
    if (!workout) return null;
    const [profile, rest, targets] = await Promise.all([r.profile.get(), r.restTimer.get(), loadTargets(r, workout)]);
    const ids = [...new Set(workout.exercises.map((e) => e.exerciseId))];
    for (const id of ids) {
      if (!exerciseCache.current.has(id)) exerciseCache.current.set(id, await r.exercises.get(id));
      if (!previousCache.current.has(id)) {
        previousCache.current.set(id, await r.stats.lastWorkoutSets(id, { excludeWorkoutId: workoutId }));
      }
    }
    const exercisesById = new Map<string, Exercise>();
    const previousSets: Record<string, WorkoutSet[]> = {};
    for (const id of ids) {
      const exercise = exerciseCache.current.get(id);
      if (exercise) exercisesById.set(id, exercise);
      previousSets[id] = previousCache.current.get(id) ?? [];
    }
    return { workout, profile, rest: rest?.workoutId === workoutId ? rest : null, exercisesById, previousSets, targets };
  }, [workoutId]);

  const data = query.data ?? null;
  const exercises = useMemo(() => (data ? buildExerciseVMs(data) : []), [data]);

  const findRow = (setId: string) => {
    for (const ex of exercises) {
      const row = ex.rows.find((r) => r.set.id === setId);
      if (row) return { ex, row };
    }
    return null;
  };

  const setSetErrors = (setId: string, value: SetErrors | null) =>
    setErrors((prev) => {
      const next = { ...prev };
      if (value && Object.keys(value).length > 0) next[setId] = value;
      else delete next[setId];
      return next;
    });

  const applyChanges = async (changes: ExerciseChange[]) => {
    for (const c of changes) await repos.workouts.updateExercise(c.id, c.patch);
  };

  const scheduleRest = async (restEndsAt: string) => {
    await repos.restTimer.set({ workoutId, restEndsAt });
    await notifier.schedule(restEndsAt);
  };

  const actions: ActiveWorkoutActions = {
    async toggleComplete(setId, overrides = {}) {
      const found = findRow(setId);
      if (!data || !found) return;
      if (found.row.completed) {
        await repos.workouts.updateSet(setId, uncompleteSetPatch());
        return;
      }
      const result = completeSetPatch(found.ex.trackingType, found.row, overrides, clock());
      if (!result.ok) {
        setSetErrors(setId, result.errors);
        return;
      }
      setSetErrors(setId, null);
      await repos.workouts.updateSet(setId, result.patch);
      const seconds = restAfterCompletion(data.workout, setId, data.profile.defaultRestSeconds);
      if (seconds !== null && seconds > 0) await scheduleRest(restEndsAtFrom(seconds, clock()));
    },

    async updateField(setId, field, value) {
      const found = findRow(setId);
      if (!found) return;
      const result = fieldUpdatePatch(found.ex.trackingType, found.row.set, field, value);
      const current: SetErrors = { ...(errors[setId] ?? {}) };
      if (!result.ok) {
        current[field] = result.error;
        setSetErrors(setId, current);
        return;
      }
      delete current[field];
      setSetErrors(setId, current);
      await repos.workouts.updateSet(setId, result.patch);
    },

    async cycleSetType(setId) {
      const found = findRow(setId);
      if (found) await repos.workouts.updateSet(setId, { setType: nextSetType(found.row.set.setType) });
    },

    async addSet(workoutExerciseId) {
      await repos.workouts.addSet(workoutExerciseId, { setType: 'normal' });
    },

    async removeSet(setId) {
      setSetErrors(setId, null);
      await repos.workouts.removeSet(setId);
    },

    async addExercises(picked) {
      for (const e of picked) await repos.workouts.addExercise(workoutId, { exerciseId: e.id, sets: [{ setType: 'normal' }] });
    },

    async removeExercise(workoutExerciseId) {
      if (!data) return;
      const changes = removeExerciseChanges(data.workout, workoutExerciseId);
      await repos.workouts.removeExercise(workoutExerciseId);
      await applyChanges(changes);
    },

    async moveExercise(workoutExerciseId, direction) {
      if (data) await applyChanges(moveExerciseChanges(data.workout, workoutExerciseId, direction));
    },

    async toggleSuperset(workoutExerciseId) {
      if (data) await applyChanges(supersetChanges(data.workout, workoutExerciseId));
    },

    async adjustRest(deltaSeconds) {
      const rest = data?.rest;
      if (!rest) return;
      const next = adjustRestEnd(rest.restEndsAt, deltaSeconds, clock());
      if (next === null) await stopRestFor(repos, notifier, workoutId);
      else await scheduleRest(next);
    },

    async skipRest() {
      await stopRestFor(repos, notifier, workoutId);
    },

    async expireRest(restEndsAt) {
      const current = await repos.restTimer.get();
      if (current?.workoutId === workoutId && current.restEndsAt === restEndsAt) await repos.restTimer.clear();
    },

    async finish() {
      if (!data) return 'confirm-discard';
      const decision = finishDecision(data.workout);
      if (decision === 'confirm-discard') return decision;
      await stopRestFor(repos, notifier, workoutId);
      await repos.workouts.update(workoutId, { finishedAt: clock().toISOString() });
      forgetTargets(workoutId);
      return 'finish';
    },

    async discard() {
      await discardWorkout(repos, notifier, workoutId);
    },
  };

  const stats = data
    ? headerStats(data.workout, (id) => data.exercisesById.get(id)?.trackingType, clock())
    : { durationS: 0, volumeKg: 0, completedSets: 0 };

  return {
    loading: query.data === undefined,
    notFound: query.data === null,
    workout: data?.workout ?? null,
    exercises,
    stats: { volumeKg: stats.volumeKg, completedSets: stats.completedSets },
    unit: data?.profile.unitSystem ?? 'metric',
    rest: data?.rest ?? null,
    errors,
    actions,
  };
}
```

`RestNotifier.schedule/cancel` nunca rejeitam (Task 9), então uma falha de notificação não impede gravar a série nem o descanso.

Run: `npx jest src/features/workout && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/features/workout/start-workout.ts src/features/workout/useActiveWorkout.ts src/features/workout/__tests__/start-workout.test.ts src/features/workout/__tests__/useActiveWorkout.test.tsx
git commit -m "feat(treino): iniciar por rotina com alvos congelados e hook useActiveWorkout com descanso

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 11: Resumo do treino com recordes

**Goal:** Calcular o resumo de um treino finalizado (duração, volume, séries concluídas e recordes batidos por exercício, com rótulos PT-BR) e mostrá-lo numa tela `summary/[id]`.

**Files:**
- Create: `src/features/workout/summary.ts`, `src/features/workout/components/WorkoutSummaryView.tsx`, `app/(app)/summary/[id].tsx`
- Test: `src/features/workout/__tests__/summary.test.ts`, `src/features/workout/components/__tests__/WorkoutSummaryView.test.tsx`

**Acceptance Criteria:**
- [ ] `computeSummary` devolve null para treino inexistente ou não finalizado.
- [ ] Recordes = `newRecords(trackingType, séries de stats.completedSets(exerciseId, { excludeWorkoutId }), séries do treino)`, juntando todas as ocorrências do exercício; aquecimento e séries não concluídas não contam; exercício sem histórico não gera recorde.
- [ ] Cada recorde tem rótulo PT-BR (`Maior carga`, `Maior carga extra` em peso corporal, `Maior 1RM estimado`, `Maior volume numa série`, `Mais repetições`, `Maior duração`, `Maior distância`, `Melhor ritmo`) e o valor formatado na unidade do perfil.
- [ ] A tela mostra "Treino concluído!", o nome, os três números e os recordes (ou "Nenhum recorde desta vez"), com o botão "Concluir".

**Verify:** `npx jest src/features/workout && npx expo customize tsconfig.json && npx tsc --noEmit` → todos passam, sem erro de tipo

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/workout/__tests__/summary.test.ts`:

```ts
import { BENCH_ID, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout, finishedWorkoutWith } from '@/data/repositories/contract/helpers';
import { computeSummary, formatRecordValue, recordLabel } from '@/features/workout/summary';
import { testRepos } from '@/testing/render';

describe('computeSummary', () => {
  it('números do treino e recordes batidos', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-27T11:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const id = await finishedWorkoutWith(repos, '2026-11-28T11:05:00.000Z', [
      {
        exerciseId: BENCH_ID,
        sets: [
          { weightKg: 100, reps: 1, done: true, setType: 'warmup' },
          { weightKg: 85, reps: 8, done: true },
          { weightKg: 90, reps: 3, done: false },
        ],
      },
      { exerciseId: PULLUP_ID, sets: [{ weightKg: 0, reps: 10, done: true }] },
    ]);
    await repos.workouts.update(id, { startedAt: '2026-11-28T10:00:00.000Z' });

    const s = await computeSummary(repos, id);
    expect(s).toMatchObject({ name: 'Treino', durationS: 3900, volumeKg: 680, completedSets: 3, recordCount: 3, unit: 'metric' });
    expect(s?.exercises.map((e) => [e.name, e.records.map((r) => r.kind)])).toEqual([
      ['Supino reto (barra)', ['max_weight', 'max_e1rm', 'max_set_volume']],
      ['Barra fixa', []],
    ]);
    expect(s?.exercises[0].records[0]).toEqual({ kind: 'max_weight', label: 'Maior carga', value: '85 kg' });
  });

  it('null para treino inexistente ou em andamento', async () => {
    const repos = testRepos();
    const w = await repos.workouts.start({ name: 'X', routineId: null, exercises: [] });
    expect(await computeSummary(repos, w.id)).toBeNull();
    expect(await computeSummary(repos, 'nada')).toBeNull();
  });
});

describe('rótulos e valores', () => {
  it('rótulo depende do tracking_type', () => {
    expect(recordLabel('max_weight', 'weight_reps')).toBe('Maior carga');
    expect(recordLabel('max_weight', 'bodyweight_reps')).toBe('Maior carga extra');
    expect(recordLabel('best_pace', 'distance_duration')).toBe('Melhor ritmo');
  });

  it('formata na unidade do perfil', () => {
    expect(formatRecordValue('max_weight', 85, 'metric')).toBe('85 kg');
    expect(formatRecordValue('max_reps', 12, 'metric')).toBe('12 reps');
    expect(formatRecordValue('max_duration', 90, 'metric')).toBe('1:30');
    expect(formatRecordValue('max_distance', 5000, 'metric')).toBe('5 km');
    expect(formatRecordValue('best_pace', 300, 'metric')).toBe('5:00 /km');
  });
});
```

`src/features/workout/components/__tests__/WorkoutSummaryView.test.tsx`:

```tsx
import { fireEvent, screen } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { WorkoutSummaryView } from '@/features/workout/components/WorkoutSummaryView';
import { renderWithData, testRepos } from '@/testing/render';

describe('WorkoutSummaryView', () => {
  it('mostra os números e os recordes', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-27T11:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const id = await finishedWorkout(repos, '2026-11-28T11:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    const onDone = jest.fn();
    await renderWithData(<WorkoutSummaryView workoutId={id} onDone={onDone} />, { repos });
    expect(await screen.findByText('Treino concluído!')).toBeTruthy();
    expect(screen.getByText('Recordes (3)')).toBeTruthy();
    expect(screen.getByText('Maior carga')).toBeTruthy();
    expect(screen.getByText('85 kg')).toBeTruthy();
    await fireEvent.press(screen.getByText('Concluir'));
    expect(onDone).toHaveBeenCalled();
  });

  it('sem recordes', async () => {
    const repos = testRepos();
    const id = await finishedWorkout(repos, '2026-11-28T11:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    await renderWithData(<WorkoutSummaryView workoutId={id} onDone={() => undefined} />, { repos });
    expect(await screen.findByText('Nenhum recorde desta vez. Continue firme!')).toBeTruthy();
  });
});
```

Run: `npx jest src/features/workout/__tests__/summary.test.ts src/features/workout/components` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Resumo**

`src/features/workout/summary.ts`:

```ts
import type { Repos } from '@/data/repositories/types';
import { countCompletedSets, workoutVolume } from '@/domain/metrics';
import { computeRecords, newRecords, type RecordKind } from '@/domain/records';
import { byPosition, type Exercise, type TrackingType, type UnitSystem } from '@/domain/types';
import { formatDistance, formatDuration, formatNumber, formatWeight } from '@/domain/units';

export interface RecordLine {
  kind: RecordKind;
  label: string;
  value: string;
}

export interface ExerciseSummary {
  exerciseId: string;
  name: string;
  records: RecordLine[];
}

export interface WorkoutSummary {
  workoutId: string;
  name: string;
  durationS: number;
  volumeKg: number;
  completedSets: number;
  recordCount: number;
  exercises: ExerciseSummary[];
  unit: UnitSystem;
}

export function recordLabel(kind: RecordKind, trackingType: TrackingType): string {
  switch (kind) {
    case 'max_weight':
      return trackingType === 'bodyweight_reps' ? 'Maior carga extra' : 'Maior carga';
    case 'max_e1rm':
      return 'Maior 1RM estimado';
    case 'max_set_volume':
      return 'Maior volume numa série';
    case 'max_reps':
      return 'Mais repetições';
    case 'max_duration':
      return 'Maior duração';
    case 'max_distance':
      return 'Maior distância';
    case 'best_pace':
      return 'Melhor ritmo';
  }
}

const SECONDS_PER_KM_TO_MILE = 1.609344;

export function formatRecordValue(kind: RecordKind, value: number, unit: UnitSystem): string {
  switch (kind) {
    case 'max_weight':
    case 'max_e1rm':
    case 'max_set_volume':
      return formatWeight(value, unit);
    case 'max_reps':
      return `${formatNumber(value, 0)} reps`;
    case 'max_duration':
      return formatDuration(value);
    case 'max_distance':
      return formatDistance(value, unit);
    case 'best_pace':
      return unit === 'metric' ? `${formatDuration(value)} /km` : `${formatDuration(value * SECONDS_PER_KM_TO_MILE)} /mi`;
  }
}

/**
 * Resumo de um treino finalizado (spec §6.3). Recordes não são armazenados (spec §5): compara as
 * séries deste treino com as concluídas em todos os outros treinos finalizados do exercício.
 */
export async function computeSummary(repos: Repos, workoutId: string): Promise<WorkoutSummary | null> {
  const workout = await repos.workouts.get(workoutId);
  if (!workout || workout.finishedAt === null) return null;
  const profile = await repos.profile.get();
  const ordered = [...workout.exercises].sort(byPosition);
  const ids = [...new Set(ordered.map((e) => e.exerciseId))];
  const found = await Promise.all(ids.map((id) => repos.exercises.get(id)));
  const exercises = new Map(found.filter((e): e is Exercise => e !== null).map((e) => [e.id, e]));

  const summaries: ExerciseSummary[] = [];
  for (const id of ids) {
    const exercise = exercises.get(id);
    if (!exercise) continue;
    const current = ordered.filter((e) => e.exerciseId === id).flatMap((e) => e.sets);
    const previous = (await repos.stats.completedSets(id, { excludeWorkoutId: workoutId })).map((r) => r.set);
    const values = computeRecords(exercise.trackingType, current);
    const records = newRecords(exercise.trackingType, previous, current).map((kind) => ({
      kind,
      label: recordLabel(kind, exercise.trackingType),
      value: formatRecordValue(kind, values[kind] ?? 0, profile.unitSystem),
    }));
    summaries.push({ exerciseId: id, name: exercise.name, records });
  }

  const durationMs = new Date(workout.finishedAt).getTime() - new Date(workout.startedAt).getTime();
  return {
    workoutId,
    name: workout.name,
    durationS: Math.max(0, Math.round(durationMs / 1000)),
    volumeKg: workoutVolume(workout, (eid) => exercises.get(eid)?.trackingType),
    completedSets: countCompletedSets(workout),
    recordCount: summaries.reduce((n, s) => n + s.records.length, 0),
    exercises: summaries,
    unit: profile.unitSystem,
  };
}
```

- [ ] **Step 3: Tela**

`src/features/workout/components/WorkoutSummaryView.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { formatDuration, formatWeight } from '@/domain/units';
import { AppText, Button, Card, EmptyState, ScreenContainer, type IconName } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { computeSummary } from '../summary';

export interface WorkoutSummaryViewProps {
  workoutId: string;
  onDone: () => void;
}

export function WorkoutSummaryView({ workoutId, onDone }: WorkoutSummaryViewProps) {
  const summary = useLiveQuery((r) => computeSummary(r, workoutId), [workoutId]);

  if (summary.data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const s = summary.data;
  if (!s) {
    return (
      <View style={styles.center}>
        <EmptyState icon="alert-circle-outline" title="Resumo indisponível" message="O treino não foi encontrado ou ainda não foi finalizado." actionLabel="Voltar" onAction={onDone} />
      </View>
    );
  }

  const withRecords = s.exercises.filter((e) => e.records.length > 0);
  return (
    <ScreenContainer footer={<View style={styles.footer}><Button label="Concluir" onPress={onDone} fullWidth /></View>}>
      <View style={styles.hero}>
        <View style={styles.trophy}>
          <Ionicons name="trophy" size={36} color={colors.warmup} />
        </View>
        <AppText variant="display" center>Treino concluído!</AppText>
        <AppText tone="muted" center>{s.name}</AppText>
      </View>

      <View style={styles.stats}>
        <StatTile icon="time-outline" label="Duração" value={formatDuration(s.durationS)} />
        <StatTile icon="barbell-outline" label="Volume" value={formatWeight(s.volumeKg, s.unit)} />
        <StatTile icon="checkmark-done-outline" label="Séries" value={String(s.completedSets)} />
      </View>

      <AppText variant="caption" tone="muted">{s.recordCount === 0 ? 'Recordes' : `Recordes (${s.recordCount})`}</AppText>
      {withRecords.length === 0 ? (
        <Card>
          <AppText tone="muted">Nenhum recorde desta vez. Continue firme!</AppText>
        </Card>
      ) : (
        withRecords.map((e) => (
          <Card key={e.exerciseId}>
            <AppText variant="heading">{e.name}</AppText>
            {e.records.map((r) => (
              <View key={r.kind} style={styles.record}>
                <Ionicons name="trophy-outline" size={16} color={colors.warmup} />
                <AppText style={styles.recordLabel}>{r.label}</AppText>
                <AppText variant="heading" tabular>{r.value}</AppText>
              </View>
            ))}
          </Card>
        ))
      )}
    </ScreenContainer>
  );
}

function StatTile({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <View style={styles.tile}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <AppText variant="title" tabular>{value}</AppText>
      <AppText variant="caption" tone="muted">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl },
  trophy: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(245,165,36,0.14)', alignItems: 'center', justifyContent: 'center' },
  stats: { flexDirection: 'row', gap: spacing.md },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.md, gap: spacing.xs, alignItems: 'flex-start' },
  record: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  recordLabel: { flex: 1 },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.surfaceAlt },
});
```

`app/(app)/summary/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WorkoutSummaryView } from '@/features/workout/components/WorkoutSummaryView';
import { colors } from '@/ui/theme';

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <WorkoutSummaryView workoutId={id} onDone={() => router.replace('/')} />
    </SafeAreaView>
  );
}
```

Run: `npx jest src/features/workout && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, `tsc` limpo

- [ ] **Step 4: Commit**

```bash
git add src/features/workout/summary.ts src/features/workout/__tests__/summary.test.ts src/features/workout/components/WorkoutSummaryView.tsx src/features/workout/components/__tests__/WorkoutSummaryView.test.tsx "app/(app)/summary"
git commit -m "feat(treino): resumo do treino finalizado com recordes batidos

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 12: Tela Treino Ativo e barra de descanso

**Goal:** A tela usada na academia: cabeçalho com duração, volume, séries e Finalizar; um cartão por exercício com a tabela Série | Anterior | campos | RPE | ✓; menu do exercício (subir, descer, supersérie, remover); barra de descanso com contagem, −15s, +15s e Pular; confirmação de descarte. Rota cheia `workout/[id]`.

**Files:**
- Create: `src/features/workout/components/WorkoutHeader.tsx`, `src/features/workout/components/SetRow.tsx`, `src/features/workout/components/ExerciseCard.tsx`, `src/features/workout/components/RestBar.tsx`, `src/features/workout/components/ActiveWorkoutView.tsx`, `app/(app)/workout/[id].tsx`
- Test: `src/features/workout/components/__tests__/RestBar.test.tsx`, `src/features/workout/components/__tests__/ActiveWorkoutView.test.tsx`

**Acceptance Criteria:**
- [ ] Cada linha mostra o selo (número/A/D/F; tocar alterna, segurar remove com confirmação), o "Anterior", os campos de `visibleFields` com o placeholder (anterior > alvo) e RPE; a linha concluída fica com fundo `primarySoft` e ✓ azul.
- [ ] ✓ com campos vazios aceita o placeholder; valores digitados e ainda não gravados (ex.: `82,5`) entram no ✓; sem valor, o campo fica vermelho e aparece a mensagem (ex.: `Tempo: Obrigatório`).
- [ ] Concluir uma série inicia o descanso: a barra mostra `m:ss` (de `rest_ends_at − agora`), −15s/+15s ajustam, Pular fecha; ao chegar a zero, a barra some.
- [ ] Finalizar sem série concluída abre "Nenhuma série concluída" (descartar ou continuar); com séries, grava e navega para o resumo. "Descartar treino" pede confirmação.
- [ ] A tela não guarda estado de treino fora do banco: tudo vem de `useActiveWorkout` (repos + `active_session`), o que garante a recuperação de crash (conferida no navegador na Task 14).

**Verify:** `npx jest src/features/workout && npx expo customize tsconfig.json && npx tsc --noEmit` → todos passam, sem erro de tipo

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/workout/components/__tests__/RestBar.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RestBar } from '@/features/workout/components/RestBar';

const at = (iso: string) => () => new Date(iso);

describe('RestBar', () => {
  it('mostra o tempo restante e os controles', async () => {
    const onAdjust = jest.fn();
    const onSkip = jest.fn();
    await render(
      <RestBar restEndsAt="2026-11-28T10:01:30.000Z" now={at('2026-11-28T10:00:00.000Z')} onAdjust={onAdjust} onSkip={onSkip} onExpired={jest.fn()} />,
    );
    expect(screen.getByText('1:30')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Menos 15 segundos'));
    await fireEvent.press(screen.getByLabelText('Mais 15 segundos'));
    await fireEvent.press(screen.getByLabelText('Pular descanso'));
    expect(onAdjust.mock.calls).toEqual([[-15], [15]]);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it('avisa uma vez quando chega a zero', async () => {
    const onExpired = jest.fn();
    const view = await render(
      <RestBar restEndsAt="2026-11-28T10:01:30.000Z" now={at('2026-11-28T10:01:31.000Z')} onAdjust={jest.fn()} onSkip={jest.fn()} onExpired={onExpired} />,
    );
    expect(screen.getByText('0:00')).toBeTruthy();
    await view.rerender(
      <RestBar restEndsAt="2026-11-28T10:01:30.000Z" now={at('2026-11-28T10:01:32.000Z')} onAdjust={jest.fn()} onSkip={jest.fn()} onExpired={onExpired} />,
    );
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(onExpired).toHaveBeenCalledWith('2026-11-28T10:01:30.000Z');
  });
});
```

`src/features/workout/components/__tests__/ActiveWorkoutView.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID, GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import type { RoutineSet } from '@/domain/types';
import { ActiveWorkoutView } from '@/features/workout/components/ActiveWorkoutView';
import { startRoutineWorkout } from '@/features/workout/start-workout';
import { createFakeRestNotifier } from '@/testing/fake-rest-notifier';
import { renderWithData, testRepos } from '@/testing/render';

const NOW = new Date('2026-11-28T10:00:00.000Z');
const clock = () => NOW;
const BENCH = GLOBAL_EXERCISES[0].name;
const PLANK = GLOBAL_EXERCISES[2];

const target = (id: string, position: number, weight: number | null, reps: number | null): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: weight, targetReps: reps, targetDurationS: null, targetDistanceM: null,
});

/** Supino (anterior 80×8 na série 1; alvo 60×10 nas duas; descanso 90s) + prancha sem alvo nem histórico. */
async function setup() {
  const repos = testRepos({ now: clock });
  await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
  await repos.routines.save({
    id: 'r1', name: 'Push', notes: '', position: 0,
    exercises: [
      { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: 90, notes: '', sets: [target('a', 0, 60, 10), target('b', 1, 60, 10)] },
      { id: 're2', exerciseId: PLANK.id, position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [target('c', 0, null, null)] },
    ],
  });
  const workout = await startRoutineWorkout(repos, 'r1');
  const notifier = createFakeRestNotifier();
  const cb = { onFinished: jest.fn(), onDiscarded: jest.fn(), onMinimize: jest.fn() };
  await renderWithData(<ActiveWorkoutView workoutId={workout.id} now={clock} {...cb} />, { repos, notifier });
  await screen.findByText(BENCH);
  return { repos, workout, notifier, ...cb };
}

describe('ActiveWorkoutView', () => {
  it('mostra o anterior e os placeholders (anterior > alvo)', async () => {
    await setup();
    expect(screen.getByText('80 kg × 8')).toBeTruthy();
    expect(screen.getByLabelText(`Peso, série 1, ${BENCH}`).props.placeholder).toBe('80');
    expect(screen.getByLabelText(`Reps, série 1, ${BENCH}`).props.placeholder).toBe('8');
    expect(screen.getByLabelText(`Peso, série 2, ${BENCH}`).props.placeholder).toBe('60');
    expect(screen.getByLabelText(`Reps, série 2, ${BENCH}`).props.placeholder).toBe('10');
  });

  it('✓ com campos vazios aceita o placeholder e inicia o descanso', async () => {
    const { repos, workout, notifier } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    expect(await screen.findByText('1:30')).toBeTruthy();
    const saved = await repos.workouts.get(workout.id);
    expect(saved?.exercises[0].sets[0]).toMatchObject({ weightKg: 80, reps: 8, completedAt: NOW.toISOString() });
    expect(notifier.scheduled).toBe('2026-11-28T10:01:30.000Z');
  });

  it('o ✓ usa o que foi digitado com vírgula, mesmo sem sair do campo', async () => {
    const { repos, workout } = await setup();
    await fireEvent.changeText(screen.getByLabelText(`Peso, série 2, ${BENCH}`), '82,5');
    await fireEvent.press(screen.getByLabelText(`Concluir série 2, ${BENCH}`));
    await screen.findByText('Descanso');
    const saved = await repos.workouts.get(workout.id);
    expect(saved?.exercises[0].sets[1]).toMatchObject({ weightKg: 82.5, reps: 10 });
  });

  it('sem valor algum, não conclui e destaca o campo', async () => {
    const { repos, workout } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${PLANK.name}`));
    expect(await screen.findByText('Tempo: Obrigatório')).toBeTruthy();
    expect((await repos.workouts.get(workout.id))?.exercises[1].sets[0].completedAt).toBeNull();
  });

  it('tocar no número alterna o tipo da série', async () => {
    const { repos, workout } = await setup();
    await fireEvent.press(screen.getByLabelText(`Tipo da série 1, ${BENCH}`));
    expect(await screen.findByText('A')).toBeTruthy();
    expect((await repos.workouts.get(workout.id))?.exercises[0].sets[0].setType).toBe('warmup');
  });

  it('+15s, −15s e Pular', async () => {
    const { notifier } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    await screen.findByText('1:30');
    await fireEvent.press(screen.getByLabelText('Mais 15 segundos'));
    expect(await screen.findByText('1:45')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Menos 15 segundos'));
    expect(await screen.findByText('1:30')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Pular descanso'));
    await waitFor(() => expect(screen.queryByText('Descanso')).toBeNull());
    expect(notifier.calls[notifier.calls.length - 1]).toBe('cancel');
  });

  it('Finalizar sem série concluída oferece descartar', async () => {
    const { repos, workout, onDiscarded } = await setup();
    await fireEvent.press(screen.getByText('Finalizar'));
    expect(await screen.findByText('Nenhuma série concluída')).toBeTruthy();
    await fireEvent.press(screen.getByText('Descartar'));
    await waitFor(() => expect(onDiscarded).toHaveBeenCalled());
    expect(await repos.workouts.get(workout.id)).toBeNull();
  });

  it('Finalizar com série concluída grava e vai para o resumo', async () => {
    const { repos, workout, onFinished } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    await screen.findByText('Descanso');
    await fireEvent.press(screen.getByText('Finalizar'));
    await waitFor(() => expect(onFinished).toHaveBeenCalledWith(workout.id));
    expect((await repos.workouts.get(workout.id))?.finishedAt).toBe(NOW.toISOString());
  });
});
```

Run: `npx jest src/features/workout/components` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Barra de descanso e cabeçalho**

`src/features/workout/components/RestBar.tsx`:

```tsx
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { restRemainingSeconds } from '@/domain/rest';
import { formatDuration } from '@/domain/units';
import { AppText, Button } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

export interface RestBarProps {
  restEndsAt: string;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  /** Chamado uma vez quando a contagem chega a zero, com o fim que expirou. */
  onExpired: (restEndsAt: string) => void;
  /** Relógio fixo para testes; sem ele, a barra atualiza 4x por segundo. */
  now?: () => Date;
}

/** Spec §8: o tempo exibido é sempre `rest_ends_at − agora`, então sobrevive a fechar/recarregar o app. */
export function RestBar({ restEndsAt, onAdjust, onSkip, onExpired, now }: RestBarProps) {
  const tick = useNow(250, !now);
  const current = now ? now() : tick;
  const remaining = restRemainingSeconds(restEndsAt, current);

  // Total da barra de progresso: o tempo restante quando este fim apareceu (−15/+15 recomeça a barra).
  const [span, setSpan] = useState({ endsAt: restEndsAt, total: Math.max(remaining, 1) });
  if (span.endsAt !== restEndsAt) setSpan({ endsAt: restEndsAt, total: Math.max(remaining, 1) });
  const progress = Math.min(1, remaining / span.total);

  const firedFor = useRef<string | null>(null);
  useEffect(() => {
    if (remaining === 0 && firedFor.current !== restEndsAt) {
      firedFor.current = restEndsAt;
      onExpired(restEndsAt);
    }
  });

  return (
    <View style={styles.root}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${progress * 100}%` }]} />
      </View>
      <View style={styles.row}>
        <View style={styles.time}>
          <AppText variant="caption" tone="muted">Descanso</AppText>
          <AppText variant="display" tone="primary" tabular>{formatDuration(remaining)}</AppText>
        </View>
        <Button label="−15s" variant="secondary" size="sm" accessibilityLabel="Menos 15 segundos" onPress={() => onAdjust(-15)} />
        <Button label="+15s" variant="secondary" size="sm" accessibilityLabel="Mais 15 segundos" onPress={() => onAdjust(15)} />
        <Button label="Pular" size="sm" accessibilityLabel="Pular descanso" onPress={onSkip} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.surfaceAlt },
  track: { height: 3, backgroundColor: colors.surfaceAlt },
  fill: { height: 3, backgroundColor: colors.primary },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, width: '100%', maxWidth: 720, alignSelf: 'center' },
  time: { flex: 1 },
});
```

`src/features/workout/components/WorkoutHeader.tsx`:

```tsx
import { StyleSheet, View } from 'react-native';
import type { UnitSystem } from '@/domain/types';
import { formatDuration, formatWeight } from '@/domain/units';
import { AppText, Button, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { useNow } from '@/ui/useNow';
import { elapsedSeconds } from '../active-logic';

export interface WorkoutHeaderProps {
  name: string;
  startedAt: string;
  volumeKg: number;
  completedSets: number;
  unit: UnitSystem;
  finishing: boolean;
  onFinish: () => void;
  onMinimize: () => void;
  now?: () => Date;
}

export function WorkoutHeader({ name, startedAt, volumeKg, completedSets, unit, finishing, onFinish, onMinimize, now }: WorkoutHeaderProps) {
  const tick = useNow(1000, !now);
  const current = now ? now() : tick;
  return (
    <View style={styles.root}>
      <View style={styles.column}>
        <View style={styles.top}>
          <IconButton icon="chevron-down" accessibilityLabel="Minimizar treino" onPress={onMinimize} color={colors.text} size={24} />
          <AppText variant="heading" numberOfLines={1} style={styles.name}>{name}</AppText>
          <Button label="Finalizar" size="sm" onPress={onFinish} loading={finishing} />
        </View>
        <View style={styles.stats}>
          <Stat label="Duração" value={formatDuration(elapsedSeconds(startedAt, current))} highlight />
          <Stat label="Volume" value={formatWeight(volumeKg, unit)} />
          <Stat label="Séries" value={String(completedSets)} />
        </View>
      </View>
    </View>
  );
}

function Stat({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption" tone="muted">{label}</AppText>
      <AppText variant="heading" tabular tone={highlight ? 'primary' : 'default'}>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.surfaceAlt },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1 },
  stats: { flexDirection: 'row', paddingHorizontal: spacing.sm },
  stat: { flex: 1, gap: 2 },
});
```

- [ ] **Step 3: Linha da série e cartão do exercício**

`src/features/workout/components/SetRow.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SetValues, TrackingType, UnitSystem } from '@/domain/types';
import type { SetErrors, SetField } from '@/domain/validation';
import { AppText } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import type { SetOverrides, SetRowVM } from '../active-logic';
import { FIELD_NAMES, formatFieldValue, formatSetValues, parseFieldInput } from '../set-fields';
import { FieldCell } from './FieldCell';
import { SetBadge } from './SetBadge';

export interface SetRowProps {
  row: SetRowVM;
  exerciseName: string;
  trackingType: TrackingType;
  fields: SetField[];
  unit: UnitSystem;
  errors?: SetErrors;
  onToggleComplete: (overrides: SetOverrides) => void;
  onUpdateField: (field: SetField, value: number | null) => void;
  onCycleType: () => void;
  onRequestRemove: () => void;
}

const placeholderValue = (p: SetValues | null, field: SetField): number | null => (field === 'rpe' || !p ? null : p[field]);

/** Colunas: Série | Anterior | campos do tracking_type | RPE | ✓ (spec §6.2). */
export function SetRow({ row, exerciseName, trackingType, fields, unit, errors, onToggleComplete, onUpdateField, onCycleType, onRequestRemove }: SetRowProps) {
  // Texto digitado e ainda não gravado, e o último valor gravado por campo: o ✓ usa os dois, para
  // não perder o que foi digitado quando o toque no ✓ chega antes do blur (ou antes da re-leitura).
  const drafts = useRef<Partial<Record<SetField, string>>>({});
  const committed = useRef<SetOverrides>({});
  const [draftError, setDraftError] = useState<string | null>(null);
  const where = `série ${row.index + 1}, ${exerciseName}`;

  const commit = (field: SetField, value: number | null) => {
    committed.current[field] = value;
    onUpdateField(field, value);
  };

  const trackDraft = (field: SetField) => (text: string | undefined) => {
    if (text === undefined) delete drafts.current[field];
    else drafts.current[field] = text;
  };

  const pressCheck = () => {
    if (row.completed) {
      onToggleComplete({});
      return;
    }
    const overrides: SetOverrides = { ...committed.current };
    for (const field of [...fields, 'rpe'] as SetField[]) {
      const text = drafts.current[field];
      if (text === undefined) continue;
      const parsed = parseFieldInput(field, text, unit);
      if (!parsed.ok) {
        setDraftError(`${FIELD_NAMES[field]}: ${parsed.error}`);
        return;
      }
      overrides[field] = parsed.value;
    }
    setDraftError(null);
    onToggleComplete(overrides);
  };

  const messages = [
    ...(draftError ? [draftError] : []),
    ...Object.entries(errors ?? {}).map(([field, message]) => `${FIELD_NAMES[field as SetField]}: ${message}`),
  ];

  return (
    <View>
      <View style={[styles.row, row.completed && styles.completed]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tipo da ${where}`}
          accessibilityHint="Toque para alternar o tipo; segure para remover a série"
          onPress={onCycleType}
          onLongPress={onRequestRemove}
          style={styles.colSet}
        >
          <SetBadge label={row.badge} setType={row.set.setType} />
        </Pressable>
        <AppText variant="label" tone="faint" tabular numberOfLines={1} style={styles.colPrev}>
          {formatSetValues(trackingType, row.previous, unit)}
        </AppText>
        {fields.map((field) => (
          <View key={field} style={styles.colField}>
            <FieldCell
              field={field}
              value={row.set[field]}
              unit={unit}
              placeholder={formatFieldValue(field, placeholderValue(row.placeholder, field), unit)}
              accessibilityLabel={`${FIELD_NAMES[field]}, ${where}`}
              error={!!errors?.[field]}
              completed={row.completed}
              onCommit={(value) => commit(field, value)}
              onDraftChange={trackDraft(field)}
            />
          </View>
        ))}
        <View style={styles.colRpe}>
          <FieldCell
            field="rpe"
            value={row.set.rpe}
            unit={unit}
            accessibilityLabel={`RPE, ${where}`}
            error={!!errors?.rpe}
            completed={row.completed}
            onCommit={(value) => commit('rpe', value)}
            onDraftChange={trackDraft('rpe')}
          />
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: row.completed }}
          accessibilityLabel={`Concluir ${where}`}
          onPress={pressCheck}
          hitSlop={4}
          style={[styles.check, row.completed && styles.checkDone]}
        >
          <Ionicons name="checkmark" size={18} color={row.completed ? '#FFFFFF' : colors.textMuted} />
        </Pressable>
      </View>
      {messages.length > 0 ? <AppText variant="label" tone="danger" style={styles.error}>{messages.join(' · ')}</AppText> : null}
    </View>
  );
}

export const SET_COLUMNS = { set: 32, field: 58, rpe: 40, check: 36 } as const;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: 4, paddingHorizontal: 4, borderRadius: radii.control },
  completed: { backgroundColor: colors.primarySoft },
  colSet: { width: SET_COLUMNS.set, alignItems: 'center' },
  colPrev: { flex: 1, minWidth: 48 },
  colField: { width: SET_COLUMNS.field },
  colRpe: { width: SET_COLUMNS.rpe },
  check: { width: SET_COLUMNS.check, height: 32, borderRadius: radii.control, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.primary },
  error: { paddingHorizontal: spacing.sm, paddingTop: 2 },
});
```

`src/features/workout/components/ExerciseCard.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { UnitSystem } from '@/domain/types';
import type { SetErrors, SetField } from '@/domain/validation';
import { AppText, Button, Card, ConfirmDialog, IconButton } from '@/ui/components';
import { colors, spacing, supersetColor } from '@/ui/theme';
import type { ExerciseVM, SetOverrides } from '../active-logic';
import { fieldLabel } from '../set-fields';
import { SET_COLUMNS, SetRow } from './SetRow';

export interface ExerciseCardProps {
  vm: ExerciseVM;
  unit: UnitSystem;
  errors: Record<string, SetErrors>;
  onToggleComplete: (setId: string, overrides: SetOverrides) => void;
  onUpdateField: (setId: string, field: SetField, value: number | null) => void;
  onCycleType: (setId: string) => void;
  onAddSet: () => void;
  onRemoveSet: (setId: string) => void;
  onMove: (direction: -1 | 1) => void;
  onToggleSuperset: () => void;
  onRemove: () => void;
}

export function ExerciseCard({
  vm, unit, errors, onToggleComplete, onUpdateField, onCycleType, onAddSet, onRemoveSet, onMove, onToggleSuperset, onRemove,
}: ExerciseCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [removingSet, setRemovingSet] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const accent = vm.supersetGroup !== null ? supersetColor(vm.supersetGroup) : undefined;

  return (
    <Card accentColor={accent} style={styles.card}>
      <View style={styles.header}>
        <View style={styles.title}>
          {accent ? <AppText variant="caption" style={{ color: accent }}>Supersérie</AppText> : null}
          <AppText variant="heading" tone="primary" numberOfLines={2}>{vm.name}</AppText>
        </View>
        <IconButton icon="ellipsis-horizontal" accessibilityLabel={`Opções de ${vm.name}`} onPress={() => setMenuOpen((open) => !open)} color={colors.text} />
      </View>

      {menuOpen ? (
        <View style={styles.menu}>
          <Button label="Subir" icon="arrow-up" size="sm" variant="secondary" disabled={vm.isFirst} onPress={() => onMove(-1)} />
          <Button label="Descer" icon="arrow-down" size="sm" variant="secondary" disabled={vm.isLast} onPress={() => onMove(1)} />
          <Button
            label={vm.linkedWithNext ? 'Separar do próximo' : 'Supersérie com o próximo'}
            icon={vm.linkedWithNext ? 'unlink-outline' : 'link-outline'}
            size="sm"
            variant="secondary"
            disabled={vm.isLast}
            onPress={onToggleSuperset}
          />
          <Button label="Remover exercício" icon="trash-outline" size="sm" variant="danger" onPress={() => setConfirmRemove(true)} />
        </View>
      ) : null}

      <View style={styles.tableHeader}>
        <AppText variant="caption" tone="faint" center style={{ width: SET_COLUMNS.set }}>Série</AppText>
        <AppText variant="caption" tone="faint" style={styles.prev}>Anterior</AppText>
        {vm.fields.map((f) => (
          <AppText key={f} variant="caption" tone="faint" center style={{ width: SET_COLUMNS.field }}>{fieldLabel(f, vm.trackingType, unit)}</AppText>
        ))}
        <AppText variant="caption" tone="faint" center style={{ width: SET_COLUMNS.rpe }}>RPE</AppText>
        <View style={[styles.checkHeader, { width: SET_COLUMNS.check }]}>
          <Ionicons name="checkmark" size={14} color={colors.textFaint} />
        </View>
      </View>

      {vm.rows.map((row) => (
        <SetRow
          key={row.set.id}
          row={row}
          exerciseName={vm.name}
          trackingType={vm.trackingType}
          fields={vm.fields}
          unit={unit}
          errors={errors[row.set.id]}
          onToggleComplete={(overrides) => onToggleComplete(row.set.id, overrides)}
          onUpdateField={(field, value) => onUpdateField(row.set.id, field, value)}
          onCycleType={() => onCycleType(row.set.id)}
          onRequestRemove={() => setRemovingSet(row.set.id)}
        />
      ))}

      <Button label="Adicionar série" icon="add" size="sm" variant="ghost" onPress={onAddSet} />

      <ConfirmDialog
        visible={removingSet !== null}
        title="Remover série?"
        confirmLabel="Remover"
        destructive
        onConfirm={() => {
          if (removingSet) onRemoveSet(removingSet);
          setRemovingSet(null);
        }}
        onCancel={() => setRemovingSet(null)}
      />
      <ConfirmDialog
        visible={confirmRemove}
        title={`Remover ${vm.name}?`}
        message="As séries deste exercício neste treino serão apagadas."
        confirmLabel="Remover"
        destructive
        onConfirm={() => {
          setConfirmRemove(false);
          setMenuOpen(false);
          onRemove();
        }}
        onCancel={() => setConfirmRemove(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: spacing.md, gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, gap: 2 },
  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tableHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: 4 },
  prev: { flex: 1, minWidth: 48 },
  checkHeader: { alignItems: 'center' },
});
```

- [ ] **Step 4: Tela e rota**

`src/features/workout/components/ActiveWorkoutView.tsx`:

```tsx
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ExercisePicker } from '@/features/exercises/ExercisePicker';
import { AppText, Button, ConfirmDialog, EmptyState, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { useActiveWorkout } from '../useActiveWorkout';
import { ExerciseCard } from './ExerciseCard';
import { RestBar } from './RestBar';
import { WorkoutHeader } from './WorkoutHeader';

export interface ActiveWorkoutViewProps {
  workoutId: string;
  onFinished: (workoutId: string) => void;
  onDiscarded: () => void;
  onMinimize: () => void;
  /** Relógio fixo para testes. */
  now?: () => Date;
}

/** Falhas de gravação aparecem no console; a próxima leitura do banco mostra o estado real. */
const run = (p: Promise<unknown>) => {
  p.catch((e: unknown) => console.warn('[treino] falha ao salvar', e));
};

export function ActiveWorkoutView({ workoutId, onFinished, onDiscarded, onMinimize, now }: ActiveWorkoutViewProps) {
  const state = useActiveWorkout(workoutId, { now });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dialog, setDialog] = useState<'empty' | 'discard' | null>(null);
  const [finishing, setFinishing] = useState(false);

  if (state.loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  const workout = state.workout;
  if (!workout) {
    return (
      <View style={styles.center}>
        <EmptyState icon="alert-circle-outline" title="Treino não encontrado" message="Ele pode ter sido finalizado ou descartado em outro aparelho." actionLabel="Voltar" onAction={onMinimize} />
      </View>
    );
  }

  const finish = async () => {
    setFinishing(true);
    try {
      const decision = await state.actions.finish();
      if (decision === 'confirm-discard') setDialog('empty');
      else onFinished(workoutId);
    } finally {
      setFinishing(false);
    }
  };

  const discard = async () => {
    setDialog(null);
    await state.actions.discard();
    onDiscarded();
  };

  const { actions } = state;
  return (
    <View style={styles.root}>
      <WorkoutHeader
        name={workout.name || 'Treino'}
        startedAt={workout.startedAt}
        volumeKg={state.stats.volumeKg}
        completedSets={state.stats.completedSets}
        unit={state.unit}
        finishing={finishing}
        onFinish={() => run(finish())}
        onMinimize={onMinimize}
        now={now}
      />
      <ScreenContainer>
        {state.exercises.length === 0 ? (
          <EmptyState icon="barbell-outline" title="Treino vazio" message="Adicione o primeiro exercício para começar." />
        ) : null}
        {state.exercises.map((ex) => {
          const id = ex.workoutExercise.id;
          return (
            <ExerciseCard
              key={id}
              vm={ex}
              unit={state.unit}
              errors={state.errors}
              onToggleComplete={(setId, overrides) => run(actions.toggleComplete(setId, overrides))}
              onUpdateField={(setId, field, value) => run(actions.updateField(setId, field, value))}
              onCycleType={(setId) => run(actions.cycleSetType(setId))}
              onAddSet={() => run(actions.addSet(id))}
              onRemoveSet={(setId) => run(actions.removeSet(setId))}
              onMove={(direction) => run(actions.moveExercise(id, direction))}
              onToggleSuperset={() => run(actions.toggleSuperset(id))}
              onRemove={() => run(actions.removeExercise(id))}
            />
          );
        })}
        <Button label="Adicionar exercício" icon="add" variant="secondary" onPress={() => setPickerOpen(true)} fullWidth />
        <Button label="Descartar treino" icon="trash-outline" variant="ghost" onPress={() => setDialog('discard')} fullWidth />
        <AppText variant="label" tone="faint" center>Toque no número da série para mudar o tipo; segure para remover.</AppText>
      </ScreenContainer>
      {state.rest ? (
        <RestBar
          restEndsAt={state.rest.restEndsAt}
          now={now}
          onAdjust={(delta) => run(actions.adjustRest(delta))}
          onSkip={() => run(actions.skipRest())}
          onExpired={(endsAt) => run(actions.expireRest(endsAt))}
        />
      ) : null}
      <ExercisePicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onConfirm={(picked) => {
          setPickerOpen(false);
          run(actions.addExercises(picked));
        }}
      />
      <ConfirmDialog
        visible={dialog === 'empty'}
        title="Nenhuma série concluída"
        message="Quer descartar este treino?"
        confirmLabel="Descartar"
        destructive
        cancelLabel="Continuar treinando"
        onConfirm={() => run(discard())}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        visible={dialog === 'discard'}
        title="Descartar treino?"
        message="Tudo o que foi registrado neste treino será apagado."
        confirmLabel="Descartar"
        destructive
        onConfirm={() => run(discard())}
        onCancel={() => setDialog(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
});
```

`app/(app)/workout/[id].tsx`:

```tsx
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActiveWorkoutView } from '@/features/workout/components/ActiveWorkoutView';
import { colors } from '@/ui/theme';

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <ActiveWorkoutView
        workoutId={id}
        onFinished={(workoutId) => router.replace({ pathname: '/summary/[id]', params: { id: workoutId } })}
        onDiscarded={() => router.replace('/')}
        onMinimize={leave}
      />
    </SafeAreaView>
  );
}
```

Run: `npx jest src/features/workout && npx expo customize tsconfig.json && npx tsc --noEmit` → Expected: PASS, `tsc` limpo

A conferência no navegador fica para a Task 14: o botão que abre esta tela chega na Task 13.

- [ ] **Step 5: Commit**

```bash
git add src/features/workout/components/WorkoutHeader.tsx src/features/workout/components/SetRow.tsx src/features/workout/components/ExerciseCard.tsx src/features/workout/components/RestBar.tsx src/features/workout/components/ActiveWorkoutView.tsx src/features/workout/components/__tests__/RestBar.test.tsx src/features/workout/components/__tests__/ActiveWorkoutView.test.tsx "app/(app)/workout"
git commit -m "feat(treino): tela Treino Ativo com tabela de séries, superséries e barra de descanso

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 13: Aba Treino

**Goal:** A aba inicial: banner do treino em andamento, "Iniciar treino vazio", lista de rotinas (iniciar e editar), "Nova rotina", treinos não finalizados de outros aparelhos, e a pergunta "retomar ou descartar" ao iniciar com um treino já em andamento.

**Files:**
- Create: `src/features/home/WorkoutHome.tsx`, `src/features/home/RoutineCard.tsx`, `src/features/home/ActiveWorkoutBanner.tsx`
- Modify: `app/(app)/(tabs)/index.tsx` (substituído)
- Test: `src/features/home/__tests__/WorkoutHome.test.tsx`

**Acceptance Criteria:**
- [ ] Sem rotinas, mostra "Nenhuma rotina ainda" com ação de criar; "Iniciar treino vazio" cria o treino (nome pelo período do dia) e abre a tela do treino.
- [ ] Cada rotina mostra nome e exercícios; "Iniciar" cria o treino pela rotina e abre; o lápis abre o editor; "Nova rotina" abre o editor vazio.
- [ ] Com treino em andamento (`workouts.getActive`), aparece o banner com nome e duração; tocar abre o treino.
- [ ] Iniciar com treino em andamento pergunta: "Retomar treino atual" (abre o existente), "Descartar e iniciar novo" (descarta, encerrando o descanso dele, e inicia) ou Cancelar.
- [ ] Outros treinos não finalizados (`listUnfinished` menos o ativo) aparecem com Abrir e Descartar (com confirmação).

**Verify:** `npx jest src/features/home && npx expo customize tsconfig.json && npx tsc --noEmit && npx expo export --platform web` → todos passam, sem erro de tipo, export concluído

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/features/home/__tests__/WorkoutHome.test.tsx`:

```tsx
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { WorkoutHome } from '@/features/home/WorkoutHome';
import { startEmptyWorkout } from '@/features/workout/start-workout';
import { createFakeRestNotifier } from '@/testing/fake-rest-notifier';
import { renderWithData, testRepos } from '@/testing/render';

const MORNING = () => new Date(2026, 10, 28, 9, 0);

const callbacks = () => ({ onOpenWorkout: jest.fn(), onNewRoutine: jest.fn(), onEditRoutine: jest.fn() });

const pushRoutine = {
  id: 'r1', name: 'Push', notes: '', position: 0,
  exercises: [{ id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
};

describe('WorkoutHome', () => {
  it('sem rotinas: estado vazio e treino vazio', async () => {
    const cb = callbacks();
    const { repos } = await renderWithData(<WorkoutHome {...cb} now={MORNING} />);
    expect(await screen.findByText('Nenhuma rotina ainda')).toBeTruthy();
    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(1));
    const active = await repos.workouts.getActive();
    expect(active).toMatchObject({ id: cb.onOpenWorkout.mock.calls[0][0], name: 'Treino da manhã', routineId: null });
  });

  it('lista rotinas e inicia por uma delas', async () => {
    const repos = testRepos();
    await repos.routines.save(pushRoutine);
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });
    expect(await screen.findByText('Push')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra)')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Editar Push'));
    expect(cb.onEditRoutine).toHaveBeenCalledWith('r1');
    await fireEvent.press(screen.getByText('Nova rotina'));
    expect(cb.onNewRoutine).toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Iniciar Push'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(1));
    const started = await repos.workouts.get(cb.onOpenWorkout.mock.calls[0][0]);
    expect(started).toMatchObject({ name: 'Push', routineId: 'r1' });
    expect(started?.exercises.map((e) => e.exerciseId)).toEqual([BENCH_ID]);
  });

  it('com treino em andamento: banner, retomar ou descartar e iniciar', async () => {
    const repos = testRepos();
    const notifier = createFakeRestNotifier();
    const old = await startEmptyWorkout(repos);
    await repos.restTimer.set({ workoutId: old.id, restEndsAt: '2030-01-01T00:00:00.000Z' });
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos, notifier });

    await fireEvent.press(await screen.findByLabelText('Continuar treino em andamento'));
    expect(cb.onOpenWorkout).toHaveBeenLastCalledWith(old.id);

    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    expect(await screen.findByText('Você já tem um treino em andamento')).toBeTruthy();
    await fireEvent.press(screen.getByText('Retomar treino atual'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(2));
    expect(cb.onOpenWorkout).toHaveBeenLastCalledWith(old.id);
    await waitFor(() => expect(screen.queryByText('Você já tem um treino em andamento')).toBeNull());

    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    await fireEvent.press(await screen.findByText('Descartar e iniciar novo'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(3));
    const newId = cb.onOpenWorkout.mock.calls[2][0];
    expect(newId).not.toBe(old.id);
    expect(await repos.workouts.get(old.id)).toBeNull();
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.calls).toEqual(['cancel']);
  });

  it('outros treinos não finalizados: abrir e descartar', async () => {
    // Relógio fixo: o treino "Do celular" (20/11) tem de ser mais antigo que o iniciado agora (28/11).
    const repos = testRepos({ now: () => new Date('2026-11-28T09:00:00.000Z') });
    const older = await repos.workouts.start({ name: 'Do celular', routineId: null, exercises: [] });
    await repos.workouts.update(older.id, { startedAt: '2026-11-20T10:00:00.000Z' });
    await startEmptyWorkout(repos);
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });

    expect(await screen.findByText('Do celular')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Abrir Do celular'));
    expect(cb.onOpenWorkout).toHaveBeenLastCalledWith(older.id);
    await fireEvent.press(screen.getByLabelText('Descartar Do celular'));
    await fireEvent.press(await screen.findByText('Descartar'));
    await waitFor(() => expect(screen.queryByText('Do celular')).toBeNull());
    expect(await repos.workouts.get(older.id)).toBeNull();
  });
});
```

Run: `npx jest src/features/home` → Expected: FAIL (módulos não existem)

- [ ] **Step 2: Banner e cartão de rotina**

`src/features/home/ActiveWorkoutBanner.tsx`:

```tsx
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Workout } from '@/domain/types';
import { formatDuration } from '@/domain/units';
import { elapsedSeconds } from '@/features/workout/active-logic';
import { AppText } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { useNow } from '@/ui/useNow';

export function ActiveWorkoutBanner({ workout, onResume, now }: { workout: Workout; onResume: () => void; now?: () => Date }) {
  const tick = useNow(1000, !now);
  const current = now ? now() : tick;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Continuar treino em andamento"
      onPress={onResume}
      style={({ pressed }) => [styles.root, pressed && styles.pressed]}
    >
      <View style={styles.dot} />
      <View style={styles.text}>
        <AppText variant="caption" tone="primary">Treino em andamento</AppText>
        <AppText variant="heading" numberOfLines={1}>{workout.name || 'Treino'}</AppText>
      </View>
      <AppText variant="title" tone="primary" tabular>{formatDuration(elapsedSeconds(workout.startedAt, current))}</AppText>
      <Ionicons name="chevron-forward" size={20} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg,
    borderRadius: radii.card, backgroundColor: colors.primarySoft, borderWidth: 1, borderColor: colors.primary,
  },
  pressed: { opacity: 0.85 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  text: { flex: 1, gap: 2 },
});
```

`src/features/home/RoutineCard.tsx`:

```tsx
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

export interface RoutineSummary {
  id: string;
  name: string;
  exerciseNames: string[];
}

export function RoutineCard({ routine, onStart, onEdit, disabled }: { routine: RoutineSummary; onStart: () => void; onEdit: () => void; disabled: boolean }) {
  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.text}>
          <AppText variant="heading">{routine.name}</AppText>
          <AppText variant="label" tone="muted" numberOfLines={2}>
            {routine.exerciseNames.length > 0 ? routine.exerciseNames.join(', ') : 'Sem exercícios'}
          </AppText>
        </View>
        <IconButton icon="create-outline" accessibilityLabel={`Editar ${routine.name}`} onPress={onEdit} color={colors.text} />
      </View>
      <Button label="Iniciar rotina" icon="play" accessibilityLabel={`Iniciar ${routine.name}`} onPress={onStart} disabled={disabled} fullWidth />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1, gap: spacing.xs },
});
```

- [ ] **Step 3: Aba**

`src/features/home/WorkoutHome.tsx`:

```tsx
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { Repos } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { byPosition, type RoutineDetail, type Workout, type WorkoutDetail } from '@/domain/types';
import { discardWorkout, startEmptyWorkout, startRoutineWorkout } from '@/features/workout/start-workout';
import { useRestNotifier } from '@/services/rest-notifier/RestNotifierContext';
import { AppText, Button, Card, ConfirmDialog, EmptyState, IconButton, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { ActiveWorkoutBanner } from './ActiveWorkoutBanner';
import { RoutineCard, type RoutineSummary } from './RoutineCard';

export interface WorkoutHomeProps {
  onOpenWorkout: (workoutId: string) => void;
  onNewRoutine: () => void;
  onEditRoutine: (routineId: string) => void;
  /** Relógio fixo para testes (nome do treino vazio e duração do banner). */
  now?: () => Date;
}

interface HomeData {
  active: WorkoutDetail | null;
  others: Workout[];
  routines: RoutineSummary[];
}

type StartRequest = { kind: 'empty' } | { kind: 'routine'; routineId: string };

export async function loadHome(repos: Repos): Promise<HomeData> {
  const [active, unfinished, routines, catalog] = await Promise.all([
    repos.workouts.getActive(),
    repos.workouts.listUnfinished(),
    repos.routines.list(),
    repos.exercises.list({ includeArchived: true }),
  ]);
  const names = new Map(catalog.map((e) => [e.id, e.name]));
  const details = await Promise.all(routines.map((r) => repos.routines.get(r.id)));
  return {
    active,
    // Spec §5: o mais recente vai para o banner; os outros (de outros aparelhos) ficam listados.
    others: unfinished.filter((w) => w.id !== active?.id),
    routines: details
      .filter((d): d is RoutineDetail => d !== null)
      .map((d) => ({
        id: d.id,
        name: d.name,
        exerciseNames: [...d.exercises].sort(byPosition).map((e) => names.get(e.exerciseId) ?? 'Exercício'),
      })),
  };
}

const startedLabel = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function WorkoutHome({ onOpenWorkout, onNewRoutine, onEditRoutine, now }: WorkoutHomeProps) {
  const { repos } = useData();
  const notifier = useRestNotifier();
  const home = useLiveQuery(loadHome, []);
  const [pending, setPending] = useState<StartRequest | null>(null);
  const [discarding, setDiscarding] = useState<Workout | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const start = async (request: StartRequest) => {
    setBusy(true);
    setMessage(null);
    try {
      const workout = request.kind === 'empty'
        ? await startEmptyWorkout(repos, now ? now() : new Date())
        : await startRoutineWorkout(repos, request.routineId);
      onOpenWorkout(workout.id);
    } catch {
      setMessage('Não foi possível iniciar o treino.');
    } finally {
      setBusy(false);
    }
  };

  /** Spec §5: só um treino em andamento por vez na UI. Confere no banco, não no dado em tela. */
  const requestStart = async (request: StartRequest) => {
    if (await repos.workouts.getActive()) {
      setPending(request);
      return;
    }
    await start(request);
  };

  const resumeCurrent = async () => {
    setPending(null);
    const active = await repos.workouts.getActive();
    if (active) onOpenWorkout(active.id);
  };

  const discardAndStart = async () => {
    const request = pending;
    setPending(null);
    if (!request) return;
    const active = await repos.workouts.getActive();
    if (active) await discardWorkout(repos, notifier, active.id);
    await start(request);
  };

  const confirmDiscardOther = async () => {
    const workout = discarding;
    setDiscarding(null);
    if (workout) await discardWorkout(repos, notifier, workout.id);
  };

  const data = home.data;
  const active = data?.active ?? null;

  return (
    <ScreenContainer>
      {active ? <ActiveWorkoutBanner workout={active} onResume={() => onOpenWorkout(active.id)} now={now} /> : null}

      <Button label="Iniciar treino vazio" icon="add-circle-outline" onPress={() => void requestStart({ kind: 'empty' })} disabled={busy} fullWidth />
      {message ? <AppText tone="danger">{message}</AppText> : null}

      <View style={styles.sectionHeader}>
        <AppText variant="title">Rotinas</AppText>
        <Button label="Nova rotina" icon="add" variant="ghost" size="sm" onPress={onNewRoutine} />
      </View>

      {data && data.routines.length === 0 ? (
        <EmptyState icon="clipboard-outline" title="Nenhuma rotina ainda" message="Monte uma rotina para iniciar seus treinos com um toque." actionLabel="Criar rotina" onAction={onNewRoutine} />
      ) : null}
      {data?.routines.map((routine) => (
        <RoutineCard
          key={routine.id}
          routine={routine}
          disabled={busy}
          onStart={() => void requestStart({ kind: 'routine', routineId: routine.id })}
          onEdit={() => onEditRoutine(routine.id)}
        />
      ))}

      {data && data.others.length > 0 ? (
        <View style={styles.others}>
          <AppText variant="caption" tone="muted">Treinos não finalizados</AppText>
          {data.others.map((w) => (
            <Card key={w.id}>
              <View style={styles.otherRow}>
                <View style={styles.otherText}>
                  <AppText variant="heading">{w.name || 'Treino'}</AppText>
                  <AppText variant="label" tone="muted">Iniciado em {startedLabel(w.startedAt)}</AppText>
                </View>
                <Button label="Abrir" size="sm" variant="secondary" accessibilityLabel={`Abrir ${w.name}`} onPress={() => onOpenWorkout(w.id)} />
                <IconButton icon="trash-outline" color={colors.danger} accessibilityLabel={`Descartar ${w.name}`} onPress={() => setDiscarding(w)} />
              </View>
            </Card>
          ))}
        </View>
      ) : null}

      <ConfirmDialog
        visible={pending !== null}
        title="Você já tem um treino em andamento"
        message="Retome o treino atual ou descarte-o para começar outro."
        confirmLabel="Retomar treino atual"
        onConfirm={() => void resumeCurrent()}
        secondaryLabel="Descartar e iniciar novo"
        onSecondary={() => void discardAndStart()}
        onCancel={() => setPending(null)}
      />
      <ConfirmDialog
        visible={discarding !== null}
        title="Descartar treino?"
        message="Tudo o que foi registrado nele será apagado."
        confirmLabel="Descartar"
        destructive
        onConfirm={() => void confirmDiscardOther()}
        onCancel={() => setDiscarding(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm },
  others: { gap: spacing.sm, marginTop: spacing.md },
  otherRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  otherText: { flex: 1, gap: 2 },
});
```

`app/(app)/(tabs)/index.tsx` (substitua inteiro):

```tsx
import { useRouter } from 'expo-router';
import { WorkoutHome } from '@/features/home/WorkoutHome';

export default function WorkoutTab() {
  const router = useRouter();
  return (
    <WorkoutHome
      onOpenWorkout={(id) => router.push({ pathname: '/workout/[id]', params: { id } })}
      onNewRoutine={() => router.push('/routine/new')}
      onEditRoutine={(id) => router.push({ pathname: '/routine/[id]', params: { id } })}
    />
  );
}
```

O descarte no cartão é um ícone (sem texto), então o único texto "Descartar" na tela é o do diálogo.

Run: `npx jest src/features/home && npx expo customize tsconfig.json && npx tsc --noEmit && npx expo export --platform web` → Expected: PASS, `tsc` limpo, export concluído

- [ ] **Step 4: Commit**

```bash
git add src/features/home "app/(app)/(tabs)/index.tsx"
git commit -m "feat(treino): aba Treino com rotinas, banner do treino em andamento e retomar/descartar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Task 14: Verificação real na web (manual)

**Goal:** Provar no navegador, contra o Supabase e o PowerSync reais, o fluxo completo da academia: rotina com supersérie, treino com placeholders, descanso com aviso, recuperação após recarregar, resumo com recordes e a linha sincronizada no servidor. Registrar o formato real do timestamp sincronizado.

**Files:**
- Modify: `docs/superpowers/plans/notas-para-plano-2.md` (nova seção "Resultado da verificação do Plano 3")

**Acceptance Criteria:**
- [ ] Com `npx expo start --web` no **Chrome ou Opera** (não no navegador embutido), logado: as abas têm ícones e a fonte é a Inter.
- [ ] Criar a rotina "Teste A" com Supino reto (barra) e Barra fixa em supersérie, 2 séries no supino com alvo 60 × 10, descanso do supino 1:30. Ela aparece na aba Treino.
- [ ] Iniciar "Teste A": os placeholders mostram o alvo (60 / 10) nas séries sem histórico. ✓ na 1ª série do supino **não** inicia descanso (supersérie); ✓ na barra fixa inicia. Digitar `82,5` no peso e marcar ✓ grava 82,5.
- [ ] Barra de descanso: −15s e +15s mudam a contagem; Pular fecha. Ao chegar a zero, toca o som; com a permissão do navegador concedida, aparece a notificação "Descanso terminado".
- [ ] Recarregar a página (F5) no meio do treino com descanso correndo: o banner "Treino em andamento" aparece na aba Treino, o treino reabre com as séries concluídas e o descanso continua do ponto certo.
- [ ] Finalizar abre o resumo (duração, volume, séries). Um segundo treino com carga maior no supino mostra "Maior carga", "Maior 1RM estimado" e "Maior volume numa série" no resumo, e o "Anterior" da 1ª série mostra os valores do primeiro treino.
- [ ] Finalizar sem nenhuma série concluída pergunta se quer descartar; iniciar um treino com outro em andamento pergunta "Retomar" ou "Descartar e iniciar novo".
- [ ] No Supabase (Table Editor), a linha do treino em `workouts`, as de `workout_exercises` e `workout_sets` existem; nenhuma tabela `active_session` existe no servidor. O formato de `finished_at` visto no app depois do sync foi registrado nas notas.
- [ ] Android e iOS ficam registrados como pendentes (sem Android SDK nesta máquina; notificação local, vibração e canal só podem ser vistos num build nativo).

**Verify:** As evidências de cada item ficam registradas em `docs/superpowers/plans/notas-para-plano-2.md`, na seção "Resultado da verificação do Plano 3".

**Steps:**

- [ ] **Step 1:** `npx jest && npx tsc --noEmit` (tudo verde) e `npx expo start --web`. Abrir a URL no Chrome/Opera e entrar.
- [ ] **Step 2:** Criar a rotina "Teste A" (critério 2). Editar a rotina, conferir que os dados voltam, salvar de novo.
- [ ] **Step 3:** Iniciar "Teste A" e percorrer os critérios 3 e 4. Na primeira vez que o descanso começa, aceitar a permissão de notificação do navegador.
- [ ] **Step 4:** Com o descanso correndo, recarregar (F5) e conferir o critério 5. Voltar à aba Treino pelo "⌄" e reabrir pelo banner.
- [ ] **Step 5:** Finalizar e conferir o resumo. Iniciar "Teste A" de novo, usar carga maior no supino, finalizar e conferir os recordes e o "Anterior" (critério 6). Conferir o critério 7 com um treino vazio.
- [ ] **Step 6:** No console do navegador (DevTools), conferir o formato sincronizado. O `PowerSyncDatabase` não fica exposto em `window`, então use o próprio app: depois de o rótulo do Perfil mostrar "Sincronizado", recarregue (as linhas passam a vir do sync) e confira no Table Editor do Supabase o valor de `finished_at`. Se precisar do texto cru local, abra temporariamente `src/data/sql/rows.ts`, acrescente `console.log('[ts]', r.finished_at)` em `toWorkout`, recarregue, copie a saída e **desfaça a alteração** (não commitar). Registrar o formato (ex.: `2026-11-28T10:05:00Z` ou `2026-11-28 10:05:00+00`). Se não for UTC, abra uma correção para `tsKey`.
- [ ] **Step 7:** Conferir no Table Editor as linhas de `workouts`, `workout_exercises` e `workout_sets` do treino e que `active_session` não existe no servidor.
- [ ] **Step 8:** Registrar as evidências (o que foi visto em cada critério, prints opcionais, o formato do timestamp e as pendências de Android/iOS) e commitar:

```bash
git add docs/superpowers/plans/notas-para-plano-2.md
git commit -m "docs: verificação real do Plano 3 (treino, descanso, resumo e sync)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

## Cobertura

| Origem | Onde |
|---|---|
| Spec §6.1: Treino — iniciar vazio, rotinas (iniciar, criar, editar, excluir), banner | Tasks 6, 7, 13 |
| Spec §5: um treino em andamento por vez; os outros aparecem como não finalizados | Task 13 (`getActive`, `listUnfinished`, retomar/descartar) |
| Spec §5: iniciar por rotina copia a estrutura | Task 10 (`workoutExercisesFromRoutine`) |
| Spec §5: pré-preenchimento "Anterior" e placeholders (anterior > alvo) | Tasks 8, 10, 12 |
| Spec §6.2: colunas Série \| Anterior \| campos \| RPE \| ✓; tipo de série tocando no número | Tasks 2, 8, 12 |
| Spec §6.2: ✓ com campos vazios aceita o placeholder; sem valor, destaca o campo | Tasks 8, 10, 12 |
| Spec §6.2: adicionar/remover séries e exercícios, reordenar exercícios, superséries | Tasks 6, 8, 10, 12 (reordenar séries: fora, ver Decisões) |
| Spec §6.2: estado salvo a cada alteração; spec §10: recuperação de crash | Tasks 0 (`useLiveQuery`), 10, 12, 14 |
| Spec §6.3: Finalizar com resumo (duração, volume, recordes); sem série concluída pergunta se descarta | Tasks 8, 10, 11, 12 |
| Spec §5: métricas e recordes por `tracking_type`, sem aquecimento | Task 11 (`computeRecords`, `newRecords`) |
| Spec §6: exclusões de treino e rotina pedem confirmação | Tasks 3 (`ConfirmDialog`), 7, 12, 13 |
| Spec §6: web centralizada (máx. 720px) e abas na lateral em telas largas | Tasks 3 (`ScreenContainer`), 4 |
| Spec §7: Dark atlético, Inter, números tabulares, cantos 16/8 | Tasks 3, 4 |
| Spec §8: regra de descanso na supersérie (grupos irregulares) | Task 10 (`restAfterCompletion`) |
| Spec §8: `rest_ends_at` em `active_session` local-only; tempo = fim − agora | Tasks 1, 10, 12 |
| Spec §8: notificação local com som/vibração; −15/+15 reagendam; Pular cancela | Tasks 9, 10, 12 |
| Spec §8/§12: web com som + notificação do navegador; atraso em segundo plano aceito | Task 9 |
| Spec §10: validação no domínio, erro inline no campo | Tasks 2, 8, 12 |
| Spec §11.3: testes de componente (RNTL) do Treino Ativo | Tasks 0, 12 (e 5, 7, 11, 13) |
| Notas: ids com `expo-crypto` no app, `newId` do domínio como fallback | Task 0 |
| Notas: alvos da rotina congelados em memória no início do treino | Tasks 8, 10 |
| Notas: conferir o formato real do timestamp sincronizado | Task 14 |

**Fica para o Plano 4:** telas do Histórico (lista, detalhe, editar, excluir, salvar como rotina), aba Exercícios (busca, filtros por equipamento, personalizados, detalhe com gráfico e recordes), edição de treinos finalizados, Perfil (kg/lb e descanso padrão), checklist E2E nos três alvos e a verificação Android/iOS das notificações. Até lá, treinos não finalizados de outros aparelhos aparecem na aba Treino.
