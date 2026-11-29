/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeExerciseEditContract } from '@/data/repositories/contract/exercise-edit-contract';

describeExerciseEditContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});
