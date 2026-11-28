# App de Treinos — Plano 2: Dados e sync

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-extended-cc:subagent-driven-development (recommended) or superpowers-extended-cc:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ligar o app a dados reais. O plano entrega:
- o adaptador SQL que implementa os repositórios e passa nas mesmas suítes de contrato da versão em memória;
- o schema local do PowerSync;
- o conector de upload para o Supabase, com tratamento de erros;
- login por email e senha;
- o indicador de sincronização;
- uma aba Perfil mínima que prova o sync de ponta a ponta.

**Architecture:**
- **Uma porta `SqlDb`** (execute/getAll/getOptional/writeTransaction/onChange) separa o adaptador do PowerSync. Em produção, ela é implementada sobre o `PowerSyncDatabase`. Nos testes, sobre o `node:sqlite` embutido no Node.
- **Por que não `@powersync/node`:** ele exige `@powersync/common` 2.x, e o app está fixado em 1.x (ver `docs/spike-powersync.md`).
- **Um schema único** (`schema-def.ts`) gera tanto as tabelas de teste quanto o `Schema` do PowerSync, então os dois não divergem.
- **O conector de upload é uma função pura** (`uploadOperations`) sobre uma interface `UploadTarget`. Isso deixa testável a classificação de erros transitórios e permanentes (spec §10).

**Tech Stack:** Expo SDK 58, TypeScript, PowerSync 1.x (`@powersync/common`, `/web`, `/react-native`), `node:sqlite` (testes), `@supabase/supabase-js` v2, `@react-native-async-storage/async-storage`, Jest.

**Spec:** `docs/superpowers/specs/2026-11-28-app-treinos-design.md`. **Notas herdadas:** `docs/superpowers/plans/notas-para-plano-2.md`.

---

## Contexto para quem executa

- **Plano 1 concluído:** o domínio (`src/domain`), as interfaces e os contratos dos repositórios (`src/data/repositories`), a implementação em memória (`src/data/memory`) e o Supabase (`supabase/`).
- **Interfaces e convenções:** estão em `src/data/repositories/types.ts`. **Leia o cabeçalho inteiro antes de começar.**
  - Timestamps canônicos `toISOString()`.
  - Desempate por id binário.
  - Patches: `undefined` mantém, `null` limpa, chaves fora da whitelist são ignoradas.
  - Ids desconhecidos: comportamento definido lá.
  - Isolamento por `userId`.
- **Contratos:** as suítes de `src/data/repositories/contract/*.ts` são a especificação executável. O adaptador SQL tem de passar em **todas** sem que nenhuma delas seja alterada.
- **Formato dos dados sincronizados:** o PowerSync guarda as linhas vindas do Postgres como texto e expõe cada tabela como view, com cast pelo tipo declarado no schema do cliente.
  - `timestamptz` chega como texto no formato do Postgres (ex.: `2026-11-26 10:00:00Z`, `2026-11-26 10:00:00.123456+00`).
  - `text[]` chega como JSON em texto.
  - As views do PowerSync **não** têm FKs nem cascata e aceitam apenas `INSERT`, `UPDATE` e `DELETE` simples (sem `INSERT OR REPLACE`, sem `ON CONFLICT`).
- **Não escreva `created_at`/`updated_at` localmente.** Eles ficam fora do schema do cliente e o servidor preenche os dois.
- **Ambiente:** Windows sem Docker e sem Android SDK. Tudo que for testável em Node é testado. A verificação real fica na Task 8, que é manual.

## Estrutura de arquivos

```
src/data/sql/schema-def.ts            Definição única das tabelas locais (colunas e tipos) e índices
src/data/sql/types.ts                 Porta SqlDb / SqlExecutor
src/data/sql/timestamps.ts            Normalização de timestamps e expressão SQL de ordenação
src/data/sql/rows.ts                  Tipos de linha e mapeamento linha ↔ domínio
src/data/sql/errors.ts                notFound
src/data/sql/patch.ts                 UPDATE a partir de patch com whitelist
src/data/sql/exercises.ts             ExerciseRepo SQL
src/data/sql/routines.ts              RoutineRepo SQL
src/data/sql/workouts.ts              WorkoutRepo SQL
src/data/sql/stats.ts                 StatsRepo SQL
src/data/sql/profile.ts               ProfileRepo SQL
src/data/sql/index.ts                 createSqlRepos()
src/data/sql/testing/node-sqlite.ts   SqlDb sobre node:sqlite + seed (só testes)
src/data/memory/profile.ts            ProfileRepo em memória
src/data/repositories/contract/profile-contract.ts
src/data/powersync/schema.ts          Schema do PowerSync gerado de schema-def
src/data/powersync/powersync-sql-db.ts SqlDb sobre PowerSyncDatabase
src/data/powersync/upload.ts          uploadOperations, isPermanentError, toServerRow (puros)
src/data/powersync/connector.ts       SupabaseConnector (PowerSyncBackendConnector)
src/data/powersync/sync-label.ts      Rótulo do indicador de sync (puro)
src/data/DataProvider.tsx             Abre o banco, conecta, expõe repos e status
src/services/env.ts                   Variáveis EXPO_PUBLIC_*
src/services/supabase.ts              Cliente Supabase
src/services/auth.ts                  signIn/signUp/signOut + mensagens de erro
src/services/SessionProvider.tsx      Sessão atual (contexto React)
app/sign-in.tsx                       Tela de login
app/_layout.tsx                       Guarda de rota por sessão
app/(tabs)/profile.tsx                Perfil mínimo (sync, catálogo, nome, sair)
.env.example                          Modelo das variáveis
```

Apagados: `app/spike.tsx`, `src/data/powersync/spike-schema.ts`.

---

### Task 0: Porta SqlDb, schema local, timestamps e driver de teste

**Goal:** Criar a porta `SqlDb`, a definição única do schema local, a normalização de timestamps e um `SqlDb` sobre `node:sqlite` para os testes.

**Files:**
- Create: `src/data/sql/types.ts`, `src/data/sql/schema-def.ts`, `src/data/sql/timestamps.ts`, `src/data/sql/testing/node-sqlite.ts`
- Test: `src/data/sql/__tests__/timestamps.test.ts`, `src/data/sql/__tests__/node-sqlite.test.ts`

**Acceptance Criteria:**
- [ ] `toCanonicalIso` converte `2026-11-26 10:00:00Z`, `2026-11-26 10:00:00+00`, `2026-11-26 10:00:00.123456+00:00` e `2026-11-26T10:00:00.500Z` para a forma `toISOString()`. Entrada inválida lança.
- [ ] `tsKey(col)` ordena corretamente misturando formato local e formato Postgres, e instantes iguais em formatos diferentes empatam.
- [ ] `createNodeSqliteDb()` cria todas as tabelas de `TABLES` (com `id TEXT PRIMARY KEY`) e os índices. `writeTransaction` faz rollback se der erro. `onChange` notifica, de forma assíncrona, depois de uma escrita fora de transação ou do commit de uma transação, e não notifica depois do cancelamento.

**Verify:** `npx jest src/data/sql` → todos passam; `npx tsc --noEmit` limpo

**Steps:**

- [ ] **Step 1: Porta e schema**

`src/data/sql/types.ts`:

```ts
export type SqlParam = string | number | null;

export interface SqlExecutor {
  execute(sql: string, params?: SqlParam[]): Promise<void>;
  getAll<T>(sql: string, params?: SqlParam[]): Promise<T[]>;
  getOptional<T>(sql: string, params?: SqlParam[]): Promise<T | null>;
}

/** Banco SQLite visto pelo adaptador. Produção: PowerSync. Testes: node:sqlite. */
export interface SqlDb extends SqlExecutor {
  /** Executa `fn` numa transação de escrita; rollback se `fn` rejeitar. */
  writeTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T>;
  /** Chama `listener` (assincronamente) após escritas confirmadas. Devolve o cancelamento. */
  onChange(listener: () => void): () => void;
}
```

`src/data/sql/schema-def.ts`:

```ts
/**
 * Fonte única do schema local. Gera as tabelas de teste (node:sqlite) e o Schema do PowerSync.
 * `id` (TEXT, chave) é implícito em toda tabela. created_at/updated_at ficam de fora de propósito:
 * o servidor os preenche, e o cliente nunca os envia.
 */
export type ColumnType = 'text' | 'integer' | 'real';
export type TableDef = Record<string, ColumnType>;

export const TABLES = {
  profiles: { display_name: 'text', unit_system: 'text', default_rest_seconds: 'integer' },
  exercises: {
    user_id: 'text', name: 'text', tracking_type: 'text', primary_muscle: 'text',
    secondary_muscles: 'text', equipment: 'text', archived_at: 'text',
  },
  routines: { user_id: 'text', name: 'text', notes: 'text', position: 'integer' },
  routine_exercises: {
    user_id: 'text', routine_id: 'text', exercise_id: 'text', position: 'integer',
    superset_group: 'integer', rest_seconds: 'integer', notes: 'text',
  },
  routine_sets: {
    user_id: 'text', routine_exercise_id: 'text', position: 'integer', set_type: 'text',
    target_weight_kg: 'real', target_reps: 'integer', target_duration_s: 'integer', target_distance_m: 'real',
  },
  workouts: {
    user_id: 'text', routine_id: 'text', name: 'text', notes: 'text', started_at: 'text', finished_at: 'text',
  },
  workout_exercises: {
    user_id: 'text', workout_id: 'text', exercise_id: 'text', position: 'integer',
    superset_group: 'integer', rest_seconds: 'integer', notes: 'text',
  },
  workout_sets: {
    user_id: 'text', workout_exercise_id: 'text', position: 'integer', set_type: 'text',
    weight_kg: 'real', reps: 'integer', duration_s: 'integer', distance_m: 'real', rpe: 'real', completed_at: 'text',
  },
} as const satisfies Record<string, TableDef>;

export type TableName = keyof typeof TABLES;

/** Índices locais (as consultas do app rodam no SQLite do aparelho). */
export const INDEXES: Partial<Record<TableName, Record<string, string[]>>> = {
  exercises: { by_user: ['user_id'] },
  routines: { by_user: ['user_id'] },
  routine_exercises: { by_routine: ['routine_id'] },
  routine_sets: { by_routine_exercise: ['routine_exercise_id'] },
  workouts: { by_user: ['user_id'], by_started: ['started_at'], by_finished: ['finished_at'] },
  workout_exercises: { by_workout: ['workout_id'], by_exercise: ['exercise_id'] },
  workout_sets: { by_workout_exercise: ['workout_exercise_id'] },
};
```

- [ ] **Step 2: Testes de timestamps (falham)**

`src/data/sql/__tests__/timestamps.test.ts`:

```ts
/** @jest-environment node */
import { DatabaseSync } from 'node:sqlite';
import { toCanonicalIso, toCanonicalIsoOrNull, tsKey } from '@/data/sql/timestamps';

describe('toCanonicalIso', () => {
  it('normaliza formatos locais e do Postgres', () => {
    expect(toCanonicalIso('2026-11-26T10:00:00.500Z')).toBe('2026-11-26T10:00:00.500Z');
    expect(toCanonicalIso('2026-11-26 10:00:00Z')).toBe('2026-11-26T10:00:00.000Z');
    expect(toCanonicalIso('2026-11-26 10:00:00+00')).toBe('2026-11-26T10:00:00.000Z');
    expect(toCanonicalIso('2026-11-26 10:00:00.123456+00:00')).toBe('2026-11-26T10:00:00.123Z');
    expect(toCanonicalIso('2026-11-26 07:00:00-03')).toBe('2026-11-26T10:00:00.000Z');
  });

  it('rejeita entrada inválida', () => {
    expect(() => toCanonicalIso('ontem')).toThrow();
  });

  it('OrNull preserva null', () => {
    expect(toCanonicalIsoOrNull(null)).toBeNull();
    expect(toCanonicalIsoOrNull('2026-11-26 10:00:00Z')).toBe('2026-11-26T10:00:00.000Z');
  });
});

describe('tsKey', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE t (id TEXT, ts TEXT)');
  const insert = db.prepare('INSERT INTO t (id, ts) VALUES (?, ?)');
  insert.run('a', '2026-11-26T10:00:00.500Z');
  insert.run('b', '2026-11-26 10:00:00Z');
  insert.run('c', '2026-11-26 10:00:00.5+00');
  insert.run('d', '2026-11-25T23:59:59.999Z');
  insert.run('e', '2026-11-26 10:00:01+00:00');

  it('ordena pelo instante, misturando formatos', () => {
    const rows = db.prepare(`SELECT id FROM t ORDER BY ${tsKey('ts')}, id`).all() as { id: string }[];
    expect(rows.map((r) => r.id)).toEqual(['d', 'b', 'a', 'c', 'e']);
  });

  it('instantes iguais em formatos diferentes empatam', () => {
    const row = db.prepare(`SELECT COUNT(*) AS n FROM t x JOIN t y ON ${tsKey('x.ts')} = ${tsKey('y.ts')} WHERE x.id = 'a' AND y.id = 'c'`).get() as { n: number };
    expect(row.n).toBe(1);
  });
});
```

