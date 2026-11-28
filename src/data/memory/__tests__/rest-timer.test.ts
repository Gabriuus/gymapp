import { createMemoryRepos } from '@/data/memory';
import { describeRestTimerContract } from '@/data/repositories/contract/rest-timer-contract';

describeRestTimerContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
