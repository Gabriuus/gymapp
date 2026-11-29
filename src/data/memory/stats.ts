import { isCompleted } from '@/domain/metrics';
import { byPosition, type CompletedSetRecord, type WorkoutDetail, type WorkoutExercise } from '@/domain/types';
import type { StatsRepo } from '../repositories/types';
import { clone, compareAsc, type MemoryStore } from './store';

export function memoryStatsRepo(store: MemoryStore): StatsRepo {
  /** Ocorrências do exercício no treino, por position. */
  const occurrences = (w: WorkoutDetail, exerciseId: string): WorkoutExercise[] =>
    w.exercises.filter((e) => e.exerciseId === exerciseId).sort(byPosition);

  /** Finalizados em finishedAt ASC, id ASC. */
  const finishedAsc = (excludeWorkoutId?: string) =>
    store.workouts
      .filter((w) => w.finishedAt !== null && w.id !== excludeWorkoutId)
      .sort((a, b) => compareAsc(a.finishedAt as string, b.finishedAt as string) || compareAsc(a.id, b.id));

  return {
    async completedSets(exerciseId, opts = {}) {
      const result: CompletedSetRecord[] = [];
      for (const w of finishedAsc(opts.excludeWorkoutId)) {
        for (const e of occurrences(w, exerciseId)) {
          for (const set of [...e.sets].sort(byPosition).filter(isCompleted)) {
            result.push({ workoutId: w.id, finishedAt: w.finishedAt as string, set: clone(set) });
          }
        }
      }
      return result;
    },

    async lastWorkoutSets(exerciseId, opts = {}) {
      for (const w of finishedAsc(opts.excludeWorkoutId).reverse()) {
        const found = occurrences(w, exerciseId);
        if (found.some((e) => e.sets.some(isCompleted))) {
          return clone([...found[0].sets].sort(byPosition));
        }
      }
      return [];
    },

    async lastExerciseNote(exerciseId, opts = {}) {
      for (const w of finishedAsc(opts.excludeWorkoutId).reverse()) {
        const note = occurrences(w, exerciseId)
          .map((e) => e.notes.trim())
          .find((n) => n !== '');
        if (note) return note;
      }
      return null;
    },
  };
}
