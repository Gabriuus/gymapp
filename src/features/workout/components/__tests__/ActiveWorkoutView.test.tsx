import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID, GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import type { RoutineSet } from '@/domain/types';
import { ActiveWorkoutView } from '@/features/workout/components/ActiveWorkoutView';
import { startRoutineWorkout } from '@/features/workout/start-workout';
import { createFakeRestNotifier } from '@/testing/fake-rest-notifier';
import { renderWithData, testRepos } from '@/testing/render';

const NOW = new Date('2026-11-28T10:00:00.000Z');
const clock = () => NOW;
const BENCH = GLOBAL_EXERCISES[0].name;
const PLANK = GLOBAL_EXERCISES[2];

const target = (id: string, position: number, weight: number | null, reps: number | null): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: weight, targetReps: reps, targetRepsMax: null, targetDurationS: null, targetDistanceM: null,
});

/** Supino (anterior 80×8 na série 1; alvo 60×10 nas duas; descanso 90s) + prancha sem alvo nem histórico. */
async function setup() {
  const repos = testRepos({ now: clock });
  await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
  await repos.routines.save({
    id: 'r1', name: 'Push', notes: '', position: 0,
    exercises: [
      { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: 90, notes: '', sets: [target('a', 0, 60, 10), target('b', 1, 60, 10)] },
      { id: 're2', exerciseId: PLANK.id, position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [target('c', 0, null, null)] },
    ],
  });
  const workout = await startRoutineWorkout(repos, 'r1');
  const notifier = createFakeRestNotifier();
  const cb = { onFinished: jest.fn(), onDiscarded: jest.fn(), onMinimize: jest.fn() };
  await renderWithData(<ActiveWorkoutView workoutId={workout.id} now={clock} {...cb} />, { repos, notifier });
  await screen.findByText(BENCH);
  return { repos, workout, notifier, ...cb };
}