Run: `npx jest src/data/sql` → Expected: FAIL (módulo não existe)

- [ ] **Step 3: Implementar timestamps**

`src/data/sql/timestamps.ts`:

```ts
const PATTERN = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}(?::?\d{2})?)?$/;

/** Converte um timestamp do SQLite (escrito localmente ou sincronizado do Postgres) para `toISOString()`. */
export function toCanonicalIso(value: string): string {
  const m = PATTERN.exec(value.trim());
  if (!m) throw new Error(`Timestamp inválido: ${value}`);
  const ms = (m[3] ?? '').padEnd(3, '0').slice(0, 3);
  let zone = m[4] ?? 'Z';
  if (zone !== 'Z') {
    const digits = zone.slice(1).replace(':', '');
    zone = `${zone[0]}${digits.slice(0, 2)}:${(digits.slice(2) || '00').padEnd(2, '0')}`;
  }
  const date = new Date(`${m[1]}T${m[2]}.${ms}${zone}`);
  if (Number.isNaN(date.getTime())) throw new Error(`Timestamp inválido: ${value}`);
  return date.toISOString();
}

export function toCanonicalIsoOrNull(value: string | null): string | null {
  return value === null ? null : toCanonicalIso(value);
}

/**
 * Expressão SQL (número em dias julianos) que ordena e compara timestamps UTC em qualquer formato
 * aceito por `toCanonicalIso`: separador 'T' ou espaço, fração opcional, sufixo Z/+00/+00:00.
 * Pressupõe UTC: o app escreve com toISOString() e o PowerSync entrega timestamptz em UTC.
 * Use sempre `tsKey` dos dois lados de uma comparação (inclusive para parâmetros, via CTE),
 * para que instantes iguais produzam exatamente o mesmo número.
 */
export function tsKey(expr: string): string {
  return `(julianday(substr(replace(${expr}, ' ', 'T'), 1, 19)) + (CASE WHEN substr(${expr}, 20, 1) = '.' THEN CAST(substr(${expr}, 20, 4) AS REAL) ELSE 0 END) / 86400.0)`;
}
```

Para o caso `-03` de `toCanonicalIso`: a conversão em JS respeita o fuso, mas `tsKey` pressupõe UTC. Isso está documentado e é aceito. O que o PowerSync entrega para `timestamptz` vem em UTC, e isso é conferido na Task 8.

Run: `npx jest src/data/sql/__tests__/timestamps.test.ts` → Expected: PASS

- [ ] **Step 4: Testes do driver node:sqlite (falham)**

`src/data/sql/__tests__/node-sqlite.test.ts`:

```ts
/** @jest-environment node */
import { TABLES } from '@/data/sql/schema-def';
import { createNodeSqliteDb } from '@/data/sql/testing/node-sqlite';

const tick = () => new Promise((r) => setTimeout(r, 10));

describe('createNodeSqliteDb', () => {
  it('cria todas as tabelas do schema', async () => {
    const db = createNodeSqliteDb();
    const rows = await db.getAll<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    expect(rows.map((r) => r.name)).toEqual(Object.keys(TABLES).sort());
  });

  it('executa, consulta e devolve objetos simples', async () => {
    const db = createNodeSqliteDb();
    await db.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', ['r1', 'u', 'Push', '', 0]);
    expect(await db.getOptional('SELECT id, name FROM routines WHERE id = ?', ['r1'])).toEqual({ id: 'r1', name: 'Push' });
    expect(await db.getOptional('SELECT id FROM routines WHERE id = ?', ['x'])).toBeNull();
  });

  it('faz rollback quando a transação falha', async () => {
    const db = createNodeSqliteDb();
    await expect(
      db.writeTransaction(async (tx) => {
        await tx.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', ['r1', 'u', 'Push', '', 0]);
        throw new Error('falhou');
      }),
    ).rejects.toThrow('falhou');
    expect(await db.getAll('SELECT id FROM routines')).toEqual([]);
  });

  it('notifica depois de escritas e para após cancelar', async () => {
    const db = createNodeSqliteDb();
    let calls = 0;
    const off = db.onChange(() => calls++);
    await db.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', ['r1', 'u', 'A', '', 0]);
    await tick();
    expect(calls).toBe(1);
    await db.writeTransaction(async (tx) => {
      await tx.execute('UPDATE routines SET name = ? WHERE id = ?', ['B', 'r1']);
      await tx.execute('UPDATE routines SET name = ? WHERE id = ?', ['C', 'r1']);
    });
    await tick();
    expect(calls).toBe(2);
    await db.getAll('SELECT * FROM routines');
    await tick();
    expect(calls).toBe(2);
    off();
    await db.execute('DELETE FROM routines');
    await tick();
    expect(calls).toBe(2);
  });
});
```

Run: `npx jest src/data/sql` → Expected: FAIL no node-sqlite

- [ ] **Step 5: Implementar o driver**

`src/data/sql/testing/node-sqlite.ts`:

```ts
// Só para testes em Node (`/** @jest-environment node */`). Nunca importar no app.
import { DatabaseSync } from 'node:sqlite';
import type { Exercise } from '@/domain/types';
import { INDEXES, TABLES } from '../schema-def';
import type { SqlDb, SqlExecutor, SqlParam } from '../types';

export function createNodeSqliteDb(): SqlDb {
  const db = new DatabaseSync(':memory:');
  for (const [table, columns] of Object.entries(TABLES)) {
    const cols = Object.entries(columns).map(([name, type]) => `${name} ${type.toUpperCase()}`);
    db.exec(`CREATE TABLE ${table} (id TEXT PRIMARY KEY NOT NULL, ${cols.join(', ')})`);
  }
  for (const [table, indexes] of Object.entries(INDEXES)) {
    for (const [name, cols] of Object.entries(indexes ?? {})) {
      db.exec(`CREATE INDEX ${table}_${name} ON ${table} (${cols.join(', ')})`);
    }
  }

  const listeners = new Set<() => void>();
  let inTransaction = false;
  let dirty = false;

  const notify = () => {
    if (!dirty) return;
    dirty = false;
    const snapshot = [...listeners];
    queueMicrotask(() => snapshot.forEach((listener) => listeners.has(listener) && listener()));
  };

  const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

  const executor: SqlExecutor = {
    async execute(sql, params: SqlParam[] = []) {
      db.prepare(sql).run(...params);
      if (!/^\s*select/i.test(sql)) dirty = true;
      if (!inTransaction) notify();
    },
    async getAll<T>(sql: string, params: SqlParam[] = []) {
      return db.prepare(sql).all(...params).map((row) => plain<T>(row));
    },
    async getOptional<T>(sql: string, params: SqlParam[] = []) {
      const row = db.prepare(sql).get(...params);
      return row === undefined ? null : plain<T>(row);
    },
  };

  let queue: Promise<unknown> = Promise.resolve();

  return {
    ...executor,
    writeTransaction<T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> {
      const run = async () => {
        db.exec('BEGIN');
        inTransaction = true;
        try {
          const result = await fn(executor);
          db.exec('COMMIT');
          inTransaction = false;
          notify();
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          inTransaction = false;
          dirty = false;
          throw error;
        }
      };
      const next = queue.then(run, run);
      queue = next.catch(() => undefined);
      return next;
    },
    onChange(listener) {
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
  };
}

/** Insere exercícios como se tivessem vindo do sync (catálogo global e de outros usuários). */
export async function seedExercises(db: SqlDb, exercises: Exercise[]): Promise<void> {
  for (const e of exercises) {
    await db.execute(
      'INSERT INTO exercises (id, user_id, name, tracking_type, primary_muscle, secondary_muscles, equipment, archived_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [e.id, e.userId, e.name, e.trackingType, e.primaryMuscle, JSON.stringify(e.secondaryMuscles), e.equipment, e.archivedAt],
    );
  }
}
```

Os testes que usam `seedExercises` criam o banco, fazem o seed e só depois assinam `onChange`. Por isso as notificações do seed não interferem nos contratos.

Run: `npx jest src/data/sql && npx tsc --noEmit` → Expected: PASS. Se o `tsc` reclamar de `node:sqlite`, confira se `@types/node` está instalado e se cobre o módulo (`npm ls @types/node`). Se não cobrir, instale com `npx expo install @types/node -- --save-dev`.

- [ ] **Step 6: Commit**

```bash
git add src/data/sql
git commit -m "feat(data): porta SqlDb, schema local, timestamps e driver node:sqlite"
```

---

### Task 1: Adaptador SQL — exercícios e rotinas

**Goal:** Implementar `ExerciseRepo` e `RoutineRepo` sobre `SqlDb`, passando na suíte `describeCatalogContract` sem alterá-la.

**Files:**
- Create: `src/data/sql/rows.ts`, `src/data/sql/errors.ts`, `src/data/sql/exercises.ts`, `src/data/sql/routines.ts`, `src/data/sql/index.ts`
- Test: `src/data/sql/__tests__/catalog.test.ts`

**Acceptance Criteria:**
- [ ] `describeCatalogContract('sql', …)` passa por inteiro.
- [ ] `secondary_muscles` é gravado como JSON. Na leitura, aceita tanto JSON quanto literal de array do Postgres (`{a,b}`).
- [ ] Nenhum `INSERT OR REPLACE` nem `ON CONFLICT` (as views do PowerSync não suportam).

**Verify:** `npx jest src/data/sql src/data/memory && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Teste (falha)**

`src/data/sql/__tests__/catalog.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeCatalogContract } from '@/data/repositories/contract/catalog-contract';

describeCatalogContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});
```

Run: `npx jest src/data/sql/__tests__/catalog.test.ts` → Expected: FAIL (módulo não existe)

- [ ] **Step 2: Linhas, mapeamento e erros**

`src/data/sql/errors.ts`:

```ts
export function notFound(kind: string, id: string): Error {
  return new Error(`${kind} não encontrado: ${id}`);
}
```

`src/data/sql/rows.ts`:

```ts
import type {
  Exercise, RoutineSet, SetType, TrackingType, Workout, WorkoutExercise, WorkoutSet,
} from '@/domain/types';
import { toCanonicalIso, toCanonicalIsoOrNull } from './timestamps';

export interface ExerciseRow {
  id: string; user_id: string | null; name: string; tracking_type: string; primary_muscle: string;
  secondary_muscles: string | null; equipment: string; archived_at: string | null;
}
export interface RoutineRow { id: string; name: string; notes: string | null; position: number }
export interface RoutineExerciseRow {
  id: string; routine_id: string; exercise_id: string; position: number;
  superset_group: number | null; rest_seconds: number | null; notes: string | null;
}
export interface RoutineSetRow {
  id: string; routine_exercise_id: string; position: number; set_type: string;
  target_weight_kg: number | null; target_reps: number | null; target_duration_s: number | null; target_distance_m: number | null;
}
export interface WorkoutRow {
  id: string; routine_id: string | null; name: string | null; notes: string | null; started_at: string; finished_at: string | null;
}
export interface WorkoutExerciseRow {
  id: string; workout_id: string; exercise_id: string; position: number;
  superset_group: number | null; rest_seconds: number | null; notes: string | null;
}
export interface WorkoutSetRow {
  id: string; workout_exercise_id: string; position: number; set_type: string;
  weight_kg: number | null; reps: number | null; duration_s: number | null; distance_m: number | null;
  rpe: number | null; completed_at: string | null;
}

/** JSON (gravado pelo app) ou literal de array do Postgres `{a,b}` (por garantia). */
export function parseList(value: string | null): string[] {
  if (value === null || value === '') return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    const parsed: unknown = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  }
  if (trimmed.startsWith('{')) {
    const inner = trimmed.slice(1, -1);
    return inner === '' ? [] : inner.split(',').map((s) => s.replace(/^"|"$/g, ''));
  }
  return [];
}

