/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeRestTimerContract } from '@/data/repositories/contract/rest-timer-contract';

describeRestTimerContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});
