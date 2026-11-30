import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { renderWithData, testRepos } from '@/testing/render';

describe('ExerciseDetailView', () => {
  it('mostra recordes, métricas e sessões', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-20T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 5, done: true }]);
    await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} />, { repos });
    expect(await screen.findByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.getAllByText('Maior carga')).toHaveLength(2);
    expect(screen.getByText('1RM estimado')).toBeTruthy();
    await fireEvent.press(screen.getByText('Volume'));
    expect(screen.getByText('Últimas sessões')).toBeTruthy();
    expect(screen.queryByText('Arquivar exercício')).toBeNull();
  });

  it('arquiva exercício do usuário com confirmação', async () => {
    const repos = testRepos();
    const own = await repos.exercises.create({ name: 'Meu exercício', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum' });
    const onClose = jest.fn();
    await renderWithData(<ExerciseDetailView exerciseId={own.id} onClose={onClose} />, { repos });
    expect(await screen.findByText('Ainda sem recordes')).toBeTruthy();
    await fireEvent.press(screen.getByText('Arquivar exercício'));
    await fireEvent.press(screen.getByText('Arquivar'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await repos.exercises.list()).some((e) => e.id === own.id)).toBe(false);
  });

  it('mostra a nota fixa; some em somente leitura', async () => {
    const repos = testRepos();
    await repos.exerciseNotes.set(BENCH_ID, 'banco no furo 3');
    const view = await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} />, { repos });
    expect(await screen.findByDisplayValue('banco no furo 3')).toBeTruthy();
    await view.unmount();
    await renderWithData(<ExerciseDetailView exerciseId={BENCH_ID} onClose={jest.fn()} />, { repos, readOnly: true });
    expect(await screen.findByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.queryByLabelText('Minha nota')).toBeNull();
  });
});