export const toExercise = (r: ExerciseRow): Exercise => ({
  id: r.id,
  userId: r.user_id,
  name: r.name,
  trackingType: r.tracking_type as TrackingType,
  primaryMuscle: r.primary_muscle,
  secondaryMuscles: parseList(r.secondary_muscles),
  equipment: r.equipment,
  archivedAt: toCanonicalIsoOrNull(r.archived_at),
});

export const toRoutineSet = (r: RoutineSetRow): RoutineSet => ({
  id: r.id,
  position: r.position,
  setType: r.set_type as SetType,
  targetWeightKg: r.target_weight_kg,
  targetReps: r.target_reps,
  targetDurationS: r.target_duration_s,
  targetDistanceM: r.target_distance_m,
});

export const toWorkout = (r: WorkoutRow): Workout => ({
  id: r.id,
  routineId: r.routine_id,
  name: r.name ?? '',
  notes: r.notes ?? '',
  startedAt: toCanonicalIso(r.started_at),
  finishedAt: toCanonicalIsoOrNull(r.finished_at),
});

export const toWorkoutSet = (r: WorkoutSetRow): WorkoutSet => ({
  id: r.id,
  workoutExerciseId: r.workout_exercise_id,
  position: r.position,
  setType: r.set_type as SetType,
  weightKg: r.weight_kg,
  reps: r.reps,
  durationS: r.duration_s,
  distanceM: r.distance_m,
  rpe: r.rpe,
  completedAt: toCanonicalIsoOrNull(r.completed_at),
});

export const toWorkoutExercise = (r: WorkoutExerciseRow, sets: WorkoutSet[]): WorkoutExercise => ({
  id: r.id,
  workoutId: r.workout_id,
  exerciseId: r.exercise_id,
  position: r.position,
  supersetGroup: r.superset_group,
  restSeconds: r.rest_seconds,
  notes: r.notes ?? '',
  sets,
});

/** Placeholders `?, ?, ?` para listas em `IN (...)`. */
export const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');
```

- [ ] **Step 3: ExerciseRepo SQL**

`src/data/sql/exercises.ts`:

```ts
import { normalizeSearch } from '@/domain/text';
import type { Exercise } from '@/domain/types';
import type { ExerciseFilter, ExerciseRepo, NewExercise } from '../repositories/types';
import { notFound } from './errors';
import { toExercise, type ExerciseRow } from './rows';
import type { SqlDb, SqlParam } from './types';

const collator = new Intl.Collator('pt-BR');
const COLUMNS = 'id, user_id, name, tracking_type, primary_muscle, secondary_muscles, equipment, archived_at';

