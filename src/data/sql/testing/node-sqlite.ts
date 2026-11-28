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
