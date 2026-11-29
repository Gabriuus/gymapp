import { createMemoryRepos } from '@/data/memory';
import { describeCoachingContract } from '@/data/repositories/contract/coaching-contract';

describeCoachingContract('memória', async ({ userId, seedExercises, role, username, coachedRoutines = [] }) =>
  createMemoryRepos({
    userId,
    seedExercises,
    role,
    username,
    seedRoutines: coachedRoutines.map((c) => c.detail),
    routineCoaches: Object.fromEntries(coachedRoutines.map((c) => [c.detail.id, c.coachId])),
  }));