export function sqlExerciseRepo(db: SqlDb, userId: string, newId: () => string): ExerciseRepo {
  const visible = '(user_id IS NULL OR user_id = ?)';

  return {
    async list(filter: ExerciseFilter = {}) {
      const where = [visible];
      const params: SqlParam[] = [userId];
      if (!filter.includeArchived) where.push('archived_at IS NULL');
      if (filter.primaryMuscle) {
        where.push('primary_muscle = ?');
        params.push(filter.primaryMuscle);
      }
      if (filter.equipment) {
        where.push('equipment = ?');
        params.push(filter.equipment);
      }
      const rows = await db.getAll<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE ${where.join(' AND ')}`, params);
      const query = filter.query ? normalizeSearch(filter.query) : '';
      return rows
        .map(toExercise)
        .filter((e) => !query || normalizeSearch(e.name).includes(query))
        .sort((a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    },

    async get(id) {
      const row = await db.getOptional<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE id = ? AND ${visible}`, [id, userId]);
      return row ? toExercise(row) : null;
    },

    async create(input: NewExercise) {
      const exercise: Exercise = {
        id: newId(),
        userId,
        name: input.name,
        trackingType: input.trackingType,
        primaryMuscle: input.primaryMuscle,
        secondaryMuscles: [...input.secondaryMuscles],
        equipment: input.equipment,
        archivedAt: null,
      };
      await db.execute(
        `INSERT INTO exercises (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [exercise.id, userId, exercise.name, exercise.trackingType, exercise.primaryMuscle, JSON.stringify(exercise.secondaryMuscles), exercise.equipment, null],
      );
      return exercise;
    },

    async archive(id) {
      const row = await db.getOptional<ExerciseRow>(`SELECT ${COLUMNS} FROM exercises WHERE id = ? AND ${visible}`, [id, userId]);
      if (!row) throw notFound('Exercício', id);
      if (row.user_id === null) throw new Error('Exercícios do catálogo não podem ser arquivados');
      await db.execute('UPDATE exercises SET archived_at = ? WHERE id = ? AND user_id = ?', [new Date().toISOString(), id, userId]);
    },
  };
}
```

`archive` usa `new Date()`, enquanto a versão em memória usa o relógio injetado. Os contratos só verificam que o valor deixa de ser nulo, então isso basta. Se um contrato exigir o relógio, passe `now` como em `createSqlRepos`.

- [ ] **Step 4: RoutineRepo SQL**

`src/data/sql/routines.ts`:

```ts
import type { RoutineDetail } from '@/domain/types';
import type { RoutineRepo } from '../repositories/types';
import { placeholders, toRoutineSet, type RoutineExerciseRow, type RoutineRow, type RoutineSetRow } from './rows';
import type { SqlDb, SqlExecutor } from './types';

async function deleteChildren(tx: SqlExecutor, routineId: string, userId: string) {
  await tx.execute(
    'DELETE FROM routine_sets WHERE user_id = ? AND routine_exercise_id IN (SELECT id FROM routine_exercises WHERE routine_id = ? AND user_id = ?)',
    [userId, routineId, userId],
  );
  await tx.execute('DELETE FROM routine_exercises WHERE routine_id = ? AND user_id = ?', [routineId, userId]);
}

export function sqlRoutineRepo(db: SqlDb, userId: string): RoutineRepo {
  return {
    async list() {
      const rows = await db.getAll<RoutineRow>('SELECT id, name, notes, position FROM routines WHERE user_id = ? ORDER BY position, id', [userId]);
      return rows.map((r) => ({ id: r.id, name: r.name, notes: r.notes ?? '', position: r.position }));
    },

    async get(id) {
      const r = await db.getOptional<RoutineRow>('SELECT id, name, notes, position FROM routines WHERE id = ? AND user_id = ?', [id, userId]);
      if (!r) return null;
      const exercises = await db.getAll<RoutineExerciseRow>(
        'SELECT id, routine_id, exercise_id, position, superset_group, rest_seconds, notes FROM routine_exercises WHERE routine_id = ? AND user_id = ? ORDER BY position, id',
        [id, userId],
      );
      const ids = exercises.map((e) => e.id);
      const sets = ids.length === 0 ? [] : await db.getAll<RoutineSetRow>(
        `SELECT id, routine_exercise_id, position, set_type, target_weight_kg, target_reps, target_duration_s, target_distance_m FROM routine_sets WHERE routine_exercise_id IN (${placeholders(ids.length)}) ORDER BY position, id`,
        ids,
      );
      return {
        id: r.id,
        name: r.name,
        notes: r.notes ?? '',
        position: r.position,
        exercises: exercises.map((e) => ({
          id: e.id,
          exerciseId: e.exercise_id,
          position: e.position,
          supersetGroup: e.superset_group,
          restSeconds: e.rest_seconds,
          notes: e.notes ?? '',
          sets: sets.filter((s) => s.routine_exercise_id === e.id).map(toRoutineSet),
        })),
      };
    },

    async save(detail: RoutineDetail) {
      await db.writeTransaction(async (tx) => {
        const existing = await tx.getOptional<{ id: string }>('SELECT id FROM routines WHERE id = ? AND user_id = ?', [detail.id, userId]);
        if (existing) {
          await tx.execute('UPDATE routines SET name = ?, notes = ?, position = ? WHERE id = ? AND user_id = ?', [detail.name, detail.notes, detail.position, detail.id, userId]);
          await deleteChildren(tx, detail.id, userId);
        } else {
          await tx.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', [detail.id, userId, detail.name, detail.notes, detail.position]);
        }
        for (const e of detail.exercises) {
          await tx.execute(
            'INSERT INTO routine_exercises (id, user_id, routine_id, exercise_id, position, superset_group, rest_seconds, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [e.id, userId, detail.id, e.exerciseId, e.position, e.supersetGroup, e.restSeconds, e.notes],
          );
          for (const s of e.sets) {
            await tx.execute(
              'INSERT INTO routine_sets (id, user_id, routine_exercise_id, position, set_type, target_weight_kg, target_reps, target_duration_s, target_distance_m) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
              [s.id, userId, e.id, s.position, s.setType, s.targetWeightKg, s.targetReps, s.targetDurationS, s.targetDistanceM],
            );
          }
        }
      });
    },

    async delete(id) {
      await db.writeTransaction(async (tx) => {
        await deleteChildren(tx, id, userId);
        await tx.execute('DELETE FROM routines WHERE id = ? AND user_id = ?', [id, userId]);
      });
    },
  };
}
```

- [ ] **Step 5: Factory provisória**

`src/data/sql/index.ts` (provisório, completado na Task 2):

```ts
import { newId as defaultNewId } from '@/domain/id';
import type { Repos } from '../repositories/types';
import { sqlExerciseRepo } from './exercises';
import { sqlRoutineRepo } from './routines';
import type { SqlDb } from './types';

export interface SqlReposOptions {
  db: SqlDb;
  userId: string;
  newId?: () => string;
  now?: () => Date;
}

export function createSqlRepos(opts: SqlReposOptions): Repos {
  const newId = opts.newId ?? defaultNewId;
  return {
    exercises: sqlExerciseRepo(opts.db, opts.userId, newId),
    routines: sqlRoutineRepo(opts.db, opts.userId),
    workouts: undefined as unknown as Repos['workouts'], // Task 2
    stats: undefined as unknown as Repos['stats'], // Task 2
    subscribe: (listener) => opts.db.onChange(listener),
  };
}
```

Se `Repos` já tiver o campo `profile` (Task 3 ainda não feita), ignore. Este plano adiciona `profile` só na Task 3.

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/data/sql
git commit -m "feat(data): adaptador SQL de exercícios e rotinas passando no contrato"
```

---

### Task 2: Adaptador SQL — treinos, estatísticas e assinatura

**Goal:** Implementar `WorkoutRepo` e `StatsRepo` sobre `SqlDb`, passando nas suítes `describeWorkoutContract`, `describeStatsContract` e `describeChangesContract`, e comprovar a ordenação com timestamps no formato do Postgres.

**Files:**
- Create: `src/data/sql/patch.ts`, `src/data/sql/workouts.ts`, `src/data/sql/stats.ts`
- Modify: `src/data/sql/index.ts` (substituir inteiro)
- Test: `src/data/sql/__tests__/workouts.test.ts`, `src/data/sql/__tests__/synced-format.test.ts`

**Acceptance Criteria:**
- [ ] As suítes workout, stats e changes passam contra `createSqlRepos` com `node:sqlite`.
- [ ] Linhas com `started_at`/`finished_at` no formato do Postgres são ordenadas pelo instante em `getActive`, `listFinished` (incluindo o cursor) e `lastWorkoutSets`, e voltam em forma canônica.
- [ ] Nenhum `undefined as unknown` em `src/data/sql/index.ts`.

**Verify:** `npx jest src/data && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

Confira os nomes exportados nas suítes (`grep -n "export function" src/data/repositories/contract/*.ts`) e use-os.

`src/data/sql/__tests__/workouts.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import type { ReposFactory } from '@/data/repositories/types';
import { describeWorkoutContract } from '@/data/repositories/contract/workout-contract';
import { describeStatsContract } from '@/data/repositories/contract/stats-contract';
import { describeChangesContract } from '@/data/repositories/contract/changes-contract';

const factory: ReposFactory = async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
};

describeWorkoutContract('sql', factory);
describeStatsContract('sql', factory);
describeChangesContract('sql', factory);
```

`src/data/sql/__tests__/synced-format.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { BENCH_ID, GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import type { SqlDb } from '@/data/sql/types';

/** Simula linhas vindas do sync: timestamps no formato textual do Postgres. */
async function syncedWorkout(db: SqlDb, id: string, startedAt: string, finishedAt: string | null, completedAt: string | null) {
  await db.execute('INSERT INTO workouts (id, user_id, routine_id, name, notes, started_at, finished_at) VALUES (?, ?, NULL, ?, ?, ?, ?)', [id, USER_ID, id, '', startedAt, finishedAt]);
  await db.execute('INSERT INTO workout_exercises (id, user_id, workout_id, exercise_id, position, superset_group, rest_seconds, notes) VALUES (?, ?, ?, ?, 0, NULL, NULL, ?)', [`${id}-e`, USER_ID, id, BENCH_ID, '']);
  await db.execute('INSERT INTO workout_sets (id, user_id, workout_exercise_id, position, set_type, weight_kg, reps, duration_s, distance_m, rpe, completed_at) VALUES (?, ?, ?, 0, ?, ?, ?, NULL, NULL, NULL, ?)', [`${id}-s`, USER_ID, `${id}-e`, 'normal', 80, 8, completedAt]);
}

describe('sql — linhas sincronizadas com timestamp do Postgres', () => {
  it('ordena pelo instante e devolve forma canônica', async () => {
    const db = createNodeSqliteDb();
    await seedExercises(db, GLOBAL_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    await syncedWorkout(db, 'w-a', '2026-11-26 09:00:00Z', '2026-11-26 10:00:00Z', '2026-11-26 09:30:00Z');
    await syncedWorkout(db, 'w-b', '2026-11-26 09:00:00Z', '2026-11-26 10:00:00.500+00', '2026-11-26 09:30:00+00');
    await syncedWorkout(db, 'w-c', '2026-11-26 09:00:00Z', '2026-11-26T09:59:59.999Z', '2026-11-26T09:30:00.000Z');

    const all = await repos.workouts.listFinished({ limit: 10 });
    expect(all.map((w) => w.id)).toEqual(['w-b', 'w-a', 'w-c']);
    expect(all[0].finishedAt).toBe('2026-11-26T10:00:00.500Z');

    const page2 = await repos.workouts.listFinished({ limit: 10, before: { finishedAt: '2026-11-26T10:00:00.000Z', id: 'w-a' } });
    expect(page2.map((w) => w.id)).toEqual(['w-c']);

    const last = await repos.stats.lastWorkoutSets(BENCH_ID);
    expect(last.map((s) => s.id)).toEqual(['w-b-s']);
    expect(last[0].completedAt).toBe('2026-11-26T09:30:00.000Z');
  });

  it('getActive usa o instante de started_at', async () => {
    const db = createNodeSqliteDb();
    await seedExercises(db, GLOBAL_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    await syncedWorkout(db, 'w-old', '2026-11-26T10:00:00.000Z', null, null);
    await syncedWorkout(db, 'w-new', '2026-11-26 10:00:00.250+00', null, null);
    expect((await repos.workouts.getActive())?.id).toBe('w-new');
  });
});
```

Run: `npx jest src/data/sql` → Expected: FAIL

- [ ] **Step 2: Patch com whitelist**

`src/data/sql/patch.ts`:

```ts
import type { SqlExecutor, SqlParam } from './types';

/**
 * UPDATE a partir de um patch. Só as chaves de `columns` (chave do domínio → coluna) entram;
 * `undefined` é ignorado e `null` limpa. Sem colunas a atualizar, não executa nada.
 */
export async function applyPatchSql(
  tx: SqlExecutor,
  table: string,
  id: string,
  userId: string,
  patch: Record<string, unknown>,
  columns: Record<string, string>,
): Promise<void> {
  const sets: string[] = [];
  const params: SqlParam[] = [];
  for (const [key, column] of Object.entries(columns)) {
    const value = patch[key];
    if (value === undefined) continue;
    sets.push(`${column} = ?`);
    params.push(value as SqlParam);
  }
  if (sets.length === 0) return;
  await tx.execute(`UPDATE ${table} SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`, [...params, id, userId]);
}
```

- [ ] **Step 3: WorkoutRepo SQL**

`src/data/sql/workouts.ts`:

```ts
import type { NewWorkoutExercise, NewWorkoutSet, WorkoutDetail, WorkoutExercise, WorkoutSet } from '@/domain/types';
import type { WorkoutRepo } from '../repositories/types';
import { notFound } from './errors';
import { applyPatchSql } from './patch';
import {
  placeholders, toWorkout, toWorkoutExercise, toWorkoutSet,
  type WorkoutExerciseRow, type WorkoutRow, type WorkoutSetRow,
} from './rows';
import { tsKey } from './timestamps';
import type { SqlDb, SqlExecutor } from './types';

const W_COLS = 'id, routine_id, name, notes, started_at, finished_at';
const WE_COLS = 'id, workout_id, exercise_id, position, superset_group, rest_seconds, notes';
const WS_COLS = 'id, workout_exercise_id, position, set_type, weight_kg, reps, duration_s, distance_m, rpe, completed_at';

const WORKOUT_PATCH = { name: 'name', notes: 'notes', startedAt: 'started_at', finishedAt: 'finished_at' };
const EXERCISE_PATCH = { position: 'position', supersetGroup: 'superset_group', restSeconds: 'rest_seconds', notes: 'notes' };
const SET_PATCH = {
  position: 'position', setType: 'set_type', weightKg: 'weight_kg', reps: 'reps', durationS: 'duration_s',
  distanceM: 'distance_m', rpe: 'rpe', completedAt: 'completed_at',
};

export function sqlWorkoutRepo(db: SqlDb, userId: string, newId: () => string, now: () => Date): WorkoutRepo {
  const insertSet = async (tx: SqlExecutor, workoutExerciseId: string, input: NewWorkoutSet, position: number): Promise<WorkoutSet> => {
    const set: WorkoutSet = {
      id: newId(),
      workoutExerciseId,
      position,
      setType: input.setType ?? 'normal',
      weightKg: input.weightKg ?? null,
      reps: input.reps ?? null,
      durationS: input.durationS ?? null,
      distanceM: input.distanceM ?? null,
      rpe: null,
      completedAt: null,
    };
    await tx.execute(
      `INSERT INTO workout_sets (${WS_COLS}, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [set.id, workoutExerciseId, position, set.setType, set.weightKg, set.reps, set.durationS, set.distanceM, null, null, userId],
    );
    return set;
  };

  const insertExercise = async (tx: SqlExecutor, workoutId: string, input: NewWorkoutExercise, position: number): Promise<WorkoutExercise> => {
    const id = newId();
    const notes = input.notes ?? '';
    await tx.execute(
      `INSERT INTO workout_exercises (${WE_COLS}, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, workoutId, input.exerciseId, position, input.supersetGroup ?? null, input.restSeconds ?? null, notes, userId],
    );
    const sets: WorkoutSet[] = [];
    const inputs = input.sets ?? [];
    for (let i = 0; i < inputs.length; i++) sets.push(await insertSet(tx, id, inputs[i], i));
    return {
      id, workoutId, exerciseId: input.exerciseId, position,
      supersetGroup: input.supersetGroup ?? null, restSeconds: input.restSeconds ?? null, notes, sets,
    };
  };

  const loadDetail = async (ex: SqlExecutor, id: string): Promise<WorkoutDetail | null> => {
    const w = await ex.getOptional<WorkoutRow>(`SELECT ${W_COLS} FROM workouts WHERE id = ? AND user_id = ?`, [id, userId]);
    if (!w) return null;
    const exercises = await ex.getAll<WorkoutExerciseRow>(`SELECT ${WE_COLS} FROM workout_exercises WHERE workout_id = ? AND user_id = ? ORDER BY position, id`, [id, userId]);
    const ids = exercises.map((e) => e.id);
    const sets = ids.length === 0 ? [] : await ex.getAll<WorkoutSetRow>(
      `SELECT ${WS_COLS} FROM workout_sets WHERE workout_exercise_id IN (${placeholders(ids.length)}) ORDER BY position, id`,
      ids,
    );
    return {
      ...toWorkout(w),
      exercises: exercises.map((e) => toWorkoutExercise(e, sets.filter((s) => s.workout_exercise_id === e.id).map(toWorkoutSet))),
    };
  };

  const requireRow = async (ex: SqlExecutor, table: string, id: string, kind: string) => {
    const row = await ex.getOptional<{ id: string }>(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`, [id, userId]);
    if (!row) throw notFound(kind, id);
  };

  const nextPosition = async (ex: SqlExecutor, table: string, parentColumn: string, parentId: string) => {
    const row = await ex.getOptional<{ next: number }>(`SELECT COALESCE(MAX(position) + 1, 0) AS next FROM ${table} WHERE ${parentColumn} = ? AND user_id = ?`, [parentId, userId]);
    return row?.next ?? 0;
  };

  const deleteExerciseCascade = async (tx: SqlExecutor, workoutExerciseId: string) => {
    await tx.execute('DELETE FROM workout_sets WHERE workout_exercise_id = ? AND user_id = ?', [workoutExerciseId, userId]);
    await tx.execute('DELETE FROM workout_exercises WHERE id = ? AND user_id = ?', [workoutExerciseId, userId]);
  };

  const unfinishedSql = `SELECT ${W_COLS} FROM workouts WHERE user_id = ? AND finished_at IS NULL ORDER BY ${tsKey('started_at')} DESC, id DESC`;

  return {
    async getActive() {
      const row = await db.getOptional<WorkoutRow>(`${unfinishedSql} LIMIT 1`, [userId]);
      return row ? loadDetail(db, row.id) : null;
    },

    async listUnfinished() {
      return (await db.getAll<WorkoutRow>(unfinishedSql, [userId])).map(toWorkout);
    },

    async start(input) {
      const id = newId();
      await db.writeTransaction(async (tx) => {
        await tx.execute(`INSERT INTO workouts (${W_COLS}, user_id) VALUES (?, ?, ?, ?, ?, ?, ?)`, [id, input.routineId, input.name, '', now().toISOString(), null, userId]);
        for (let i = 0; i < input.exercises.length; i++) await insertExercise(tx, id, input.exercises[i], i);
      });
      return (await loadDetail(db, id)) as WorkoutDetail;
    },

    async get(id) {
      return loadDetail(db, id);
    },

    async update(id, patch) {
      await db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workouts', id, 'Treino');
        await applyPatchSql(tx, 'workouts', id, userId, patch as Record<string, unknown>, WORKOUT_PATCH);
      });
    },

    async delete(id) {
      await db.writeTransaction(async (tx) => {
        await tx.execute(
          'DELETE FROM workout_sets WHERE user_id = ? AND workout_exercise_id IN (SELECT id FROM workout_exercises WHERE workout_id = ? AND user_id = ?)',
          [userId, id, userId],
        );
        await tx.execute('DELETE FROM workout_exercises WHERE workout_id = ? AND user_id = ?', [id, userId]);
        await tx.execute('DELETE FROM workouts WHERE id = ? AND user_id = ?', [id, userId]);
      });
    },

    async addExercise(workoutId, input) {
      return db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workouts', workoutId, 'Treino');
        return insertExercise(tx, workoutId, input, await nextPosition(tx, 'workout_exercises', 'workout_id', workoutId));
      });
    },

    async updateExercise(id, patch) {
      await db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workout_exercises', id, 'Exercício do treino');
        await applyPatchSql(tx, 'workout_exercises', id, userId, patch as Record<string, unknown>, EXERCISE_PATCH);
      });
    },

    async removeExercise(id) {
      await db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workout_exercises', id, 'Exercício do treino');
        await deleteExerciseCascade(tx, id);
      });
    },

    async addSet(workoutExerciseId, input) {
      return db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workout_exercises', workoutExerciseId, 'Exercício do treino');
        return insertSet(tx, workoutExerciseId, input, await nextPosition(tx, 'workout_sets', 'workout_exercise_id', workoutExerciseId));
      });
    },

    async updateSet(id, patch) {
      await db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workout_sets', id, 'Série');
        await applyPatchSql(tx, 'workout_sets', id, userId, patch as Record<string, unknown>, SET_PATCH);
      });
    },

    async removeSet(id) {
      await db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workout_sets', id, 'Série');
        await tx.execute('DELETE FROM workout_sets WHERE id = ? AND user_id = ?', [id, userId]);
      });
    },

    async listFinished({ limit, before }) {
      const key = tsKey('w.finished_at');
      if (!before) {
        const rows = await db.getAll<WorkoutRow>(
          `SELECT ${W_COLS} FROM workouts w WHERE w.user_id = ? AND w.finished_at IS NOT NULL ORDER BY ${key} DESC, w.id DESC LIMIT ?`,
          [userId, limit],
        );
        return rows.map(toWorkout);
      }
      const cursorKey = tsKey('c.ts');
      const rows = await db.getAll<WorkoutRow>(
        `WITH c(ts, id) AS (SELECT ?, ?)
         SELECT w.id, w.routine_id, w.name, w.notes, w.started_at, w.finished_at FROM workouts w, c
         WHERE w.user_id = ? AND w.finished_at IS NOT NULL
           AND (${key} < ${cursorKey} OR (${key} = ${cursorKey} AND w.id < c.id))
         ORDER BY ${key} DESC, w.id DESC LIMIT ?`,
        [before.finishedAt, before.id, userId, limit],
      );
      return rows.map(toWorkout);
    },
  };
}
```

- [ ] **Step 4: StatsRepo SQL**

`src/data/sql/stats.ts`:

```ts
import type { StatsRepo } from '../repositories/types';
import { toCanonicalIso } from './timestamps';
import { toWorkoutSet, type WorkoutSetRow } from './rows';
import { tsKey } from './timestamps';
import type { SqlDb } from './types';

