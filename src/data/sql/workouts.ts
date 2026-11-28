import type { NewWorkoutExercise, NewWorkoutSet, WorkoutDetail, WorkoutExercise, WorkoutSet } from '@/domain/types';
import type { WorkoutRepo } from '../repositories/types';
import { notFound } from './errors';
import { applyPatchSql } from './patch';
import {
  placeholders, toWorkout, toWorkoutExercise, toWorkoutSet,
  type WorkoutExerciseRow, type WorkoutRow, type WorkoutSetRow,
} from './rows';
import { toCanonicalIso, tsKey } from './timestamps';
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

/** Patch com os timestamps em forma canônica (`null` continua null). Rejeita valor inválido. */
function canonicalTimestamps(patch: object, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...patch };
  for (const key of keys) {
    const value = out[key];
    if (value !== undefined && value !== null) out[key] = toCanonicalIso(value as string);
  }
  return out;
}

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
      `SELECT ${WS_COLS} FROM workout_sets WHERE user_id = ? AND workout_exercise_id IN (${placeholders(ids.length)}) ORDER BY position, id`,
      [userId, ...ids],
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
      const values = canonicalTimestamps(patch, ['startedAt', 'finishedAt']);
      await db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workouts', id, 'Treino');
        await applyPatchSql(tx, 'workouts', id, userId, values, WORKOUT_PATCH);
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
      const values = canonicalTimestamps(patch, ['completedAt']);
      await db.writeTransaction(async (tx) => {
        await requireRow(tx, 'workout_sets', id, 'Série');
        await applyPatchSql(tx, 'workout_sets', id, userId, values, SET_PATCH);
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
