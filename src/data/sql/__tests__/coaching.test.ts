/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises, seedRole } from '@/data/sql/testing/node-sqlite';
import { describeCoachingContract } from '@/data/repositories/contract/coaching-contract';

describeCoachingContract('sql', async ({ userId, seedExercises: seed, role, username, coachedRoutines = [] }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  if (role) await seedRole(db, userId, role);
  if (username) await db.execute('INSERT INTO profiles (id, username) VALUES (?, ?)', [userId, username]);
  const repos = createSqlRepos({ db, userId });
  for (const c of coachedRoutines) {
    await repos.routines.save(c.detail);
    await db.execute('UPDATE routines SET coach_id = ? WHERE id = ?', [c.coachId, c.detail.id]);
  }
  return repos;
});