const S_COLS = 's.id, s.workout_exercise_id, s.position, s.set_type, s.weight_kg, s.reps, s.duration_s, s.distance_m, s.rpe, s.completed_at';

export function sqlStatsRepo(db: SqlDb, userId: string): StatsRepo {
  return {
    async completedSets(exerciseId, opts = {}) {
      const exclude = opts.excludeWorkoutId ?? null;
      const rows = await db.getAll<WorkoutSetRow & { w_id: string; w_finished_at: string }>(
        `SELECT w.id AS w_id, w.finished_at AS w_finished_at, ${S_COLS}
         FROM workout_sets s
         JOIN workout_exercises we ON we.id = s.workout_exercise_id
         JOIN workouts w ON w.id = we.workout_id
         WHERE w.user_id = ? AND we.exercise_id = ? AND w.finished_at IS NOT NULL AND s.completed_at IS NOT NULL
           AND (? IS NULL OR w.id <> ?)
         ORDER BY ${tsKey('w.finished_at')}, w.id, we.position, we.id, s.position, s.id`,
        [userId, exerciseId, exclude, exclude],
      );
      return rows.map((r) => ({ workoutId: r.w_id, finishedAt: toCanonicalIso(r.w_finished_at), set: toWorkoutSet(r) }));
    },

    async lastWorkoutSets(exerciseId, opts = {}) {
      const exclude = opts.excludeWorkoutId ?? null;
      const workout = await db.getOptional<{ id: string }>(
        `SELECT w.id FROM workouts w
         WHERE w.user_id = ? AND w.finished_at IS NOT NULL AND (? IS NULL OR w.id <> ?)
           AND EXISTS (
             SELECT 1 FROM workout_exercises we JOIN workout_sets s ON s.workout_exercise_id = we.id
             WHERE we.workout_id = w.id AND we.exercise_id = ? AND s.completed_at IS NOT NULL)
         ORDER BY ${tsKey('w.finished_at')} DESC, w.id DESC LIMIT 1`,
        [userId, exclude, exclude, exerciseId],
      );
      if (!workout) return [];
      const first = await db.getOptional<{ id: string }>(
        'SELECT id FROM workout_exercises WHERE workout_id = ? AND exercise_id = ? AND user_id = ? ORDER BY position, id LIMIT 1',
        [workout.id, exerciseId, userId],
      );
      if (!first) return [];
      const rows = await db.getAll<WorkoutSetRow>(
        `SELECT ${S_COLS} FROM workout_sets s WHERE s.workout_exercise_id = ? ORDER BY s.position, s.id`,
        [first.id],
      );
      return rows.map(toWorkoutSet);
    },
  };
}
```

Junte os dois imports de `./timestamps` num só ao implementar.

- [ ] **Step 5: Factory completa**

Substitua `src/data/sql/index.ts` inteiro por:

```ts
import { newId as defaultNewId } from '@/domain/id';
import type { Repos } from '../repositories/types';
import { sqlExerciseRepo } from './exercises';
import { sqlRoutineRepo } from './routines';
import { sqlStatsRepo } from './stats';
import type { SqlDb } from './types';
import { sqlWorkoutRepo } from './workouts';

export interface SqlReposOptions {
  db: SqlDb;
  userId: string;
  newId?: () => string;
  now?: () => Date;
}

export function createSqlRepos(opts: SqlReposOptions): Repos {
  const newId = opts.newId ?? defaultNewId;
  const now = opts.now ?? (() => new Date());
  return {
    exercises: sqlExerciseRepo(opts.db, opts.userId, newId),
    routines: sqlRoutineRepo(opts.db, opts.userId),
    workouts: sqlWorkoutRepo(opts.db, opts.userId, newId, now),
    stats: sqlStatsRepo(opts.db, opts.userId),
    subscribe: (listener) => opts.db.onChange(listener),
  };
}
```

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS.

Se um caso do contrato falhar, **o contrato é a especificação**. Ajuste o adaptador, nunca o contrato. Atenção aos desempates por id e à ordem `exercise position → set position`. Se uma diferença real entre a versão em memória e o SQL exigir mudar o contrato, pare e reporte (NEEDS_CONTEXT).

- [ ] **Step 6: Commit**

```bash
git add src/data/sql
git commit -m "feat(data): adaptador SQL de treinos e estatísticas, com timestamps sincronizados"
```

---

### Task 3: ProfileRepo (interface, contrato, memória e SQL)

**Goal:** Adicionar `profile` a `Repos`, com perfil padrão quando a linha ainda não chegou do sync, e implementar em memória e em SQL.

**Files:**
- Modify: `src/data/repositories/types.ts`, `src/data/memory/index.ts`, `src/data/sql/index.ts`
- Create: `src/data/repositories/contract/profile-contract.ts`, `src/data/memory/profile.ts`, `src/data/sql/profile.ts`
- Test: `src/data/memory/__tests__/profile.test.ts`, `src/data/sql/__tests__/profile.test.ts`

**Acceptance Criteria:**
- [ ] `profile.get()` devolve `DEFAULT_PROFILE` (`{ displayName: '', unitSystem: 'metric', defaultRestSeconds: 90 }`) se a linha não existir.
- [ ] `profile.update(patch)` cria a linha (id = userId) ou atualiza. `undefined` mantém o valor. `defaultRestSeconds` fora de 0–3600 ou não inteiro rejeita. `unitSystem` fora de `metric`/`imperial` rejeita.
- [ ] O contrato passa em memória e em SQL. As mutações notificam `subscribe`.

**Verify:** `npx jest src/data && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Interface**

Em `src/data/repositories/types.ts`, adicione o import `UnitSystem` de `@/domain/types` e, antes de `export interface Repos`:

```ts
export interface Profile {
  displayName: string;
  unitSystem: UnitSystem;
  defaultRestSeconds: number;
}

/** Usado enquanto a linha do perfil ainda não chegou do servidor. */
export const DEFAULT_PROFILE: Profile = { displayName: '', unitSystem: 'metric', defaultRestSeconds: 90 };

export interface ProfileRepo {
  /** Perfil do usuário, ou `DEFAULT_PROFILE` se ainda não existe. */
  get(): Promise<Profile>;
  /**
   * Cria (com os padrões + patch) ou atualiza o perfil. `undefined` mantém.
   * Rejeita `defaultRestSeconds` fora de 0–3600 ou não inteiro, e `unitSystem` desconhecido.
   */
  update(patch: Partial<Profile>): Promise<void>;
}
```

e acrescente `profile: ProfileRepo;` em `Repos`.

- [ ] **Step 2: Contrato (falha)**

`src/data/repositories/contract/profile-contract.ts`:

```ts
import type { Repos, ReposFactory } from '../types';
import { DEFAULT_PROFILE } from '../types';
import { SEED_EXERCISES, USER_ID } from './fixtures';
import { eventually } from './helpers';

export function describeProfileContract(name: string, makeRepos: ReposFactory) {
  describe(`${name} — perfil`, () => {
    let repos: Repos;

    beforeEach(async () => {
      repos = await makeRepos({ userId: USER_ID, seedExercises: SEED_EXERCISES });
    });

    it('devolve o padrão sem linha', async () => {
      expect(await repos.profile.get()).toEqual(DEFAULT_PROFILE);
    });

    it('cria e atualiza mesclando o patch', async () => {
      await repos.profile.update({ displayName: 'Ana' });
      expect(await repos.profile.get()).toEqual({ ...DEFAULT_PROFILE, displayName: 'Ana' });
      await repos.profile.update({ unitSystem: 'imperial', displayName: undefined });
      expect(await repos.profile.get()).toEqual({ displayName: 'Ana', unitSystem: 'imperial', defaultRestSeconds: 90 });
      await repos.profile.update({ defaultRestSeconds: 120 });
      expect((await repos.profile.get()).defaultRestSeconds).toBe(120);
    });

    it('valida descanso e unidade', async () => {
      await expect(repos.profile.update({ defaultRestSeconds: -1 })).rejects.toThrow();
      await expect(repos.profile.update({ defaultRestSeconds: 3601 })).rejects.toThrow();
      await expect(repos.profile.update({ defaultRestSeconds: 90.5 })).rejects.toThrow();
      await expect(repos.profile.update({ unitSystem: 'parsecs' as never })).rejects.toThrow();
      expect(await repos.profile.get()).toEqual(DEFAULT_PROFILE);
    });

    it('notifica assinantes', async () => {
      let calls = 0;
      const off = repos.subscribe(() => calls++);
      await repos.profile.update({ displayName: 'Ana' });
      await eventually(() => calls > 0);
      off();
    });
  });
}
```

`src/data/memory/__tests__/profile.test.ts`:

```ts
import { describeProfileContract } from '@/data/repositories/contract/profile-contract';
import { createMemoryRepos } from '@/data/memory';

describeProfileContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
```

`src/data/sql/__tests__/profile.test.ts`:

```ts
/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeProfileContract } from '@/data/repositories/contract/profile-contract';

describeProfileContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});
```

Run: `npx jest src/data` → Expected: FAIL (`repos.profile` indefinido / erros de tipo)

- [ ] **Step 3: Validação compartilhada e implementações**

Para a validação não ficar duplicada, a regra mora no repositório. Crie `src/data/repositories/profile-rules.ts`:

```ts
import type { Profile } from './types';

export function assertValidProfilePatch(patch: Partial<Profile>): void {
  const rest = patch.defaultRestSeconds;
  if (rest !== undefined && (!Number.isInteger(rest) || rest < 0 || rest > 3600)) {
    throw new Error('Descanso padrão deve ser um inteiro entre 0 e 3600 segundos');
  }
  const unit = patch.unitSystem;
  if (unit !== undefined && unit !== 'metric' && unit !== 'imperial') {
    throw new Error(`Sistema de unidades desconhecido: ${String(unit)}`);
  }
}

export function mergeProfile(current: Profile, patch: Partial<Profile>): Profile {
  return {
    displayName: patch.displayName ?? current.displayName,
    unitSystem: patch.unitSystem ?? current.unitSystem,
    defaultRestSeconds: patch.defaultRestSeconds ?? current.defaultRestSeconds,
  };
}
```

`src/data/memory/profile.ts`:

```ts
import { assertValidProfilePatch, mergeProfile } from '../repositories/profile-rules';
import { DEFAULT_PROFILE, type Profile, type ProfileRepo } from '../repositories/types';
import type { MemoryStore } from './store';

export function memoryProfileRepo(store: MemoryStore & { profile?: Profile }): ProfileRepo {
  return {
    async get() {
      return { ...(store.profile ?? DEFAULT_PROFILE) };
    },
    async update(patch) {
      assertValidProfilePatch(patch);
      store.profile = mergeProfile(store.profile ?? DEFAULT_PROFILE, patch);
      store.changed();
    },
  };
}
```

Em `src/data/memory/index.ts`, importe `memoryProfileRepo` e acrescente `profile: memoryProfileRepo(store),` ao objeto devolvido. Se preferir, adicione o campo opcional `profile?: Profile` ao `MemoryStore` em `store.ts` e remova o `& { profile?: Profile }`.

`src/data/sql/profile.ts`:

