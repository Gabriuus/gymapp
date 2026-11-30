import { newId } from '@/domain/id';
import type { Exercise, RoutineDetail, WorkoutDetail } from '@/domain/types';
import type { Profile, Repos, UserRole } from '../repositories/types';
import { memoryExerciseNoteRepo } from './exercise-notes';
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
  username?: string;
  isPrivate?: boolean;
  /** Cópia inicial (área do aluno, testes). */
  seedRoutines?: RoutineDetail[];
  seedWorkouts?: WorkoutDetail[];
  routineCoaches?: Record<string, string>;
  profile?: Profile;
}

export function createMemoryRepos(opts: MemoryReposOptions): Repos {
  const listeners = new Set<() => void>();
  const store: MemoryStore = {
    userId: opts.userId,
    role: opts.role,
    now: opts.now ?? (() => new Date()),
    newId: opts.newId ?? newId,
    exercises: clone(opts.seedExercises ?? []),
    routines: clone(opts.seedRoutines ?? []),
    workouts: clone(opts.seedWorkouts ?? []),
    username: opts.username,
    isPrivate: opts.isPrivate,
    routineCoaches: { ...(opts.routineCoaches ?? {}) },
    profile: opts.profile ? clone(opts.profile) : undefined,
    exerciseNotes: {},
    changed: () => {
      for (const listener of [...listeners]) listener();
    },
  };
  return {
    exercises: memoryExerciseRepo(store),
    exerciseNotes: memoryExerciseNoteRepo(store),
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
