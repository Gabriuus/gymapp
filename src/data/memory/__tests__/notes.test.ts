import { createMemoryRepos } from '@/data/memory';
import { describeNotesContract } from '@/data/repositories/contract/notes-contract';

describeNotesContract('memória', async ({ userId, seedExercises }) => createMemoryRepos({ userId, seedExercises }));
