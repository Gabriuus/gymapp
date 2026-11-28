import { describeStatsContract } from '@/data/repositories/contract/stats-contract';
import { createMemoryRepos } from '@/data/memory';

describeStatsContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
