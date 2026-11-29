// Só para testes em Node (`/** @jest-environment node */`). Nunca importar no app.
import { DatabaseSync } from 'node:sqlite';
import type { Exercise } from '@/domain/types';
import { INDEXES, LOCAL_ONLY_TABLES, TABLES } from '../schema-def';
import type { SqlDb, SqlExecutor, SqlParam } from '../types';

export interface NodeSqliteOptions {
  /** Registra em `writes` o SQL de toda instrução que não é SELECT. */
  logWrites?: boolean;
}

export interface NodeSqliteDb extends SqlDb {
  /** SQL das escritas executadas, em ordem (só com `logWrites`; senão fica vazio). Pode ser zerado. */
  writes: string[];
}

/**
 * SQLite em memória com a disciplina do PowerSync: uma escrita por vez. `execute` fora de
 * `writeTransaction` entra na mesma fila como transação implícita de uma instrução. Leituras
 * fora de transação esperam a fila esvaziar (sem ocupá-la), então nunca veem escritas não
 * confirmadas. Dentro da transação, o executor `tx` roda direto.
 */
export function createNodeSqliteDb(opts: NodeSqliteOptions = {}): NodeSqliteDb {
  const db = new DatabaseSync(':memory:');
  for (const [table, columns] of [...Object.entries(TABLES), ...Object.entries(LOCAL_ONLY_TABLES)]) {
    const cols = Object.entries(columns).map(([name, type]) => `${name} ${type.toUpperCase()}`);
    db.exec(`CREATE TABLE ${table} (id TEXT PRIMARY KEY NOT NULL, ${cols.join(', ')})`);
  }
  for (const [table, indexes] of Object.entries(INDEXES)) {
    for (const [name, cols] of Object.entries(indexes ?? {})) {
      db.exec(`CREATE INDEX ${table}_${name} ON ${table} (${cols.join(', ')})`);
    }
  }

  const listeners = new Set<() => void>();
  const writes: string[] = [];
  let dirty = false;

  const notify = () => {
    if (!dirty) return;
    dirty = false;
    const snapshot = [...listeners];
    queueMicrotask(() => snapshot.forEach((listener) => listeners.has(listener) && listener()));
  };

  const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

  const tx: SqlExecutor = {
    async execute(sql, params: SqlParam[] = []) {
      db.prepare(sql).run(...params);
      if (!/^\s*select/i.test(sql)) {
        dirty = true;
        if (opts.logWrites) writes.push(sql);
      }
    },
    async getAll<T>(sql: string, params: SqlParam[] = []) {
      return db.prepare(sql).all(...params).map((row) => plain<T>(row));
    },
    async getOptional<T>(sql: string, params: SqlParam[] = []) {
      const row = db.prepare(sql).get(...params);
      return row === undefined ? null : plain<T>(row);
    },
  };

  // Nunca rejeita: cada job trata o próprio erro e o devolve só a quem o enfileirou.
  let queue: Promise<unknown> = Promise.resolve();

  /** Ocupa a fila: o próximo job só começa quando este termina. */
  const exclusive = <T>(job: () => Promise<T>): Promise<T> => {
    const next = queue.then(job);
    queue = next.catch(() => undefined);
    return next;
  };

  /** Espera a fila atual esvaziar, sem ocupá-la. */
  const afterPending = <T>(job: () => Promise<T>): Promise<T> => queue.then(job);

  const writeTransaction = <T>(fn: (tx: SqlExecutor) => Promise<T>): Promise<T> =>
    exclusive(async () => {
      db.exec('BEGIN');
      try {
        const result = await fn(tx);
        db.exec('COMMIT');
        notify();
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        dirty = false;
        throw error;
      }
    });

  return {
    execute: (sql, params) => writeTransaction((t) => t.execute(sql, params)),
    getAll: <T>(sql: string, params?: SqlParam[]) => afterPending(() => tx.getAll<T>(sql, params)),
    getOptional: <T>(sql: string, params?: SqlParam[]) => afterPending(() => tx.getOptional<T>(sql, params)),
    writeTransaction,
    writes,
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

/** Define o papel do usuário como se tivesse vindo do sync (o app nunca escreve `role`). */
export async function seedRole(db: SqlDb, userId: string, role: 'user' | 'admin'): Promise<void> {
  await db.execute('INSERT INTO profiles (id, role) VALUES (?, ?)', [userId, role]);
}
