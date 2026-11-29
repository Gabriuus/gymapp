import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { HistoryDetailView } from '@/features/history/HistoryDetailView';
import { renderWithData, testRepos } from '@/testing/render';

const callbacks = () => ({ onClose: jest.fn(), onDeleted: jest.fn(), onRoutineCreated: jest.fn() });

async function setup() {
  const repos = testRepos();
  const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [
    { weightKg: 80, reps: 8, done: true },
    { weightKg: 80, reps: 6, done: false },
  ]);
  const cb = callbacks();
  await renderWithData(<HistoryDetailView workoutId={id} {...cb} />, { repos });
  await screen.findByText('Supino reto (barra)');
  return { repos, id, cb };
}

describe('HistoryDetailView', () => {
  it('mostra séries e estatísticas', async () => {
    await setup();
    expect(screen.getByText('80 kg × 8')).toBeTruthy();
    expect(screen.getByText('80 kg × 6')).toBeTruthy();
    expect(screen.getByText('Treino')).toBeTruthy();
  });

  it('edita um valor e o nome', async () => {
    const { repos, id } = await setup();
    await fireEvent.press(screen.getByText('Editar'));
    const reps = screen.getByLabelText('Reps da série 1 de Supino reto (barra)');
    await fireEvent.changeText(reps, '10');
    await fireEvent(reps, 'blur');
    const name = screen.getByLabelText('Nome do treino');
    await fireEvent.changeText(name, 'Peito pesado');
    await fireEvent(name, 'blur');
    await waitFor(async () => {
      const w = await repos.workouts.get(id);
      expect(w?.name).toBe('Peito pesado');
      expect(w?.exercises[0].sets[0].reps).toBe(10);
    });
  });

  it('marca uma série não concluída', async () => {
    const { repos, id } = await setup();
    await fireEvent.press(screen.getByText('Editar'));
    await fireEvent.press(screen.getByLabelText('Concluir série 2 de Supino reto (barra)'));
    await waitFor(async () => expect((await repos.workouts.get(id))?.exercises[0].sets[1].completedAt).not.toBeNull());
  });

  it('exclui com confirmação', async () => {
    const { repos, id, cb } = await setup();
    await fireEvent.press(screen.getByText('Excluir treino'));
    await fireEvent.press(screen.getByText('Excluir'));
    await waitFor(() => expect(cb.onDeleted).toHaveBeenCalled());
    expect(await repos.workouts.get(id)).toBeNull();
  });

  it('salva como rotina', async () => {
    const { repos, cb } = await setup();
    await fireEvent.press(screen.getByText('Salvar como rotina'));
    await waitFor(() => expect(cb.onRoutineCreated).toHaveBeenCalled());
    expect(await repos.routines.get(cb.onRoutineCreated.mock.calls[0][0])).not.toBeNull();
  });
});
