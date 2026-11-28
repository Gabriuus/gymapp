import { describeProfileContract } from '@/data/repositories/contract/profile-contract';
import { createMemoryRepos } from '@/data/memory';

describeProfileContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
