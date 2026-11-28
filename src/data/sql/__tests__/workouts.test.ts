/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import type { ReposFactory } from '@/data/repositories/types';
import { describeWorkoutContract } from '@/data/repositories/contract/workout-contract';
import { describeStatsContract } from '@/data/repositories/contract/stats-contract';
import { describeChangesContract } from '@/data/repositories/contract/changes-contract';
import { BENCH_ID, GLOBAL_EXERCISES, OTHER_USER_ID, USER_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';

const factory: ReposFactory = async ({ userId, seedExercises: seed }) => {
  const db = createNodeSqliteDb();
  await seedExercises(db, seed);
  return createSqlRepos({ db, userId });
};

describeWorkoutContract('sql', factory);
describeStatsContract('sql', factory);
describeChangesContract('sql', factory);

describe('sql — escopo por usuário em séries', () => {
  it('série de outro usuário sob o mesmo workout_exercise_id não aparece em get nem nas estatísticas', async () => {
    const db = createNodeSqliteDb();
    await seedExercises(db, GLOBAL_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    const older = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 60, reps: 8, done: true }]);
    // O treino mais recente só tem série não concluída; a alheia concluída não pode elegê-lo.
    const newer = await finishedWorkout(repos, '2026-11-25T10:00:00.000Z', BENCH_ID, [{ weightKg: 70, reps: 5, done: false }]);
    const olderDetail = (await repos.workouts.get(older))!;
    const newerDetail = (await repos.workouts.get(newer))!;
    for (const w of [olderDetail, newerDetail]) {
      await db.execute(
        'INSERT INTO workout_sets (id, user_id, workout_exercise_id, position, set_type, weight_kg, reps, duration_s, distance_m, rpe, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?)',
        [`alheia-${w.id}`, OTHER_USER_ID, w.exercises[0].id, 0, 'normal', 200, 1, '2026-11-25T10:00:00.000Z'],
      );
    }

    expect(await repos.workouts.get(older)).toEqual(olderDetail);
    expect(await repos.workouts.get(newer)).toEqual(newerDetail);
    expect((await repos.stats.completedSets(BENCH_ID)).map((r) => r.set.id)).toEqual([olderDetail.exercises[0].sets[0].id]);
    expect((await repos.stats.lastWorkoutSets(BENCH_ID)).map((s) => s.id)).toEqual([olderDetail.exercises[0].sets[0].id]);
  });
});

describe('sql — timestamps de patch são canonicalizados', () => {
  async function setup(logWrites = false) {
    const db = createNodeSqliteDb({ logWrites });
    await seedExercises(db, GLOBAL_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{ weightKg: 80, reps: 8 }] }] });
    return { db, repos, w };
  }

  it('grava e devolve a forma canônica', async () => {
    const { db, repos, w } = await setup();
    const setId = w.exercises[0].sets[0].id;
    await repos.workouts.update(w.id, { startedAt: '2026-11-26 09:00:00Z', finishedAt: '2026-11-26 10:00:00Z' });
    await repos.workouts.updateSet(setId, { completedAt: '2026-11-26 10:00:00Z' });
    expect(await db.getOptional('SELECT started_at, finished_at FROM workouts WHERE id = ?', [w.id]))
      .toEqual({ started_at: '2026-11-26T09:00:00.000Z', finished_at: '2026-11-26T10:00:00.000Z' });
    expect(await db.getOptional('SELECT completed_at FROM workout_sets WHERE id = ?', [setId])).toEqual({ completed_at: '2026-11-26T10:00:00.000Z' });
    const got = (await repos.workouts.get(w.id))!;
    expect(got.finishedAt).toBe('2026-11-26T10:00:00.000Z');
    expect(got.exercises[0].sets[0].completedAt).toBe('2026-11-26T10:00:00.000Z');

    await repos.workouts.update(w.id, { finishedAt: null });
    await repos.workouts.updateSet(setId, { completedAt: null });
    expect((await repos.workouts.get(w.id))!.finishedAt).toBeNull();
    expect((await repos.workouts.get(w.id))!.exercises[0].sets[0].completedAt).toBeNull();
  });

  it('rejeita timestamp inválido', async () => {
    const { repos, w } = await setup();
    await expect(repos.workouts.update(w.id, { finishedAt: 'ontem' })).rejects.toThrow();
    await expect(repos.workouts.updateSet(w.exercises[0].sets[0].id, { completedAt: '2026-11-26 07:00:00-03' })).rejects.toThrow();
    expect((await repos.workouts.get(w.id))!.finishedAt).toBeNull();
  });

  it('patch sem mudança não escreve; só as colunas alteradas entram no UPDATE', async () => {
    const { db, repos, w } = await setup(true);
    const setId = w.exercises[0].sets[0].id;
    db.writes.length = 0;
    await repos.workouts.updateSet(setId, { reps: 8 });
    expect(db.writes).toEqual([]);
    await repos.workouts.updateSet(setId, { reps: 8, weightKg: 82.5 });
    expect(db.writes).toEqual(['UPDATE workout_sets SET weight_kg = ? WHERE id = ? AND user_id = ?']);
  });
});