```ts
import { assertValidProfilePatch, mergeProfile } from '../repositories/profile-rules';
import { DEFAULT_PROFILE, type Profile, type ProfileRepo } from '../repositories/types';
import type { SqlDb } from './types';

interface ProfileRow { display_name: string | null; unit_system: string | null; default_rest_seconds: number | null }

const toProfile = (r: ProfileRow): Profile => ({
  displayName: r.display_name ?? DEFAULT_PROFILE.displayName,
  unitSystem: r.unit_system === 'imperial' ? 'imperial' : 'metric',
  defaultRestSeconds: r.default_rest_seconds ?? DEFAULT_PROFILE.defaultRestSeconds,
});

export function sqlProfileRepo(db: SqlDb, userId: string): ProfileRepo {
  const read = (ex: Pick<SqlDb, 'getOptional'>) =>
    ex.getOptional<ProfileRow>('SELECT display_name, unit_system, default_rest_seconds FROM profiles WHERE id = ?', [userId]);

  return {
    async get() {
      const row = await read(db);
      return row ? toProfile(row) : { ...DEFAULT_PROFILE };
    },
    async update(patch) {
      assertValidProfilePatch(patch);
      await db.writeTransaction(async (tx) => {
        const row = await read(tx);
        const next = mergeProfile(row ? toProfile(row) : DEFAULT_PROFILE, patch);
        if (row) {
          await tx.execute('UPDATE profiles SET display_name = ?, unit_system = ?, default_rest_seconds = ? WHERE id = ?', [next.displayName, next.unitSystem, next.defaultRestSeconds, userId]);
        } else {
          await tx.execute('INSERT INTO profiles (id, display_name, unit_system, default_rest_seconds) VALUES (?, ?, ?, ?)', [userId, next.displayName, next.unitSystem, next.defaultRestSeconds]);
        }
      });
    },
  };
}
```

Em `src/data/sql/index.ts`, importe `sqlProfileRepo` e acrescente `profile: sqlProfileRepo(opts.db, opts.userId),`.

Observação sobre o sync: o servidor cria a linha do perfil por trigger no cadastro. Se o app atualizar antes de o perfil chegar do servidor, o `INSERT` local vira um `PUT` (upsert) no upload. A policy de INSERT do Plano 1 permite isso, e o `on conflict` resolve.

Run: `npx jest src/data && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/data
git commit -m "feat(data): ProfileRepo com perfil padrão, em memória e em SQL"
```

---

### Task 4: Ligação com o PowerSync

**Goal:** Gerar o `Schema` do PowerSync a partir de `schema-def`, implementar `SqlDb` sobre `PowerSyncDatabase` e remover o spike.

**Files:**
- Create: `src/data/powersync/schema.ts`, `src/data/powersync/powersync-sql-db.ts`
- Delete: `app/spike.tsx`, `src/data/powersync/spike-schema.ts`
- Test: `src/data/powersync/__tests__/schema.test.ts`

**Acceptance Criteria:**
- [ ] `appSchema` contém as 8 tabelas de `TABLES`, com colunas e tipos iguais aos de `schema-def`, e com os índices de `INDEXES`.
- [ ] `powerSyncSqlDb(db)` implementa `SqlDb`: `execute`/`getAll`/`getOptional`/`writeTransaction` delegam para o PowerSync, e `onChange` usa `db.onChange` restrito às tabelas de `TABLES`, devolvendo o cancelamento.
- [ ] O spike foi removido, e `npx expo export --platform web` continua funcionando.

**Verify:** `npx jest && npx tsc --noEmit && npx expo export --platform web` → tudo ok

**Steps:**

- [ ] **Step 1: Teste do schema (falha)**

`src/data/powersync/__tests__/schema.test.ts`:

```ts
import { appSchema } from '@/data/powersync/schema';
import { INDEXES, TABLES } from '@/data/sql/schema-def';

describe('appSchema', () => {
  it('espelha schema-def', () => {
    const tables = appSchema.tables;
    expect(tables.map((t) => t.name).sort()).toEqual(Object.keys(TABLES).sort());
    for (const table of tables) {
      const def = TABLES[table.name as keyof typeof TABLES];
      expect(table.columns.map((c) => c.name).sort()).toEqual(Object.keys(def).sort());
      for (const column of table.columns) {
        expect(column.type.toLowerCase()).toBe(def[column.name as keyof typeof def]);
      }
      const expectedIndexes = Object.keys(INDEXES[table.name as keyof typeof TABLES] ?? {}).sort();
      expect(table.indexes.map((i) => i.name).sort()).toEqual(expectedIndexes);
    }
  });
});
```

Os nomes das propriedades (`tables`, `columns`, `type`, `indexes`) seguem a API do `@powersync/common` 1.58. Confira em `node_modules/@powersync/common/lib/db/schema/*.d.ts` e ajuste o teste à API real. Se o Jest não conseguir carregar `@powersync/common` (ESM), adicione o pacote ao `transformIgnorePatterns` do jest-expo (`"transformIgnorePatterns": ["node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@powersync/.*)"]`) e registre a mudança no relatório.

Run: `npx jest src/data/powersync` → Expected: FAIL

- [ ] **Step 2: Schema**

`src/data/powersync/schema.ts`:

```ts
import { column, Schema, Table } from '@powersync/common';
import { INDEXES, TABLES, type ColumnType, type TableDef, type TableName } from '../sql/schema-def';

const toColumn = (type: ColumnType) => (type === 'text' ? column.text : type === 'integer' ? column.integer : column.real);

function toTable(name: TableName, def: TableDef) {
  const columns = Object.fromEntries(Object.entries(def).map(([col, type]) => [col, toColumn(type)]));
  return new Table(columns, { indexes: INDEXES[name] ?? {} });
}

export const appSchema = new Schema(
  Object.fromEntries((Object.keys(TABLES) as TableName[]).map((name) => [name, toTable(name, TABLES[name])])),
);
```

- [ ] **Step 3: SqlDb sobre PowerSync**

`src/data/powersync/powersync-sql-db.ts`:

```ts
import type { AbstractPowerSyncDatabase } from '@powersync/common';
import { TABLES } from '../sql/schema-def';
import type { SqlDb, SqlExecutor, SqlParam } from '../sql/types';

interface Queryable {
  execute(sql: string, params?: unknown[]): Promise<unknown>;
  getAll<T>(sql: string, params?: unknown[]): Promise<T[]>;
  getOptional<T>(sql: string, params?: unknown[]): Promise<T | null>;
}

const wrap = (q: Queryable): SqlExecutor => ({
  async execute(sql, params: SqlParam[] = []) {
    await q.execute(sql, params);
  },
  getAll: <T>(sql: string, params: SqlParam[] = []) => q.getAll<T>(sql, params),
  getOptional: <T>(sql: string, params: SqlParam[] = []) => q.getOptional<T>(sql, params),
});

export function powerSyncSqlDb(db: AbstractPowerSyncDatabase): SqlDb {
  return {
    ...wrap(db),
    writeTransaction: (fn) => db.writeTransaction((tx) => fn(wrap(tx))),
    onChange(listener) {
      const controller = new AbortController();
      db.onChange({ onChange: () => listener() }, { tables: Object.keys(TABLES), signal: controller.signal, throttleMs: 30 });
      return () => controller.abort();
    },
  };
}
```

Confira a assinatura de `onChange` em `node_modules/@powersync/common/lib/client/AbstractPowerSyncDatabase.d.ts`. Se ela devolver uma função de cancelamento, use essa função no lugar do `AbortController`. O comportamento exigido é o mesmo: depois do cancelamento, o listener não é mais chamado.

- [ ] **Step 4: Remover o spike**

```bash
git rm app/spike.tsx src/data/powersync/spike-schema.ts
```

Run: `npx jest && npx tsc --noEmit && npx expo export --platform web` → Expected: tudo ok

- [ ] **Step 5: Commit**

```bash
git add -A src/data/powersync app
git commit -m "feat(sync): schema do PowerSync gerado de schema-def e SqlDb sobre PowerSync"
```

---

### Task 5: Conector de upload e rótulo de sync

**Goal:** Implementar o upload da fila CRUD para o Supabase com classificação de erros (spec §10), o `SupabaseConnector` e o rótulo do indicador de sync, tudo testável sem rede.

**Files:**
- Create: `src/data/powersync/upload.ts`, `src/data/powersync/connector.ts`, `src/data/powersync/sync-label.ts`
- Test: `src/data/powersync/__tests__/upload.test.ts`, `src/data/powersync/__tests__/sync-label.test.ts`

**Acceptance Criteria:**
- [ ] `PUT` vira upsert com `id`, `PATCH` vira update por id e `DELETE` vira delete por id, na ordem da fila.
- [ ] `secondary_muscles` em JSON vira array antes do envio.
- [ ] Erros com código das classes 22 ou 23, ou com código `42501`, são descartados com log, e o upload continua. Qualquer outro erro (sem código, 5xx, rede) interrompe com exceção, e a transação não é concluída.
- [ ] `syncLabel` devolve `'offline'` sem conexão, `'pendente'` com fila ou upload em andamento, e `'sincronizado'` nos demais casos.

**Verify:** `npx jest src/data/powersync && npx tsc --noEmit` → todos passam

**Steps:**

- [ ] **Step 1: Testes (falham)**

`src/data/powersync/__tests__/upload.test.ts`:

```ts
import { isPermanentError, toServerRow, uploadOperations, type CrudOperation, type PgError, type UploadTarget } from '@/data/powersync/upload';

function fakeTarget(errors: Record<string, PgError | null> = {}) {
  const calls: string[] = [];
  const target: UploadTarget = {
    async upsert(table, row) { calls.push(`upsert ${table} ${JSON.stringify(row)}`); return errors[`${table}/${row.id}`] ?? null; },
    async update(table, id, data) { calls.push(`update ${table} ${id} ${JSON.stringify(data)}`); return errors[`${table}/${id}`] ?? null; },
    async remove(table, id) { calls.push(`remove ${table} ${id}`); return errors[`${table}/${id}`] ?? null; },
  };
  return { target, calls };
}

describe('isPermanentError', () => {
  it('classifica por código', () => {
    expect(isPermanentError({ code: '23505', message: '' })).toBe(true);
    expect(isPermanentError({ code: '22P02', message: '' })).toBe(true);
    expect(isPermanentError({ code: '42501', message: '' })).toBe(true);
    expect(isPermanentError({ code: '42P01', message: '' })).toBe(false);
    expect(isPermanentError({ code: 'PGRST301', message: '' })).toBe(false);
    expect(isPermanentError({ message: 'Failed to fetch' })).toBe(false);
  });
});

describe('toServerRow', () => {
  it('converte secondary_muscles de JSON para array', () => {
    expect(toServerRow('exercises', { name: 'X', secondary_muscles: '["a","b"]' })).toEqual({ name: 'X', secondary_muscles: ['a', 'b'] });
    expect(toServerRow('workouts', { name: 'X' })).toEqual({ name: 'X' });
  });
});

describe('uploadOperations', () => {
  const ops: CrudOperation[] = [
    { op: 'PUT', table: 'workouts', id: 'w1', opData: { name: 'Push', user_id: 'u' } },
    { op: 'PATCH', table: 'workout_sets', id: 's1', opData: { reps: 9 } },
    { op: 'DELETE', table: 'routines', id: 'r1' },
  ];

  it('mapeia operações na ordem', async () => {
    const { target, calls } = fakeTarget();
    await uploadOperations(ops, target, jest.fn());
    expect(calls).toEqual([
      'upsert workouts {"name":"Push","user_id":"u","id":"w1"}',
      'update workout_sets s1 {"reps":9}',
      'remove routines r1',
    ]);
  });

  it('descarta erro permanente e continua', async () => {
    const { target, calls } = fakeTarget({ 'workout_sets/s1': { code: '23514', message: 'check' } });
    const onDiscard = jest.fn();
    await uploadOperations(ops, target, onDiscard);
    expect(onDiscard).toHaveBeenCalledWith(ops[1], { code: '23514', message: 'check' });
    expect(calls).toHaveLength(3);
  });

  it('interrompe em erro transitório', async () => {
    const { target, calls } = fakeTarget({ 'workout_sets/s1': { message: 'Failed to fetch' } });
    await expect(uploadOperations(ops, target, jest.fn())).rejects.toThrow('transitória');
    expect(calls).toHaveLength(2);
  });
});
```

`src/data/powersync/__tests__/sync-label.test.ts`:

