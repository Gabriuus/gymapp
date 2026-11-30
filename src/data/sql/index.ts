import { newId as defaultNewId } from '@/domain/id';
import type { Repos } from '../repositories/types';
import { sqlExerciseNoteRepo } from './exercise-notes';
import { sqlExerciseRepo } from './exercises';
import { sqlProfileRepo } from './profile';
import { sqlRestTimerRepo } from './rest-timer';
import { sqlRoutineRepo } from './routines';
import { sqlStatsRepo } from './stats';
import type { SqlDb } from './types';
import { sqlWorkoutRepo } from './workouts';

export interface SqlReposOptions {
  db: SqlDb;
  userId: string;
  newId?: () => string;
  now?: () => Date;
}

export function createSqlRepos(opts: SqlReposOptions): Repos {
  const newId = opts.newId ?? defaultNewId;
  const now = opts.now ?? (() => new Date());
  return {
    exercises: sqlExerciseRepo(opts.db, opts.userId, newId, now),
    exerciseNotes: sqlExerciseNoteRepo(opts.db, opts.userId),
    routines: sqlRoutineRepo(opts.db, opts.userId),
    workouts: sqlWorkoutRepo(opts.db, opts.userId, newId, now),
    stats: sqlStatsRepo(opts.db, opts.userId),
    profile: sqlProfileRepo(opts.db, opts.userId),
    restTimer: sqlRestTimerRepo(opts.db),
    subscribe: (listener) => opts.db.onChange(listener),
  };
}
