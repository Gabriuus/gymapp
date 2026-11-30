import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import type { Repos } from '@/data/repositories/types';
import type { RoutineSet } from '@/domain/types';
import { startEmptyWorkout, startRoutineWorkout } from '@/features/workout/start-workout';
import { useActiveWorkout } from '@/features/workout/useActiveWorkout';
import { createFakeRestNotifier, type FakeRestNotifier } from '@/testing/fake-rest-notifier';
import { TestProviders, testRepos } from '@/testing/render';

const NOW = new Date('2026-11-28T10:00:00.000Z');
const clock = () => NOW;
const PLANK = GLOBAL_EXERCISES[2];

const target = (id: string, position: number, weight: number | null, reps: number | null): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: weight, targetReps: reps, targetRepsMax: null, targetDurationS: null, targetDistanceM: null,
});

async function mount(repos: Repos, workoutId: string, notifier: FakeRestNotifier) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TestProviders repos={repos} notifier={notifier}>{children}</TestProviders>
  );
  const hook = await renderHook(() => useActiveWorkout(workoutId, { now: clock }), { wrapper });
  await waitFor(() => expect(hook.result.current.workout).not.toBeNull());
  return hook;
}

/** Supino (2 séries, alvo 60×10, descanso 120) + barra fixa (1 série, alvo 12 reps, descanso 60) em supersérie. */
async function supersetSetup() {
  const repos = testRepos({ now: clock });
  await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
  await repos.routines.save({
    id: 'r1', name: 'Push', notes: '', position: 0,
    exercises: [
      { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: 1, restSeconds: 120, notes: '', sets: [target('a', 0, 60, 10), target('b', 1, 60, 10)] },
      { id: 're2', exerciseId: PULLUP_ID, position: 1, supersetGroup: 1, restSeconds: 60, notes: '', sets: [target('c', 0, null, 12)] },
    ],
  });
  const workout = await startRoutineWorkout(repos, 'r1');
  const notifier = createFakeRestNotifier();
  const hook = await mount(repos, workout.id, notifier);
  return { repos, workout, notifier, ...hook };
}