```ts
import { syncLabel } from '@/data/powersync/sync-label';

describe('syncLabel', () => {
  it('offline sem conexão', () => {
    expect(syncLabel({ connected: false, uploading: false }, 0)).toBe('offline');
    expect(syncLabel({ connected: false, uploading: false }, 3)).toBe('offline');
  });
  it('pendente com fila ou upload', () => {
    expect(syncLabel({ connected: true, uploading: false }, 2)).toBe('pendente');
    expect(syncLabel({ connected: true, uploading: true }, 0)).toBe('pendente');
  });
  it('sincronizado sem pendências', () => {
    expect(syncLabel({ connected: true, uploading: false }, 0)).toBe('sincronizado');
  });
});
```

Run: `npx jest src/data/powersync` → Expected: FAIL

- [ ] **Step 2: Upload (puro)**

`src/data/powersync/upload.ts`:

```ts
export type CrudOp = 'PUT' | 'PATCH' | 'DELETE';

export interface CrudOperation {
  op: CrudOp;
  table: string;
  id: string;
  opData?: Record<string, unknown>;
}

export interface PgError {
  code?: string;
  message: string;
}

/** Destino do upload (Supabase em produção, fake nos testes). Devolve o erro em vez de lançar. */
export interface UploadTarget {
  upsert(table: string, row: Record<string, unknown> & { id: string }): Promise<PgError | null>;
  update(table: string, id: string, data: Record<string, unknown>): Promise<PgError | null>;
  remove(table: string, id: string): Promise<PgError | null>;
}

/** Spec §10: classes 22 (dado inválido) e 23 (constraint), mais 42501 (RLS/permissão), nunca vão passar. */
export function isPermanentError(error: PgError): boolean {
  return !!error.code && (/^2[23]/.test(error.code) || error.code === '42501');
}

const JSON_ARRAY_COLUMNS: Record<string, string[]> = { exercises: ['secondary_muscles'] };

/** Converte colunas guardadas como JSON no SQLite para o tipo do Postgres. */
export function toServerRow(table: string, data: Record<string, unknown>): Record<string, unknown> {
  const row = { ...data };
  for (const column of JSON_ARRAY_COLUMNS[table] ?? []) {
    const value = row[column];
    if (typeof value === 'string') row[column] = JSON.parse(value);
  }
  return row;
}

/**
 * Envia as operações na ordem. Erro permanente: chama `onDiscard` e segue. Erro transitório: lança,
 * para o PowerSync tentar de novo a transação inteira mais tarde.
 */
export async function uploadOperations(
  ops: CrudOperation[],
  target: UploadTarget,
  onDiscard: (op: CrudOperation, error: PgError) => void,
): Promise<void> {
  for (const op of ops) {
    const data = toServerRow(op.table, op.opData ?? {});
    const error =
      op.op === 'PUT'
        ? await target.upsert(op.table, { ...data, id: op.id })
        : op.op === 'PATCH'
          ? await target.update(op.table, op.id, data)
          : await target.remove(op.table, op.id);
    if (!error) continue;
    if (isPermanentError(error)) {
      onDiscard(op, error);
      continue;
    }
    throw new Error(`Falha transitória no upload (${error.code ?? 'sem código'}): ${error.message}`);
  }
}
```

- [ ] **Step 3: Rótulo de sync (puro)**

`src/data/powersync/sync-label.ts`:

```ts
export type SyncLabel = 'offline' | 'pendente' | 'sincronizado';

export interface SyncSnapshot {
  connected: boolean;
  uploading: boolean;
}

export function syncLabel(status: SyncSnapshot, pendingUploads: number): SyncLabel {
  if (!status.connected) return 'offline';
  if (status.uploading || pendingUploads > 0) return 'pendente';
  return 'sincronizado';
}
```

- [ ] **Step 4: Conector**

`src/data/powersync/connector.ts`:

```ts
import type { AbstractPowerSyncDatabase, PowerSyncBackendConnector, PowerSyncCredentials } from '@powersync/common';
import type { SupabaseClient } from '@supabase/supabase-js';
import { uploadOperations, type CrudOp, type UploadTarget } from './upload';

export function supabaseUploadTarget(client: SupabaseClient): UploadTarget {
  return {
    async upsert(table, row) {
      return (await client.from(table).upsert(row)).error;
    },
    async update(table, id, data) {
      return (await client.from(table).update(data).eq('id', id)).error;
    },
    async remove(table, id) {
      return (await client.from(table).delete().eq('id', id)).error;
    },
  };
}

export class SupabaseConnector implements PowerSyncBackendConnector {
  constructor(
    private readonly client: SupabaseClient,
    private readonly powersyncUrl: string,
    private readonly log: (message: string) => void = console.warn,
  ) {}

  async fetchCredentials(): Promise<PowerSyncCredentials | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session) return null;
    return { endpoint: this.powersyncUrl, token: data.session.access_token };
  }

  async uploadData(database: AbstractPowerSyncDatabase): Promise<void> {
    const transaction = await database.getNextCrudTransaction();
    if (!transaction) return;
    await uploadOperations(
      transaction.crud.map((entry) => ({ op: entry.op as CrudOp, table: entry.table, id: entry.id, opData: entry.opData })),
      supabaseUploadTarget(this.client),
      (op, error) => this.log(`[sync] descartado ${op.op} ${op.table}/${op.id}: ${error.code} ${error.message}`),
    );
    await transaction.complete();
  }
}
```

Instale o cliente com `npx expo install @supabase/supabase-js`. Confira se `PowerSyncCredentials`, `getNextCrudTransaction` e `CrudEntry.op/opData` existem com esses nomes no `@powersync/common` 1.58.

Run: `npx jest src/data/powersync && npx tsc --noEmit` → Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/data/powersync package.json package-lock.json
git commit -m "feat(sync): conector de upload com classificação de erros e rótulo de sync"
```

---

### Task 6: Supabase, autenticação e guarda de rota

**Goal:** Criar o cliente Supabase, o login por email e senha com mensagens em PT-BR, o contexto de sessão e a tela de login, com as abas protegidas por sessão.

**Files:**
- Create: `src/services/env.ts`, `src/services/supabase.ts`, `src/services/auth.ts`, `src/services/SessionProvider.tsx`, `app/sign-in.tsx`, `.env.example`
- Modify: `app/_layout.tsx`
- Test: `src/services/__tests__/auth.test.ts`

**Acceptance Criteria:**
- [ ] `validateCredentials(email, senha)` devolve erros em PT-BR para email inválido e senha com menos de 6 caracteres.
- [ ] `authErrorMessage` traduz `Invalid login credentials`, `User already registered` e `Email not confirmed`, e tem uma mensagem genérica para o resto.
- [ ] Sem sessão, o app mostra `/sign-in`. Com sessão, mostra as abas (`Stack.Protected`).
- [ ] `.env.example` lista as 3 variáveis. `.env` continua ignorado pelo git.

**Verify:** `npx jest src/services && npx tsc --noEmit && npx expo export --platform web` → tudo ok

**Steps:**

- [ ] **Step 1: Dependências**

```bash
npx expo install @react-native-async-storage/async-storage react-native-url-polyfill
```

- [ ] **Step 2: Testes (falham)**

`src/services/__tests__/auth.test.ts`:

```ts
import { authErrorMessage, validateCredentials } from '@/services/auth-rules';

describe('validateCredentials', () => {
  it('aceita credenciais válidas', () => {
    expect(validateCredentials('ana@exemplo.com', 'segredo1')).toEqual({});
  });
  it('rejeita email e senha inválidos', () => {
    expect(validateCredentials('ana', '123')).toEqual({ email: 'Email inválido', password: 'A senha precisa de ao menos 6 caracteres' });
    expect(validateCredentials('  ', 'segredo1')).toEqual({ email: 'Email inválido' });
  });
});

describe('authErrorMessage', () => {
  it('traduz erros conhecidos', () => {
    expect(authErrorMessage('Invalid login credentials')).toBe('Email ou senha incorretos');
    expect(authErrorMessage('User already registered')).toBe('Já existe uma conta com esse email');
    expect(authErrorMessage('Email not confirmed')).toBe('Confirme seu email antes de entrar');
    expect(authErrorMessage('qualquer outra coisa')).toBe('Não foi possível concluir. Tente novamente.');
  });
});
```

As regras puras ficam em `src/services/auth-rules.ts`, sem importar o Supabase, para o teste não precisar de variáveis de ambiente.

Run: `npx jest src/services` → Expected: FAIL

- [ ] **Step 3: Regras, env, cliente e auth**

`src/services/auth-rules.ts`:

```ts
export interface CredentialErrors {
  email?: string;
  password?: string;
}

export function validateCredentials(email: string, password: string): CredentialErrors {
  const errors: CredentialErrors = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Email inválido';
  if (password.length < 6) errors.password = 'A senha precisa de ao menos 6 caracteres';
  return errors;
}

const MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'Email ou senha incorretos',
  'User already registered': 'Já existe uma conta com esse email',
  'Email not confirmed': 'Confirme seu email antes de entrar',
};

export function authErrorMessage(message: string): string {
  return MESSAGES[message] ?? 'Não foi possível concluir. Tente novamente.';
}
```

`src/services/env.ts`:

```ts
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Variável de ambiente ausente: ${name}. Copie .env.example para .env e preencha.`);
  return value;
}

// Acesso literal a process.env.EXPO_PUBLIC_*: o Expo só embute variáveis acessadas assim.
export const env = {
  supabaseUrl: required('EXPO_PUBLIC_SUPABASE_URL', process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseKey: required('EXPO_PUBLIC_SUPABASE_KEY', process.env.EXPO_PUBLIC_SUPABASE_KEY),
  powersyncUrl: required('EXPO_PUBLIC_POWERSYNC_URL', process.env.EXPO_PUBLIC_POWERSYNC_URL),
};
```

`.env.example`:

```
# Copie para .env (não versionado) e preencha com os valores do seu projeto.
# Chave pública: "publishable" (sb_publishable_...) ou a anon key legada. Nunca a secret/service role.
EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
EXPO_PUBLIC_SUPABASE_KEY=sb_publishable_...
EXPO_PUBLIC_POWERSYNC_URL=https://SUA-INSTANCIA.powersync.journeyapps.com
```

Em `docs/setup.md`, troque o nome `EXPO_PUBLIC_SUPABASE_ANON_KEY` por `EXPO_PUBLIC_SUPABASE_KEY` onde ele aparecer.

`src/services/supabase.ts`:

```ts
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { env } from './env';

export const supabase = createClient(env.supabaseUrl, env.supabaseKey, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
```

`src/services/auth.ts`:

```ts
import { authErrorMessage } from './auth-rules';
import { supabase } from './supabase';

export type AuthResult = { ok: true } | { ok: false; message: string };

const result = (error: { message: string } | null): AuthResult =>
  error ? { ok: false, message: authErrorMessage(error.message) } : { ok: true };

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  return result(error);
}

export async function signUp(email: string, password: string): Promise<AuthResult> {
  const { error } = await supabase.auth.signUp({ email: email.trim(), password });
  return result(error);
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}
```

- [ ] **Step 4: Sessão e guarda de rota**

`src/services/SessionProvider.tsx`:

```tsx
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

interface SessionState {
  session: Session | null;
  loading: boolean;
}

const SessionContext = createContext<SessionState>({ session: null, loading: true });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ session: null, loading: true });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, loading: false }));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setState({ session, loading: false }));
    return () => data.subscription.unsubscribe();
  }, []);

  return <SessionContext.Provider value={state}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
```

`app/_layout.tsx` (substitua inteiro; mantenha o polyfill na primeira linha):

```tsx
import '@azure/core-asynciterator-polyfill';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SessionProvider, useSession } from '@/services/SessionProvider';
import { colors } from '@/ui/theme';

function RootNavigator() {
  const { session, loading } = useSession();
  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!!session}>
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!session}>
        <Stack.Screen name="sign-in" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <RootNavigator />
    </SessionProvider>
  );
}
```

O `DataProvider` (Task 7) vai envolver o grupo `(tabs)` dentro de `app/(tabs)/_layout.tsx`, não aqui.

- [ ] **Step 5: Tela de login**

`app/sign-in.tsx`:

