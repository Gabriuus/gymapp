import type { AbstractPowerSyncDatabase } from '@powersync/common';
import { LOCAL_ONLY_TABLES, TABLES } from '../sql/schema-def';
import type { SqlDb, SqlExecutor, SqlParam } from '../sql/types';

/** O que `AbstractPowerSyncDatabase` e o `Transaction` do PowerSync têm em comum. */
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

/** Sincronizadas + local-only: o timer de descanso também precisa acordar o `useLiveQuery`. */
const WATCHED_TABLES = [...Object.keys(TABLES), ...Object.keys(LOCAL_ONLY_TABLES)];

/** `SqlDb` sobre o PowerSync. `writeTransaction` do PowerSync faz commit ao resolver e rollback ao rejeitar. */
export function powerSyncSqlDb(db: AbstractPowerSyncDatabase): SqlDb {
  return {
    ...wrap(db),
    writeTransaction: (fn) => db.writeTransaction((tx) => fn(wrap(tx))),
    onChange(listener) {
      // O dispose devolvido por `db.onChange(handler, options)` só remove o listener de tabelas; um flush
      // já agendado pelo throttle ainda dispararia. Abortar o `signal` também descarta o executor e
      // bloqueia o flush pendente, e a flag cobre qualquer callback que já esteja em voo.
      const controller = new AbortController();
      let active = true;
      db.onChange(
        { onChange: () => { if (active) listener(); } },
        { tables: WATCHED_TABLES, signal: controller.signal, throttleMs: 30 },
      );
      return () => {
        active = false;
        controller.abort();
      };
    },
  };
}
