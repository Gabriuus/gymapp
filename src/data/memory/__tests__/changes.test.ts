import { describeChangesContract } from '@/data/repositories/contract/changes-contract';
import { createMemoryRepos } from '@/data/memory';

describeChangesContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
