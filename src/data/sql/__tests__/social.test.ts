/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeSocialContract } from '@/data/repositories/contract/social-contract';

describeSocialContract('sql', async ({ userId, seedExercises: seed, isPrivate }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  if (isPrivate) await db.execute('INSERT INTO profiles (id, is_private) VALUES (?, 1)', [userId]);
  return createSqlRepos({ db, userId });
});
