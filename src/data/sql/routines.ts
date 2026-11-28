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
