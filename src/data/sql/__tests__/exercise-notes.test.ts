/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { describeExerciseNotesContract } from '@/data/repositories/contract/exercise-notes-contract';
import { deterministicUuid } from '@/domain/deterministic-id';
import { BENCH_ID, SEED_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';

describeExerciseNotesContract('sql', async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
});

describe('sql — id da nota fixa', () => {
  it('a linha usa o id determinístico de (usuário, exercício)', async () => {
    const db = createNodeSqliteDb();
    await seedExercises(db, SEED_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    await repos.exerciseNotes.set(BENCH_ID, 'a');
    const row = await db.getOptional<{ id: string; user_id: string }>('SELECT id, user_id FROM exercise_notes');
    expect(row).toEqual({ id: deterministicUuid(`exercise-note:${USER_ID}:${BENCH_ID}`), user_id: USER_ID });
  });
});
