import { createMemoryRepos } from '@/data/memory';
import { describeExerciseNotesContract } from '@/data/repositories/contract/exercise-notes-contract';

describeExerciseNotesContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
