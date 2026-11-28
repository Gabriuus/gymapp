/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import type { ReposFactory } from '@/data/repositories/types';
import { describeWorkoutContract } from '@/data/repositories/contract/workout-contract';
import { describeStatsContract } from '@/data/repositories/contract/stats-contract';
import { describeChangesContract } from '@/data/repositories/contract/changes-contract';

const factory: ReposFactory = async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
};

describeWorkoutContract('sql', factory);
describeStatsContract('sql', factory);
describeChangesContract('sql', factory);