```tsx
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { signIn, signUp } from '@/services/auth';
import { validateCredentials } from '@/services/auth-rules';
import { colors, radii, spacing } from '@/ui/theme';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(mode: 'signIn' | 'signUp') {
    const errors = validateCredentials(email, password);
    if (errors.email || errors.password) {
      setMessage(errors.email ?? errors.password ?? null);
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = mode === 'signIn' ? await signIn(email, password) : await signUp(email, password);
    setBusy(false);
    if (!result.ok) setMessage(result.message);
    else if (mode === 'signUp') setMessage('Conta criada. Se a confirmação de email estiver ativa, confirme antes de entrar.');
  }

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Treinos</Text>
      <TextInput style={styles.input} placeholder="Email" placeholderTextColor={colors.textFaint} autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
      <TextInput style={styles.input} placeholder="Senha" placeholderTextColor={colors.textFaint} secureTextEntry value={password} onChangeText={setPassword} />
      {message && <Text style={styles.message}>{message}</Text>}
      <Pressable style={[styles.button, busy && styles.disabled]} disabled={busy} onPress={() => submit('signIn')}>
        <Text style={styles.buttonText}>Entrar</Text>
      </Pressable>
      <Pressable style={[styles.secondary, busy && styles.disabled]} disabled={busy} onPress={() => submit('signUp')}>
        <Text style={styles.secondaryText}>Criar conta</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: spacing.xl, gap: spacing.md, width: '100%', maxWidth: 420, alignSelf: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', marginBottom: spacing.lg },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: radii.control, padding: spacing.md, fontSize: 16 },
  message: { color: colors.textMuted },
  button: { backgroundColor: colors.primary, borderRadius: radii.control, padding: spacing.md, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  secondary: { padding: spacing.md, alignItems: 'center' },
  secondaryText: { color: colors.primary, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
```

Run: `npx jest src/services && npx tsc --noEmit`. Expected: PASS. Antes do `npx expo export --platform web`, crie um `.env` local com valores fictícios (por exemplo, copiando o `.env.example`). O `env.ts` lança na carga do app, não no export. Confirme que o export conclui.

- [ ] **Step 6: Commit**

```bash
git add src/services app/sign-in.tsx app/_layout.tsx .env.example docs/setup.md package.json package-lock.json
git commit -m "feat(auth): Supabase, login por email/senha e guarda de rota"
```

---

### Task 7: DataProvider e Perfil mínimo

**Goal:** Depois do login, abrir o banco PowerSync, conectar com o `SupabaseConnector` e expor `repos` e o rótulo de sync. Também criar uma aba Perfil que prove o sync: estado, contagem do catálogo, nome editável e botão de sair que limpa os dados locais.

**Files:**
- Create: `src/data/DataProvider.tsx`
- Modify: `app/(tabs)/_layout.tsx`, `app/(tabs)/profile.tsx`

**Acceptance Criteria:**
- [ ] Com sessão, `(tabs)` fica dentro de `DataProvider`. Enquanto o banco abre, aparece um indicador de carregamento.
- [ ] `useData()` devolve `{ repos, syncLabel, signOutAndClear }`. O `syncLabel` se atualiza com o status do PowerSync e com o tamanho da fila de upload.
- [ ] O Perfil mostra: email; estado de sync (`Sincronizado`/`Pendente`/`Offline`); "Catálogo: N exercícios"; campo "Nome" salvo com `repos.profile.update`; e o botão "Sair", que chama `disconnectAndClear()` e depois `signOut()`.
- [ ] `npx tsc --noEmit` limpo, e `npx expo export --platform web` ok.

**Verify:** `npx jest && npx tsc --noEmit && npx expo export --platform web` → tudo ok. O comportamento real é verificado na Task 8.

**Steps:**

- [ ] **Step 1: DataProvider**

`src/data/DataProvider.tsx`:

```tsx
import type { AbstractPowerSyncDatabase } from '@powersync/common';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { env } from '@/services/env';
import { signOut } from '@/services/auth';
import { supabase } from '@/services/supabase';
import { colors } from '@/ui/theme';
import { SupabaseConnector } from './powersync/connector';
import { openDatabase } from './powersync/open-database';
import { powerSyncSqlDb } from './powersync/powersync-sql-db';
import { appSchema } from './powersync/schema';
import { syncLabel, type SyncLabel } from './powersync/sync-label';
import type { Repos } from './repositories/types';
import { createSqlRepos } from './sql';

interface DataState {
  repos: Repos;
  syncLabel: SyncLabel;
  signOutAndClear: () => Promise<void>;
}

const DataContext = createContext<DataState | null>(null);

export function DataProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [db, setDb] = useState<AbstractPowerSyncDatabase | null>(null);
  const [repos, setRepos] = useState<Repos | null>(null);
  const [label, setLabel] = useState<SyncLabel>('offline');

  useEffect(() => {
    let cancelled = false;
    const database = openDatabase(appSchema);
    (async () => {
      await database.init();
      await database.connect(new SupabaseConnector(supabase, env.powersyncUrl));
      if (cancelled) return;
      setDb(database);
      setRepos(createSqlRepos({ db: powerSyncSqlDb(database), userId }));
    })();
    return () => {
      cancelled = true;
      void database.close();
    };
  }, [userId]);

  useEffect(() => {
    if (!db) return;
    const refresh = async () => {
      const stats = await db.getUploadQueueStats();
      setLabel(syncLabel({ connected: db.currentStatus.connected, uploading: !!db.currentStatus.dataFlowStatus?.uploading }, stats.count));
    };
    void refresh();
    const offStatus = db.registerListener({ statusChanged: () => void refresh() });
    const offData = powerSyncSqlDb(db).onChange(() => void refresh());
    return () => {
      offStatus();
      offData();
    };
  }, [db]);

  if (!db || !repos) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const signOutAndClear = async () => {
    await db.disconnectAndClear();
    await signOut();
  };

  return <DataContext.Provider value={{ repos, syncLabel: label, signOutAndClear }}>{children}</DataContext.Provider>;
}

export function useData(): DataState {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData fora de DataProvider');
  return value;
}
```

Confira no `@powersync/common` 1.58 os nomes `getUploadQueueStats`, `currentStatus.connected`, `currentStatus.dataFlowStatus.uploading`, `registerListener({ statusChanged })` (que devolve o cancelamento) e `disconnectAndClear`. Ajuste o código à API real e registre as diferenças no relatório.

- [ ] **Step 2: Envolver as abas**

Em `app/(tabs)/_layout.tsx`, importe `DataProvider` e `useSession`. Envolva o `<Tabs …>` atual:

```tsx
const { session } = useSession();
if (!session) return null;
return (
  <DataProvider userId={session.user.id}>
    {/* <Tabs …> atual, sem mudanças */}
  </DataProvider>
);
```

- [ ] **Step 3: Perfil mínimo**

`app/(tabs)/profile.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useData } from '@/data/DataProvider';
import { useSession } from '@/services/SessionProvider';
import { colors, radii, spacing } from '@/ui/theme';

const LABELS = { sincronizado: 'Sincronizado', pendente: 'Pendente', offline: 'Offline' } as const;

export default function ProfileTab() {
  const { repos, syncLabel, signOutAndClear } = useData();
  const { session } = useSession();
  const [catalogCount, setCatalogCount] = useState(0);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    const load = async () => {
      setCatalogCount((await repos.exercises.list()).filter((e) => e.userId === null).length);
      const profile = await repos.profile.get();
      setSaved(profile.displayName);
    };
    void load();
    return repos.subscribe(() => void load());
  }, [repos]);

  useEffect(() => setName(saved), [saved]);

  return (
    <View style={styles.root}>
      <Text style={styles.label}>Conta</Text>
      <Text style={styles.value}>{session?.user.email}</Text>
      <Text style={styles.label}>Sincronização</Text>
      <Text style={[styles.value, syncLabel === 'sincronizado' ? styles.ok : styles.muted]}>{LABELS[syncLabel]}</Text>
      <Text style={styles.label}>Catálogo</Text>
      <Text style={styles.value}>{catalogCount} exercícios</Text>
      <Text style={styles.label}>Nome</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} onBlur={() => name !== saved && void repos.profile.update({ displayName: name })} placeholder="Seu nome" placeholderTextColor={colors.textFaint} />
      <Pressable style={styles.signOut} onPress={() => void signOutAndClear()}>
        <Text style={styles.signOutText}>Sair</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.xs, width: '100%', maxWidth: 720, alignSelf: 'center' },
  label: { color: colors.textMuted, fontSize: 12, textTransform: 'uppercase', marginTop: spacing.md },
  value: { color: colors.text, fontSize: 16 },
  ok: { color: colors.success },
  muted: { color: colors.textMuted },
  input: { backgroundColor: colors.surface, color: colors.text, borderRadius: radii.control, padding: spacing.md, fontSize: 16 },
  signOut: { marginTop: spacing.xl, padding: spacing.md, alignItems: 'center', borderRadius: radii.control, backgroundColor: colors.surface },
  signOutText: { color: colors.danger, fontWeight: '700' },
});
```

Run: `npx jest && npx tsc --noEmit && npx expo export --platform web` → Expected: tudo ok

- [ ] **Step 4: Commit**

```bash
git add src/data/DataProvider.tsx app
git commit -m "feat(sync): DataProvider com PowerSync conectado e Perfil mínimo"
```

---

### Task 8: Verificação real (manual)

**Goal:** Provar, contra serviços reais, que o schema funciona e que o sync faz ida e volta. É a única tarefa que exige Docker e contas no Supabase e no PowerSync.

**Files:**
- Modify: `docs/setup.md` (remover as linhas "Pendente" que forem resolvidas), `docs/superpowers/plans/notas-para-plano-2.md` (registrar o resultado)

**Acceptance Criteria:**
- [ ] `npx supabase start && npx supabase db reset && npx supabase test db` → `All tests successful.` Requer o Docker Desktop instalado. Corrija migrations ou testes que falharem, com commit.
- [ ] O projeto Supabase está criado na nuvem, `npx supabase db push` foi aplicado e as sync rules foram validadas e publicadas no dashboard do PowerSync. Quem cria contas e copia chaves é o usuário.
- [ ] Com `.env` preenchido e `npx expo start --web`: criar conta e entrar funciona; o Perfil mostra "Catálogo: 111 exercícios" e "Sincronizado".
- [ ] Editar o Nome, sair e entrar de novo (ou abrir em outro navegador) mostra o nome salvo, o que comprova o upload e o download.
- [ ] O formato real de `timestamptz` entregue pelo PowerSync foi conferido. Por exemplo, `SELECT finished_at FROM workouts LIMIT 1` no console do navegador ou nos logs, depois de criar um treino pelo SQL editor do Supabase. O resultado foi registrado nas notas. Se não for UTC, abra uma correção para `tsKey`.

**Verify:** As evidências de cada item ficam registradas em `docs/superpowers/plans/notas-para-plano-2.md`, na seção "Resultado da verificação".

**Steps:**

- [ ] **Step 1:** Rodar os testes do banco local (Docker) e corrigir o que falhar.
- [ ] **Step 2:** O usuário cria os projetos no Supabase e no PowerSync seguindo `docs/setup.md`. Depois roda `npx supabase link` e `npx supabase db push`, publica as sync rules e preenche o `.env`.
- [ ] **Step 3:** Testar na web: criar conta, ver o catálogo sincronizado, editar o nome, sair e entrar, e conferir o nome.
- [ ] **Step 4:** Conferir o formato do timestamp sincronizado.
- [ ] **Step 5:** Registrar as evidências e commitar:

```bash
git add docs
git commit -m "docs: verificação real do sync e do schema"
```

---

## Cobertura

| Origem | Onde |
|---|---|
| Spec §4: adaptador como único ponto acoplado | Tasks 0–2, 4 (porta `SqlDb`) |
| Spec §9: auth email/senha, sessão persistente | Task 6 |
| Spec §9: sync rules, escrita local, fila de upload, indicador | Tasks 4, 5, 7 |
| Spec §10: transitório × permanente | Task 5 |
| Spec §11.2: contrato contra o adaptador | Tasks 1–3 |
| Notas: timestamps do Postgres | Tasks 0, 2, 8 |
| Notas: `numeric` como `real`, arrays como JSON | Tasks 0, 1, 5 |
| Notas: índices locais | Task 0 (`INDEXES`) |
| Notas: `ProfileRepo` | Task 3 |
| Notas: Supabase local, sync rules no dashboard | Task 8 |

Fica para os Planos 3 e 4: todas as telas de treino, rotinas, histórico e exercícios; o timer com notificações (inclusive a tabela local-only `active_session`); e a troca do `newId` por `expo-crypto` no app.
