import { describeCatalogContract } from '@/data/repositories/contract/catalog-contract';
import { createMemoryRepos } from '@/data/memory';

describeCatalogContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
