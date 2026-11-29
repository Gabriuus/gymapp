import type { StatsRepo } from '../repositories/types';
import { toWorkoutSet, type WorkoutSetRow } from './rows';
import { toCanonicalIso, tsKey } from './timestamps';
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
         WHERE w.user_id = ? AND we.user_id = w.user_id AND s.user_id = w.user_id AND we.exercise_id = ? AND w.finished_at IS NOT NULL AND s.completed_at IS NOT NULL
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
             WHERE we.workout_id = w.id AND we.user_id = w.user_id AND s.user_id = w.user_id
               AND we.exercise_id = ? AND s.completed_at IS NOT NULL)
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
        `SELECT ${S_COLS} FROM workout_sets s WHERE s.workout_exercise_id = ? AND s.user_id = ? ORDER BY s.position, s.id`,
        [first.id, userId],
      );
      return rows.map(toWorkoutSet);
    },

    async lastExerciseNote(exerciseId, opts = {}) {
      const exclude = opts.excludeWorkoutId ?? null;
      const row = await db.getOptional<{ notes: string }>(
        `SELECT we.notes FROM workout_exercises we
         JOIN workouts w ON w.id = we.workout_id
         WHERE w.user_id = ? AND we.user_id = w.user_id AND we.exercise_id = ? AND w.finished_at IS NOT NULL
           AND (? IS NULL OR w.id <> ?) AND TRIM(COALESCE(we.notes, '')) <> ''
         ORDER BY ${tsKey('w.finished_at')} DESC, w.id DESC, we.position, we.id
         LIMIT 1`,
        [userId, exerciseId, exclude, exclude],
      );
      return row ? row.notes.trim() : null;
    },
  };
}