describe('ActiveWorkoutView', () => {
  it('mostra o anterior e os placeholders (anterior > alvo)', async () => {
    await setup();
    expect(screen.getByText('80 kg × 8')).toBeTruthy();
    expect(screen.getByLabelText(`Peso, série 1, ${BENCH}`).props.placeholder).toBe('80');
    expect(screen.getByLabelText(`Reps, série 1, ${BENCH}`).props.placeholder).toBe('8');
    expect(screen.getByLabelText(`Peso, série 2, ${BENCH}`).props.placeholder).toBe('60');
    expect(screen.getByLabelText(`Reps, série 2, ${BENCH}`).props.placeholder).toBe('10');
  });

  it('✓ com campos vazios aceita o placeholder e inicia o descanso', async () => {
    const { repos, workout, notifier } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    expect(await screen.findByText('1:30')).toBeTruthy();
    const saved = await repos.workouts.get(workout.id);
    expect(saved?.exercises[0].sets[0]).toMatchObject({ weightKg: 80, reps: 8, completedAt: NOW.toISOString() });
    expect(notifier.scheduled).toBe('2026-11-28T10:01:30.000Z');
  });

  it('o ✓ usa o que foi digitado com vírgula, mesmo sem sair do campo', async () => {
    const { repos, workout } = await setup();
    await fireEvent.changeText(screen.getByLabelText(`Peso, série 2, ${BENCH}`), '82,5');
    await fireEvent.press(screen.getByLabelText(`Concluir série 2, ${BENCH}`));
    await screen.findByText('Descanso');
    const saved = await repos.workouts.get(workout.id);
    expect(saved?.exercises[0].sets[1]).toMatchObject({ weightKg: 82.5, reps: 10 });
  });

  it('sem valor algum, não conclui e destaca o campo', async () => {
    const { repos, workout } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${PLANK.name}`));
    expect(await screen.findByText('Tempo: Obrigatório')).toBeTruthy();
    expect((await repos.workouts.get(workout.id))?.exercises[1].sets[0].completedAt).toBeNull();
  });

  it('tocar no número alterna o tipo da série', async () => {
    const { repos, workout } = await setup();
    await fireEvent.press(screen.getByLabelText(`Tipo da série 1, ${BENCH}`));
    expect(await screen.findByText('A')).toBeTruthy();
    expect((await repos.workouts.get(workout.id))?.exercises[0].sets[0].setType).toBe('warmup');
  });

  it('+15s, −15s e Pular', async () => {
    const { notifier } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    await screen.findByText('1:30');
    await fireEvent.press(screen.getByLabelText('Mais 15 segundos'));
    expect(await screen.findByText('1:45')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Menos 15 segundos'));
    expect(await screen.findByText('1:30')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Pular descanso'));
    await waitFor(() => expect(screen.queryByText('Descanso')).toBeNull());
    expect(notifier.calls[notifier.calls.length - 1]).toBe('cancel');
  });

  it('Finalizar sem série concluída oferece descartar', async () => {
    const { repos, workout, onDiscarded } = await setup();
    await fireEvent.press(screen.getByText('Finalizar'));
    expect(await screen.findByText('Nenhuma série concluída')).toBeTruthy();
    await fireEvent.press(screen.getByText('Descartar'));
    await waitFor(() => expect(onDiscarded).toHaveBeenCalled());
    expect(await repos.workouts.get(workout.id)).toBeNull();
  });

  it('Finalizar com série concluída grava e vai para o resumo', async () => {
    const { repos, workout, onFinished } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    await screen.findByText('Descanso');
    await fireEvent.press(screen.getByText('Finalizar'));
    await waitFor(() => expect(onFinished).toHaveBeenCalledWith(workout.id));
    expect((await repos.workouts.get(workout.id))?.finishedAt).toBe(NOW.toISOString());
  });

  it('✓ e −15/+15 preparam o notificador antes de tudo (gesto do usuário)', async () => {
    const { notifier } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    await screen.findByText('1:30');
    expect(notifier.calls[0]).toBe('prepare');
    notifier.calls.length = 0;
    await fireEvent.press(screen.getByLabelText('Mais 15 segundos'));
    await screen.findByText('1:45');
    expect(notifier.calls[0]).toBe('prepare');
    notifier.calls.length = 0;
    await fireEvent.press(screen.getByLabelText('Menos 15 segundos'));
    await screen.findByText('1:30');
    expect(notifier.calls[0]).toBe('prepare');
  });

  it('treino já finalizado não mostra a tabela editável e leva ao resumo', async () => {
    const repos = testRepos({ now: clock });
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const cb = { onFinished: jest.fn(), onDiscarded: jest.fn(), onMinimize: jest.fn() };
    await renderWithData(<ActiveWorkoutView workoutId={id} now={clock} {...cb} />, { repos });
    expect(await screen.findByText('Treino já finalizado')).toBeTruthy();
    expect(screen.queryByLabelText(`Concluir série 1, ${BENCH}`)).toBeNull();
    expect(screen.queryByText('Finalizar')).toBeNull();
    await fireEvent.press(screen.getByText('Ver resumo'));
    expect(cb.onFinished).toHaveBeenCalledWith(id);
  });

  it('depois de descartar, não pisca "Treino não encontrado"', async () => {
    const { repos, workout, onDiscarded } = await setup();
    await fireEvent.press(screen.getByText('Descartar treino'));
    await fireEvent.press(await screen.findByText('Descartar'));
    await waitFor(() => expect(onDiscarded).toHaveBeenCalled());
    expect(await repos.workouts.get(workout.id)).toBeNull();
    await waitFor(() => expect(screen.queryByText(BENCH)).toBeNull());
    expect(screen.queryByText('Treino não encontrado')).toBeNull();
  });

  it('depois de finalizar, não mostra o estado de treino finalizado', async () => {
    const { onFinished } = await setup();
    await fireEvent.press(screen.getByLabelText(`Concluir série 1, ${BENCH}`));
    await screen.findByText('Descanso');
    await fireEvent.press(screen.getByText('Finalizar'));
    await waitFor(() => expect(onFinished).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByText(BENCH)).toBeNull());
    expect(screen.queryByText('Treino já finalizado')).toBeNull();
  });
});


describe('notas no Treino Ativo', () => {
  it('mostra instrução, nota anterior e grava as notas', async () => {
    const repos = testRepos();
    await repos.routines.save({
      id: 'r1', name: 'Push', notes: '', position: 0,
      exercises: [{ id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: 'Pausa no peito', sets: [] }],
    });
    const prev = await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await repos.workouts.updateExercise((await repos.workouts.get(prev))!.exercises[0].id, { notes: 'banco 3' });
    const w = await startRoutineWorkout(repos, 'r1');
    await renderWithData(<ActiveWorkoutView workoutId={w.id} onMinimize={jest.fn()} onFinished={jest.fn()} onDiscarded={jest.fn()} />, { repos });

    expect(await screen.findByText('Pausa no peito')).toBeTruthy();
    const note = screen.getByLabelText('Anotação de Supino reto (barra)');
    expect(note.props.placeholder).toBe('Última vez: banco 3');
    await fireEvent(note, 'focus');
    await fireEvent.changeText(note, 'banco 4');
    await fireEvent(note, 'blur');
    const general = screen.getByLabelText('Notas do treino');
    await fireEvent(general, 'focus');
    await fireEvent.changeText(general, 'Dia pesado');
    await fireEvent(general, 'blur');
    await waitFor(async () => {
      const saved = await repos.workouts.get(w.id);
      expect(saved?.exercises[0].notes).toBe('banco 4');
      expect(saved?.notes).toBe('Dia pesado');
    });
  });

  it('mostra as anotações da rotina e a faixa de repetições como dica', async () => {
    const repos = testRepos();
    await repos.routines.save({
      id: 'r1', name: 'Push', notes: 'Foco em técnica', position: 0,
      exercises: [{ id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [{ ...target('a', 0, 60, 8), targetRepsMax: 12 }] }],
    });
    const w = await startRoutineWorkout(repos, 'r1');
    await renderWithData(<ActiveWorkoutView workoutId={w.id} onMinimize={jest.fn()} onFinished={jest.fn()} onDiscarded={jest.fn()} />, { repos });

    expect(await screen.findByText('Foco em técnica')).toBeTruthy();
    expect(screen.getByText('Anotações da rotina')).toBeTruthy();
    expect(screen.getByLabelText(/^Reps, série 1/).props.placeholder).toBe('8–12');
  });

  it('mostra a nota fixa do exercício', async () => {
    const repos = testRepos();
    await repos.exerciseNotes.set(BENCH_ID, 'banco no furo 3');
    const w = await repos.workouts.start({ name: 'Livre', routineId: null, exercises: [{ exerciseId: BENCH_ID }] });
    await renderWithData(<ActiveWorkoutView workoutId={w.id} onMinimize={jest.fn()} onFinished={jest.fn()} onDiscarded={jest.fn()} />, { repos });
    expect(await screen.findByText('banco no furo 3')).toBeTruthy();
  });
});
