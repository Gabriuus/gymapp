import { createMemoryRepos } from '@/data/memory';
import { describeAdminCatalogContract } from '@/data/repositories/contract/admin-catalog-contract';

describeAdminCatalogContract('memória', async ({ userId, seedExercises, role }) => createMemoryRepos({ userId, seedExercises, role }));
