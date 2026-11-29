import { BENCH_ID, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout, finishedWorkoutWith } from '@/data/repositories/contract/helpers';
import { computeSummary, formatRecordValue, recordLabel } from '@/features/workout/summary';
import { testRepos } from '@/testing/render';

describe('computeSummary', () => {
  it('números do treino e recordes batidos', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-27T11:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const id = await finishedWorkoutWith(repos, '2026-11-28T11:05:00.000Z', [
      {
        exerciseId: BENCH_ID,
        sets: [
          { weightKg: 100, reps: 1, done: true, setType: 'warmup' },
          { weightKg: 85, reps: 8, done: true },
          { weightKg: 90, reps: 3, done: false },
        ],
      },
      { exerciseId: PULLUP_ID, sets: [{ weightKg: 0, reps: 10, done: true }] },
    ]);
    await repos.workouts.update(id, { startedAt: '2026-11-28T10:00:00.000Z' });

    const s = await computeSummary(repos, id);
    expect(s).toMatchObject({ name: 'Treino', durationS: 3900, volumeKg: 680, completedSets: 3, recordCount: 3, unit: 'metric' });
    expect(s?.exercises.map((e) => [e.name, e.records.map((r) => r.kind)])).toEqual([
      ['Supino reto (barra)', ['max_weight', 'max_e1rm', 'max_set_volume']],
      ['Barra fixa', []],
    ]);
    expect(s?.exercises[0].records[0]).toEqual({ kind: 'max_weight', label: 'Maior carga', value: '85 kg' });
  });

  it('um treino posterior mais pesado não apaga o recorde deste', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-27T11:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const id = await finishedWorkout(repos, '2026-11-28T11:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-29T11:00:00.000Z', BENCH_ID, [{ weightKg: 100, reps: 8, done: true }]);
    const s = await computeSummary(repos, id);
    expect(s?.exercises[0].records.map((r) => r.kind)).toEqual(['max_weight', 'max_e1rm', 'max_set_volume']);
  });

  it('null para treino inexistente ou em andamento', async () => {
    const repos = testRepos();
    const w = await repos.workouts.start({ name: 'X', routineId: null, exercises: [] });
    expect(await computeSummary(repos, w.id)).toBeNull();
    expect(await computeSummary(repos, 'nada')).toBeNull();
  });
});

describe('rótulos e valores', () => {
  it('rótulo depende do tracking_type', () => {
    expect(recordLabel('max_weight', 'weight_reps')).toBe('Maior carga');
    expect(recordLabel('max_weight', 'bodyweight_reps')).toBe('Maior carga extra');
    expect(recordLabel('best_pace', 'distance_duration')).toBe('Melhor ritmo');
  });

  it('formata na unidade do perfil', () => {
    expect(formatRecordValue('max_weight', 85, 'metric')).toBe('85 kg');
    expect(formatRecordValue('max_reps', 12, 'metric')).toBe('12 reps');
    expect(formatRecordValue('max_duration', 90, 'metric')).toBe('1:30');
    expect(formatRecordValue('max_distance', 5000, 'metric')).toBe('5 km');
    expect(formatRecordValue('best_pace', 300, 'metric')).toBe('5:00 /km');
  });
});
