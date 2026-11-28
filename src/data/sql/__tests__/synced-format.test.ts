/** @jest-environment node */
import { createSqlRepos } from '@/data/sql';
import { createNodeSqliteDb, seedExercises } from '@/data/sql/testing/node-sqlite';
import { BENCH_ID, GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import type { SqlDb } from '@/data/sql/types';

/** Simula linhas vindas do sync: timestamps no formato textual do Postgres. */
async function syncedWorkout(db: SqlDb, id: string, startedAt: string, finishedAt: string | null, completedAt: string | null) {
  await db.execute('INSERT INTO workouts (id, user_id, routine_id, name, notes, started_at, finished_at) VALUES (?, ?, NULL, ?, ?, ?, ?)', [id, USER_ID, id, '', startedAt, finishedAt]);
  await db.execute('INSERT INTO workout_exercises (id, user_id, workout_id, exercise_id, position, superset_group, rest_seconds, notes) VALUES (?, ?, ?, ?, 0, NULL, NULL, ?)', [`${id}-e`, USER_ID, id, BENCH_ID, '']);
  await db.execute('INSERT INTO workout_sets (id, user_id, workout_exercise_id, position, set_type, weight_kg, reps, duration_s, distance_m, rpe, completed_at) VALUES (?, ?, ?, 0, ?, ?, ?, NULL, NULL, NULL, ?)', [`${id}-s`, USER_ID, `${id}-e`, 'normal', 80, 8, completedAt]);
}

describe('sql — linhas sincronizadas com timestamp do Postgres', () => {
  it('ordena pelo instante e devolve forma canônica', async () => {
    const db = createNodeSqliteDb();
    await seedExercises(db, GLOBAL_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    await syncedWorkout(db, 'w-a', '2026-11-26 09:00:00Z', '2026-11-26 10:00:00Z', '2026-11-26 09:30:00Z');
    await syncedWorkout(db, 'w-b', '2026-11-26 09:00:00Z', '2026-11-26 10:00:00.500+00', '2026-11-26 09:30:00+00');
    await syncedWorkout(db, 'w-c', '2026-11-26 09:00:00Z', '2026-11-26T09:59:59.999Z', '2026-11-26T09:30:00.000Z');
    // Mesmo instante de w-a (o cursor abaixo), em outro formato textual e com id menor.
    await syncedWorkout(db, 'w-0', '2026-11-26 09:00:00Z', '2026-11-26 10:00:00.000+0000', null);

    const all = await repos.workouts.listFinished({ limit: 10 });
    expect(all.map((w) => w.id)).toEqual(['w-b', 'w-a', 'w-0', 'w-c']);
    expect(all[0].finishedAt).toBe('2026-11-26T10:00:00.500Z');

    const page2 = await repos.workouts.listFinished({ limit: 10, before: { finishedAt: '2026-11-26T10:00:00.000Z', id: 'w-a' } });
    expect(page2.map((w) => w.id)).toEqual(['w-0', 'w-c']);

    const last = await repos.stats.lastWorkoutSets(BENCH_ID);
    expect(last.map((s) => s.id)).toEqual(['w-b-s']);
    expect(last[0].completedAt).toBe('2026-11-26T09:30:00.000Z');
  });

  it('getActive usa o instante de started_at', async () => {
    const db = createNodeSqliteDb();
    await seedExercises(db, GLOBAL_EXERCISES);
    const repos = createSqlRepos({ db, userId: USER_ID });
    await syncedWorkout(db, 'w-old', '2026-11-26T10:00:00.000Z', null, null);
    await syncedWorkout(db, 'w-new', '2026-11-26 10:00:00.250+00', null, null);
    expect((await repos.workouts.getActive())?.id).toBe('w-new');
  });
});
