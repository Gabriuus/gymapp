import { createMemoryRepos } from '@/data/memory';
import { describeExerciseEditContract } from '@/data/repositories/contract/exercise-edit-contract';

describeExerciseEditContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
