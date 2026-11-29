/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises, seedRole } from '@/data/sql/testing/node-sqlite';
import { describeAdminCatalogContract } from '@/data/repositories/contract/admin-catalog-contract';

describeAdminCatalogContract('sql', async ({ userId, seedExercises: seed, role }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  if (role) await seedRole(db, userId, role);
  return createSqlRepos({ db, userId });
});
