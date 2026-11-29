import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import type { Repos } from '@/data/repositories/types';
import { WorkoutHome } from '@/features/home/WorkoutHome';
import { startEmptyWorkout } from '@/features/workout/start-workout';
import { createFakeRestNotifier } from '@/testing/fake-rest-notifier';
import { renderWithData, testRepos } from '@/testing/render';

const MORNING = () => new Date(2026, 10, 28, 9, 0);

const callbacks = () => ({ onOpenWorkout: jest.fn(), onNewRoutine: jest.fn(), onEditRoutine: jest.fn() });

const pushRoutine = {
  id: 'r1', name: 'Push', notes: '', position: 0,
  exercises: [{ id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [] }],
};

/** `getActive` lê na hora e responde depois: o 2º toque chega com a checagem do 1º ainda em andamento. */
function slowGetActive(repos: Repos): Repos {
  const original = repos.workouts.getActive.bind(repos.workouts);
  jest.spyOn(repos.workouts, 'getActive').mockImplementation(() =>
    original().then((active) => new Promise<typeof active>((r) => setTimeout(() => r(active), 30))));
  return repos;
}

/** Deixa terminar o que ainda estiver em andamento (inclusive um 2º início indevido). */
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 100)));

describe('WorkoutHome', () => {
  it('sem rotinas: estado vazio e treino vazio', async () => {
    const cb = callbacks();
    const { repos } = await renderWithData(<WorkoutHome {...cb} now={MORNING} />);
    expect(await screen.findByText('Nenhuma rotina ainda')).toBeTruthy();
    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(1));
    const active = await repos.workouts.getActive();
    expect(active).toMatchObject({ id: cb.onOpenWorkout.mock.calls[0][0], name: 'Treino da manhã', routineId: null });
  });

  it('lista rotinas e inicia por uma delas', async () => {
    const repos = testRepos();
    await repos.routines.save(pushRoutine);
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });
    expect(await screen.findByText('Push')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra)')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Editar Push'));
    expect(cb.onEditRoutine).toHaveBeenCalledWith('r1');
    await fireEvent.press(screen.getByText('Nova rotina'));
    expect(cb.onNewRoutine).toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Iniciar Push'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(1));
    const started = await repos.workouts.get(cb.onOpenWorkout.mock.calls[0][0]);
    expect(started).toMatchObject({ name: 'Push', routineId: 'r1' });
    expect(started?.exercises.map((e) => e.exerciseId)).toEqual([BENCH_ID]);
  });

  it('com treino em andamento: banner, retomar ou descartar e iniciar', async () => {
    const repos = testRepos();
    const notifier = createFakeRestNotifier();
    const old = await startEmptyWorkout(repos);
    await repos.restTimer.set({ workoutId: old.id, restEndsAt: '2030-01-01T00:00:00.000Z' });
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos, notifier });

    await fireEvent.press(await screen.findByLabelText('Continuar treino em andamento'));
    expect(cb.onOpenWorkout).toHaveBeenLastCalledWith(old.id);

    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    expect(await screen.findByText('Você já tem um treino em andamento')).toBeTruthy();
    await fireEvent.press(screen.getByText('Retomar treino atual'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(2));
    expect(cb.onOpenWorkout).toHaveBeenLastCalledWith(old.id);
    await waitFor(() => expect(screen.queryByText('Você já tem um treino em andamento')).toBeNull());

    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    await fireEvent.press(await screen.findByText('Descartar e iniciar novo'));
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalledTimes(3));
    const newId = cb.onOpenWorkout.mock.calls[2][0];
    expect(newId).not.toBe(old.id);
    expect(await repos.workouts.get(old.id)).toBeNull();
    expect(await repos.restTimer.get()).toBeNull();
    expect(notifier.calls).toEqual(['cancel']);
  });

  it('outros treinos não finalizados: abrir e descartar', async () => {
    // Relógio fixo: o treino "Do celular" (20/11) tem de ser mais antigo que o iniciado agora (28/11).
    const repos = testRepos({ now: () => new Date('2026-11-28T09:00:00.000Z') });
    const older = await repos.workouts.start({ name: 'Do celular', routineId: null, exercises: [] });
    await repos.workouts.update(older.id, { startedAt: '2026-11-20T10:00:00.000Z' });
    await startEmptyWorkout(repos);
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });

    expect(await screen.findByText('Do celular')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Abrir Do celular'));
    expect(cb.onOpenWorkout).toHaveBeenLastCalledWith(older.id);
    await fireEvent.press(screen.getByLabelText('Descartar Do celular'));
    await fireEvent.press(await screen.findByText('Descartar'));
    await waitFor(() => expect(screen.queryByText('Do celular')).toBeNull());
    expect(await repos.workouts.get(older.id)).toBeNull();
  });

  it('toque duplo em "Iniciar treino vazio" cria um treino só', async () => {
    const repos = slowGetActive(testRepos());
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });
    const button = await screen.findByText('Iniciar treino vazio');
    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalled());
    await settle();
    expect(cb.onOpenWorkout).toHaveBeenCalledTimes(1);
    expect(await repos.workouts.listUnfinished()).toHaveLength(1);
    expect(screen.queryByText('Você já tem um treino em andamento')).toBeNull();
  });

  it('toque duplo no Iniciar de uma rotina cria um treino só', async () => {
    const repos = slowGetActive(testRepos());
    await repos.routines.save(pushRoutine);
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });
    const button = await screen.findByLabelText('Iniciar Push');
    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitFor(() => expect(cb.onOpenWorkout).toHaveBeenCalled());
    await settle();
    expect(cb.onOpenWorkout).toHaveBeenCalledTimes(1);
    expect(await repos.workouts.listUnfinished()).toHaveLength(1);
  });

  it('falha ao descartar outro treino mostra mensagem', async () => {
    const repos = testRepos({ now: () => new Date('2026-11-28T09:00:00.000Z') });
    const older = await repos.workouts.start({ name: 'Do celular', routineId: null, exercises: [] });
    await repos.workouts.update(older.id, { startedAt: '2026-11-20T10:00:00.000Z' });
    await startEmptyWorkout(repos);
    jest.spyOn(repos.workouts, 'delete').mockRejectedValue(new Error('falhou'));
    await renderWithData(<WorkoutHome {...callbacks()} now={MORNING} />, { repos });
    await fireEvent.press(await screen.findByLabelText('Descartar Do celular'));
    await fireEvent.press(await screen.findByText('Descartar'));
    expect(await screen.findByText('Não foi possível descartar o treino.')).toBeTruthy();
  });

  it('falha ao descartar e iniciar mostra mensagem', async () => {
    const repos = testRepos();
    await startEmptyWorkout(repos);
    jest.spyOn(repos.workouts, 'delete').mockRejectedValue(new Error('falhou'));
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });
    await screen.findByLabelText('Continuar treino em andamento');
    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    await fireEvent.press(await screen.findByText('Descartar e iniciar novo'));
    expect(await screen.findByText('Não foi possível descartar o treino.')).toBeTruthy();
    expect(cb.onOpenWorkout).not.toHaveBeenCalled();
  });

  it('falha ao retomar mostra mensagem', async () => {
    const repos = testRepos();
    await startEmptyWorkout(repos);
    const cb = callbacks();
    await renderWithData(<WorkoutHome {...cb} now={MORNING} />, { repos });
    await screen.findByLabelText('Continuar treino em andamento');
    await fireEvent.press(screen.getByText('Iniciar treino vazio'));
    await screen.findByText('Retomar treino atual');
    jest.spyOn(repos.workouts, 'getActive').mockRejectedValue(new Error('falhou'));
    await fireEvent.press(screen.getByText('Retomar treino atual'));
    expect(await screen.findByText('Não foi possível abrir o treino.')).toBeTruthy();
  });
});
