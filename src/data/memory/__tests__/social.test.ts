import { createMemoryRepos } from '@/data/memory';
import { describeSocialContract } from '@/data/repositories/contract/social-contract';

describeSocialContract('memória', async ({ userId, seedExercises, isPrivate }) => createMemoryRepos({ userId, seedExercises, isPrivate }));
