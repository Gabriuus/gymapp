import { newId } from '@/domain/id';
import type { Exercise } from '@/domain/types';
import type { Repos, UserRole } from '../repositories/types';
import { memoryExerciseRepo } from './exercises';
import { memoryProfileRepo } from './profile';
import { memoryRestTimerRepo } from './rest-timer';
import { memoryRoutineRepo } from './routines';
import { memoryStatsRepo } from './stats';
import { clone, type MemoryStore } from './store';
import { memoryWorkoutRepo } from './workouts';

export interface MemoryReposOptions {
  userId: string;
  seedExercises?: Exercise[];
  now?: () => Date;
  newId?: () => string;
  role?: UserRole;
}

export function createMemoryRepos(opts: MemoryReposOptions): Repos {
  const listeners = new Set<() => void>();
  const store: MemoryStore = {
    userId: opts.userId,
    role: opts.role,
    now: opts.now ?? (() => new Date()),
    newId: opts.newId ?? newId,
    exercises: clone(opts.seedExercises ?? []),
    routines: [],
    workouts: [],
    changed: () => {
      for (const listener of [...listeners]) listener();
    },
  };
  return {
    exercises: memoryExerciseRepo(store),
    routines: memoryRoutineRepo(store),
    workouts: memoryWorkoutRepo(store),
    stats: memoryStatsRepo(store),
    profile: memoryProfileRepo(store),
    restTimer: memoryRestTimerRepo(store),
    subscribe(listener) {
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
  };
}
