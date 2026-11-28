import { describeWorkoutContract } from '@/data/repositories/contract/workout-contract';
import { createMemoryRepos } from '@/data/memory';

describeWorkoutContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