describe('useActiveWorkout', () => {
  it('placeholders: anterior primeiro, depois o alvo congelado no início', async () => {
    const { result, repos } = await supersetSetup();
    const [bench, pullup] = result.current.exercises;
    expect(bench.rows[0].placeholder).toMatchObject({ weightKg: 80, reps: 8 });
    expect(bench.rows[1].placeholder).toMatchObject({ weightKg: 60, reps: 10 });
    expect(pullup.rows[0].placeholder).toMatchObject({ reps: 12 });

    const routine = await repos.routines.get('r1');
    await act(async () => {
      await repos.routines.save({ ...routine!, exercises: routine!.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, targetReps: 5 })) })) });
    });
    await act(async () => {
      await result.current.actions.cycleSetType(bench.rows[0].set.id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].badge).toBe('A'));
    expect(result.current.exercises[1].rows[0].placeholder).toMatchObject({ reps: 12 });
  });

  it('✓ aceita o placeholder e o descanso respeita a supersérie', async () => {
    const { result, repos, workout, notifier } = await supersetSetup();
    const ids = () => ({
      bench0: result.current.exercises[0].rows[0].set.id,
      bench1: result.current.exercises[0].rows[1].set.id,
      pullup0: result.current.exercises[1].rows[0].set.id,
    });

    await act(async () => {
      await result.current.actions.toggleComplete(ids().bench0);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
    expect(result.current.exercises[0].rows[0].set).toMatchObject({ weightKg: 80, reps: 8, completedAt: NOW.toISOString() });
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.calls).toEqual([]);

    await act(async () => {
      await result.current.actions.toggleComplete(ids().pullup0);
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    expect(await repos.restTimer.get()).toEqual({ workoutId: workout.id, restEndsAt: '2026-11-28T10:01:00.000Z' });
    expect(notifier.scheduled).toBe('2026-11-28T10:01:00.000Z');

    // Grupo irregular: a 2ª série do supino encerra a rodada 2 (a barra fixa não tem 2ª série).
    await act(async () => {
      await result.current.actions.toggleComplete(ids().bench1);
    });
    await waitFor(() => expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:02:00.000Z'));
    expect(result.current.stats).toMatchObject({ completedSets: 3, volumeKg: 80 * 8 + 60 * 10 });
  });

  it('sem valor algum não conclui e guarda os erros da série', async () => {
    const repos = testRepos({ now: clock });
    const workout = await startEmptyWorkout(repos);
    const { result } = await mount(repos, workout.id, createFakeRestNotifier());
    await act(async () => {
      await result.current.actions.addExercises([PLANK]);
    });
    await waitFor(() => expect(result.current.exercises).toHaveLength(1));
    const setId = result.current.exercises[0].rows[0].set.id;
    await act(async () => {
      await result.current.actions.toggleComplete(setId);
    });
    expect(result.current.errors[setId]).toEqual({ durationS: 'Obrigatório' });
    expect(result.current.exercises[0].rows[0].completed).toBe(false);

    await act(async () => {
      await result.current.actions.toggleComplete(setId, { durationS: 45 });
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
    expect(result.current.errors[setId]).toBeUndefined();
    expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:01:30.000Z');
  });

  it('desmarcar não apaga os valores', async () => {
    const { result } = await supersetSetup();
    const id = result.current.exercises[0].rows[0].set.id;
    await act(async () => {
      await result.current.actions.toggleComplete(id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
    await act(async () => {
      await result.current.actions.toggleComplete(id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(false));
    expect(result.current.exercises[0].rows[0].set).toMatchObject({ weightKg: 80, reps: 8 });
  });

  it('−15s/+15s reagendam, Pular limpa e expirar só limpa o mesmo fim', async () => {
    const { result, repos, notifier } = await supersetSetup();
    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[1].rows[0].set.id);
    });
    await waitFor(() => expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:01:00.000Z'));

    await act(async () => {
      await result.current.actions.adjustRest(15);
    });
    await waitFor(() => expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:01:15.000Z'));
    expect(notifier.scheduled).toBe('2026-11-28T10:01:15.000Z');

    await act(async () => {
      await result.current.actions.expireRest('2026-11-28T10:01:00.000Z');
    });
    expect(await repos.restTimer.get()).not.toBeNull();

    await act(async () => {
      await result.current.actions.adjustRest(-90);
    });
    await waitFor(() => expect(result.current.rest).toBeNull());
    expect(notifier.calls[notifier.calls.length - 1]).toBe('cancel');

    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[0].rows[1].set.id);
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    await act(async () => {
      await result.current.actions.skipRest();
    });
    await waitFor(() => expect(result.current.rest).toBeNull());
    expect(notifier.scheduled).toBeNull();
  });

  it('finalizar: sem série concluída pede para descartar; com série, grava finishedAt', async () => {
    const { result, repos, workout, notifier } = await supersetSetup();
    let decision = '';
    await act(async () => {
      decision = await result.current.actions.finish();
    });
    expect(decision).toBe('confirm-discard');
    expect((await repos.workouts.get(workout.id))?.finishedAt).toBeNull();

    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[1].rows[0].set.id);
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    await act(async () => {
      decision = await result.current.actions.finish();
    });
    expect(decision).toBe('finish');
    expect((await repos.workouts.get(workout.id))?.finishedAt).toBe(NOW.toISOString());
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.scheduled).toBeNull();
  });

  it('estrutura: superséries, mover, remover e descartar', async () => {
    const { result, repos, workout } = await supersetSetup();
    const benchId = result.current.exercises[0].workoutExercise.id;
    await act(async () => {
      await result.current.actions.toggleSuperset(benchId);
    });
    await waitFor(() => expect(result.current.exercises.map((e) => e.supersetGroup)).toEqual([null, null]));
    await act(async () => {
      await result.current.actions.moveExercise(benchId, 1);
    });
    await waitFor(() => expect(result.current.exercises[1].workoutExercise.id).toBe(benchId));
    await act(async () => {
      await result.current.actions.removeExercise(benchId);
    });
    await waitFor(() => expect(result.current.exercises).toHaveLength(1));
    await act(async () => {
      await result.current.actions.addSet(result.current.exercises[0].workoutExercise.id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows).toHaveLength(2));
    await act(async () => {
      await result.current.actions.discard();
    });
    expect(await repos.workouts.get(workout.id)).toBeNull();
    await waitFor(() => expect(result.current.notFound).toBe(true));
  });

  it('toque duplo no Finalizar grava finishedAt uma vez; treino finalizado não regrava', async () => {
    const { result, repos } = await supersetSetup();
    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[1].rows[0].set.id);
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    const update = jest.spyOn(repos.workouts, 'update');
    let decisions: string[] = [];
    await act(async () => {
      decisions = await Promise.all([result.current.actions.finish(), result.current.actions.finish()]);
    });
    expect(decisions).toEqual(['finish', 'finish']);
    expect(update.mock.calls.filter(([, patch]) => 'finishedAt' in patch)).toHaveLength(1);
    await waitFor(() => expect(result.current.finished).toBe(true));
    await act(async () => {
      await result.current.actions.finish();
    });
    expect(update.mock.calls.filter(([, patch]) => 'finishedAt' in patch)).toHaveLength(1);
  });

  it('ao montar com descanso futuro, rearma o aviso', async () => {
    const repos = testRepos({ now: clock });
    const workout = await startEmptyWorkout(repos);
    await repos.restTimer.set({ workoutId: workout.id, restEndsAt: '2026-11-28T10:00:45.000Z' });
    const notifier = createFakeRestNotifier();
    await mount(repos, workout.id, notifier);
    await waitFor(() => expect(notifier.calls).toContain('schedule 2026-11-28T10:00:45.000Z'));
  });

  it('ao montar com descanso já vencido, não rearma', async () => {
    const repos = testRepos({ now: clock });
    const workout = await startEmptyWorkout(repos);
    await repos.restTimer.set({ workoutId: workout.id, restEndsAt: '2026-11-28T09:59:00.000Z' });
    const notifier = createFakeRestNotifier();
    const { result } = await mount(repos, workout.id, notifier);
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    expect(notifier.calls).toEqual([]);
  });

  it('toque duplo no ✓ grava a série uma vez', async () => {
    const { result, repos } = await supersetSetup();
    const id = result.current.exercises[0].rows[0].set.id;
    const updateSet = jest.spyOn(repos.workouts, 'updateSet');
    await act(async () => {
      await Promise.all([result.current.actions.toggleComplete(id), result.current.actions.toggleComplete(id)]);
    });
    expect(updateSet).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
  });

  it('dois +15s rápidos somam 30s', async () => {
    const { result, repos, notifier } = await supersetSetup();
    await act(async () => {
      await result.current.actions.toggleComplete(result.current.exercises[1].rows[0].set.id);
    });
    await waitFor(() => expect(result.current.rest?.restEndsAt).toBe('2026-11-28T10:01:00.000Z'));
    await act(async () => {
      await Promise.all([result.current.actions.adjustRest(15), result.current.actions.adjustRest(15)]);
    });
    expect((await repos.restTimer.get())?.restEndsAt).toBe('2026-11-28T10:01:30.000Z');
    expect(notifier.scheduled).toBe('2026-11-28T10:01:30.000Z');
  });

  it('desmarcar a série encerra o descanso deste treino e mantém os valores', async () => {
    const { result, repos, notifier } = await supersetSetup();
    const id = result.current.exercises[1].rows[0].set.id;
    await act(async () => {
      await result.current.actions.toggleComplete(id, { reps: 12 });
    });
    await waitFor(() => expect(result.current.rest).not.toBeNull());
    await act(async () => {
      await result.current.actions.toggleComplete(id);
    });
    await waitFor(() => expect(result.current.exercises[1].rows[0].completed).toBe(false));
    await waitFor(() => expect(result.current.rest).toBeNull());
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.calls[notifier.calls.length - 1]).toBe('cancel');
    expect(result.current.exercises[1].rows[0].set.reps).toBe(12);
  });

  it('desmarcar sem descanso deste treino não mexe no descanso de outro', async () => {
    const { result, repos, notifier } = await supersetSetup();
    await repos.restTimer.set({ workoutId: 'outro', restEndsAt: '2026-11-28T10:05:00.000Z' });
    const id = result.current.exercises[0].rows[0].set.id;
    await act(async () => {
      await result.current.actions.toggleComplete(id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(true));
    await act(async () => {
      await result.current.actions.toggleComplete(id);
    });
    await waitFor(() => expect(result.current.exercises[0].rows[0].completed).toBe(false));
    expect(await repos.restTimer.get()).toEqual({ workoutId: 'outro', restEndsAt: '2026-11-28T10:05:00.000Z' });
    expect(notifier.calls).not.toContain('cancel');
  });

  it('não lê o relógio durante a renderização', async () => {
    const repos = testRepos({ now: clock });
    const workout = await startEmptyWorkout(repos);
    const now = jest.fn(clock);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <TestProviders repos={repos} notifier={createFakeRestNotifier()}>{children}</TestProviders>
    );
    const { result } = await renderHook(() => useActiveWorkout(workout.id, { now }), { wrapper });
    await waitFor(() => expect(result.current.workout).not.toBeNull());
    expect(result.current.stats).toEqual({ volumeKg: 0, completedSets: 0 });
    expect(now).not.toHaveBeenCalled();
  });
});

describe('notas no treino ativo', () => {
  it('expõe notas e grava a nota do exercício e do treino só quando mudam', async () => {
    const repos = testRepos();
    const prev = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const prevWorkout = await repos.workouts.get(prev);
    await repos.workouts.updateExercise(prevWorkout!.exercises[0].id, { notes: 'banco 3' });
    const w = await repos.workouts.start({ name: 'T', routineId: null, exercises: [{ exerciseId: BENCH_ID, sets: [{}] }] });
    const { result } = await mount(repos, w.id, createFakeRestNotifier());
    await waitFor(() => expect(result.current.exercises[0]?.previousNote).toBe('banco 3'));

    const spy = jest.spyOn(repos.workouts, 'updateExercise');
    await act(() => result.current.actions.updateExerciseNote(w.exercises[0].id, 'pegada fechada'));
    await waitFor(() => expect(result.current.exercises[0].note).toBe('pegada fechada'));
    await act(() => result.current.actions.updateExerciseNote(w.exercises[0].id, 'pegada fechada'));
    expect(spy).toHaveBeenCalledTimes(1);

    await act(() => result.current.actions.updateWorkoutNotes('Dia pesado'));
    expect((await repos.workouts.get(w.id))?.notes).toBe('Dia pesado');
  });
});
