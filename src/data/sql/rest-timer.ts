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
