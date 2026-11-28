import type { Exercise } from '@/domain/types';
import type { Repos } from '../repositories/types';
import { memoryExerciseRepo } from './exercises';
import { memoryRoutineRepo } from './routines';
import { clone, uuidv4, type MemoryStore } from './store';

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
    workouts: undefined as unknown as Repos['workouts'], // implementado na Task 7
    stats: undefined as unknown as Repos['stats'], // implementado na Task 7
  };
}
