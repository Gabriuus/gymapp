import type { Exercise } from '@/domain/types';
import type { Repos } from '../repositories/types';
import { memoryExerciseRepo } from './exercises';
import { memoryRoutineRepo } from './routines';
import { memoryStatsRepo } from './stats';
import { clone, uuidv4, type MemoryStore } from './store';
import { memoryWorkoutRepo } from './workouts';

export interface MemoryReposOptions {
  userId: string;
  seedExercises?: Exercise[];
  now?: () => Date;
  newId?: () => string;
}

export function createMemoryRepos(opts: MemoryReposOptions): Repos {
  const store: MemoryStore = {
    userId: opts.userId,
    now: opts.now ?? (() => new Date()),
    newId: opts.newId ?? uuidv4,
    exercises: clone(opts.seedExercises ?? []),
    routines: [],
    workouts: [],
  };
  return {
    exercises: memoryExerciseRepo(store),
    routines: memoryRoutineRepo(store),
    workouts: memoryWorkoutRepo(store),
    stats: memoryStatsRepo(store),
  };
}
