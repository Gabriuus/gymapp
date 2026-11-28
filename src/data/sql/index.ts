import { newId as defaultNewId } from '@/domain/id';
import type { Repos } from '../repositories/types';
import { sqlExerciseRepo } from './exercises';
import { sqlRoutineRepo } from './routines';
import type { SqlDb } from './types';

export interface SqlReposOptions {
  db: SqlDb;
  userId: string;
  newId?: () => string;
  now?: () => Date;
}

export function createSqlRepos(opts: SqlReposOptions): Repos {
  const newId = opts.newId ?? defaultNewId;
  return {
    exercises: sqlExerciseRepo(opts.db, opts.userId, newId),
    routines: sqlRoutineRepo(opts.db, opts.userId),
    workouts: undefined as unknown as Repos['workouts'], // Task 2
    stats: undefined as unknown as Repos['stats'], // Task 2
    subscribe: (listener) => opts.db.onChange(listener),
  };
}
