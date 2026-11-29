import { screen } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { HistoryDetailView } from '@/features/history/HistoryDetailView';
import { renderWithData, testRepos } from '@/testing/render';

describe('somente leitura', () => {
  it('detalhe do treino sem ações de edição', async () => {
    const repos = testRepos();
    const id = await finishedWorkout(repos, '2026-11-28T11:00:00.000Z', BENCH_ID, [{ weightKg: 80, reps: 8, done: true }]);
    await renderWithData(<HistoryDetailView workoutId={id} onClose={jest.fn()} onDeleted={jest.fn()} onRoutineCreated={jest.fn()} />, { repos, readOnly: true });
    expect(await screen.findByText('Detalhe do treino')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.queryByText('Editar')).toBeNull();
    expect(screen.queryByText('Salvar como rotina')).toBeNull();
    expect(screen.queryByText('Excluir treino')).toBeNull();
  });

  it('detalhe do exercício personalizado sem ações', async () => {
    const repos = testRepos();
    const own = await repos.exercises.create({ name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });
    await renderWithData(<ExerciseDetailView exerciseId={own.id} onClose={jest.fn()} onEdit={jest.fn()} />, { repos, readOnly: true });
    expect(await screen.findByText('Ainda sem recordes')).toBeTruthy();
    for (const label of ['Editar exercício', 'Arquivar exercício', 'Sugerir para o catálogo', 'Promover ao catálogo']) {
      expect(screen.queryByText(label)).toBeNull();
    }
  });
});
