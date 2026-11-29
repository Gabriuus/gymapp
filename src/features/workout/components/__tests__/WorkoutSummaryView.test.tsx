import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { WorkoutSummaryView } from '@/features/workout/components/WorkoutSummaryView';
import { renderWithData, testRepos } from '@/testing/render';

describe('WorkoutSummaryView', () => {
  it('mostra os números e os recordes', async () => {
    const repos = testRepos();
    await finishedWorkout(repos, '2026-11-27T11:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    const id = await finishedWorkout(repos, '2026-11-28T11:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    const onDone = jest.fn();
    await renderWithData(<WorkoutSummaryView workoutId={id} onDone={onDone} />, { repos });
    expect(await screen.findByText('Treino concluído!')).toBeTruthy();
    expect(screen.getByText('Recordes (3)')).toBeTruthy();
    expect(screen.getByText('Maior carga')).toBeTruthy();
    expect(screen.getByText('85 kg')).toBeTruthy();
    await fireEvent.press(screen.getByText('Concluir'));
    expect(onDone).toHaveBeenCalled();
  });

  it('sem recordes', async () => {
    const repos = testRepos();
    const id = await finishedWorkout(repos, '2026-11-28T11:00:00.000Z', BENCH_ID, [{ weightKg: 85, reps: 8, done: true }]);
    await renderWithData(<WorkoutSummaryView workoutId={id} onDone={() => undefined} />, { repos });
    expect(await screen.findByText('Nenhum recorde desta vez. Continue firme!')).toBeTruthy();
  });
});


describe('notas no resumo', () => {
  it('edita as notas do treino no resumo', async () => {
    const repos = testRepos();
    const id = await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await renderWithData(<WorkoutSummaryView workoutId={id} onDone={jest.fn()} />, { repos });
    const field = await screen.findByLabelText('Notas do treino');
    await fireEvent(field, 'focus');
    await fireEvent.changeText(field, 'Ótimo treino');
    await fireEvent(field, 'blur');
    await waitFor(async () => expect((await repos.workouts.get(id))?.notes).toBe('Ótimo treino'));
  });
});
