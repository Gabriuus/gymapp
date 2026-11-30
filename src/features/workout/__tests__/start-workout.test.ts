import { BENCH_ID, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import type { RoutineDetail } from '@/domain/types';
import {
  defaultWorkoutName, discardWorkout, forgetTargets, loadTargets, startEmptyWorkout, startRoutineWorkout,
} from '@/features/workout/start-workout';
import { createFakeRestNotifier } from '@/testing/fake-rest-notifier';
import { testRepos } from '@/testing/render';

const routine = (reps: number): RoutineDetail => ({
  id: 'r1', name: 'Push', notes: '', position: 0,
  exercises: [
    { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: 1, restSeconds: 120, notes: '', sets: [
      { id: 'rs1', position: 0, setType: 'warmup', targetWeightKg: 40, targetReps: reps, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
      { id: 'rs2', position: 1, setType: 'normal', targetWeightKg: 60, targetReps: reps, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
    ] },
    { id: 're2', exerciseId: PULLUP_ID, position: 1, supersetGroup: 1, restSeconds: null, notes: '', sets: [
      { id: 'rs3', position: 0, setType: 'normal', targetWeightKg: null, targetReps: reps, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
    ] },
  ],
});

describe('start-workout', () => {
  it('nome padrão pelo período do dia', () => {
    expect(defaultWorkoutName(new Date(2026, 10, 28, 9, 0))).toBe('Treino da manhã');
    expect(defaultWorkoutName(new Date(2026, 10, 28, 14, 0))).toBe('Treino da tarde');
    expect(defaultWorkoutName(new Date(2026, 10, 28, 20, 0))).toBe('Treino da noite');
  });

  it('treino vazio', async () => {
    const repos = testRepos();
    const w = await startEmptyWorkout(repos, new Date(2026, 10, 28, 20, 0));
    expect(w).toMatchObject({ name: 'Treino da noite', routineId: null, finishedAt: null, exercises: [] });
  });

  it('por rotina: copia a estrutura e congela os alvos', async () => {
    const repos = testRepos();
    await repos.routines.save(routine(10));
    const w = await startRoutineWorkout(repos, 'r1');
    expect(w.name).toBe('Push');
    expect(w.routineId).toBe('r1');
    expect(w.exercises.map((e) => [e.exerciseId, e.supersetGroup, e.restSeconds, e.sets.map((s) => s.setType)])).toEqual([
      [BENCH_ID, 1, 120, ['warmup', 'normal']],
      [PULLUP_ID, 1, null, ['normal']],
    ]);
    expect(w.exercises[0].sets[1].weightKg).toBeNull();

    await repos.routines.save(routine(5));
    const frozen = await loadTargets(repos, w);
    expect(frozen[w.exercises[0].id]?.[1]).toEqual({ weightKg: 60, reps: 10, durationS: null, distanceM: null, repsMax: null });

    forgetTargets(w.id); // simula o app reiniciado
    const reread = await loadTargets(repos, w);
    expect(reread[w.exercises[1].id]?.[0]).toEqual({ weightKg: null, reps: 5, durationS: null, distanceM: null, repsMax: null });
  });

  it('rotina inexistente rejeita', async () => {
    await expect(startRoutineWorkout(testRepos(), 'nada')).rejects.toThrow('Rotina não encontrada');
  });

  it('descartar apaga o treino e só encerra o descanso dele', async () => {
    const repos = testRepos();
    const notifier = createFakeRestNotifier();
    const a = await startEmptyWorkout(repos);
    const b = await startEmptyWorkout(repos);
    await repos.restTimer.set({ workoutId: b.id, restEndsAt: '2026-11-28T10:01:30.000Z' });

    await discardWorkout(repos, notifier, a.id);
    expect(await repos.workouts.get(a.id)).toBeNull();
    expect(await repos.restTimer.get()).not.toBeNull();
    expect(notifier.calls).toEqual([]);

    await discardWorkout(repos, notifier, b.id);
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.calls).toEqual(['cancel']);
  });
});
