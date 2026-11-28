import { isCompleted } from '@/domain/metrics';
import { byPosition, type CompletedSetRecord, type WorkoutDetail, type WorkoutSet } from '@/domain/types';
import type { StatsRepo } from '../repositories/types';
import { clone, type MemoryStore } from './store';

export function memoryStatsRepo(store: MemoryStore): StatsRepo {
  const completedSetsIn = (w: WorkoutDetail, exerciseId: string): WorkoutSet[] =>
    [...w.exercises]
      .sort(byPosition)
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => [...e.sets].sort(byPosition))
      .filter(isCompleted);

  const finishedAsc = (excludeWorkoutId?: string) =>
    store.workouts
      .filter((w) => w.finishedAt !== null && w.id !== excludeWorkoutId)
      .sort((a, b) => (a.finishedAt as string).localeCompare(b.finishedAt as string));

  return {
    async completedSets(exerciseId, opts = {}) {
      const result: CompletedSetRecord[] = [];
      for (const w of finishedAsc(opts.excludeWorkoutId)) {
        for (const set of completedSetsIn(w, exerciseId)) {
          result.push({ workoutId: w.id, finishedAt: w.finishedAt as string, set: clone(set) });
        }
      }
      return result;
    },

    async lastWorkoutSets(exerciseId, opts = {}) {
      const workouts = finishedAsc(opts.excludeWorkoutId).reverse();
      for (const w of workouts) {
        const sets = completedSetsIn(w, exerciseId);
        if (sets.length > 0) return clone(sets);
      }
      return [];
    },
  };
}
