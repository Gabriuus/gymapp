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
    // As tabelas do PowerSync são views (sem ON CONFLICT): lê antes de escolher entre UPDATE e INSERT.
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
