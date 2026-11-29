import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import { ExerciseLibraryView } from '@/features/exercises/ExerciseLibraryView';
import { renderWithData, testRepos } from '@/testing/render';

describe('ExerciseLibraryView', () => {
  it('lista, busca, filtra e abre', async () => {
    const repos = testRepos();
    await repos.exercises.create({ name: 'Elevação lateral (cabo)', trackingType: 'weight_reps', primaryMuscle: 'ombros', secondaryMuscles: [], equipment: 'polia' });
    const cb = { onOpen: jest.fn(), onCreate: jest.fn() };
    await renderWithData(<ExerciseLibraryView {...cb} />, { repos });

    expect(await screen.findByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.getByText('Personalizado')).toBeTruthy();
    expect(screen.getByText('Peito · Barra')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Buscar exercício'), 'ELEVACAO');
    await waitFor(() => expect(screen.queryByText('Supino reto (barra)')).toBeNull());
    expect(screen.getByText('Elevação lateral (cabo)')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Buscar exercício'), '');
    await fireEvent.press(screen.getByText('Costas'));
    await waitFor(() => expect(screen.queryByText('Supino reto (barra)')).toBeNull());
    expect(screen.getByText('Barra fixa')).toBeTruthy();
    await fireEvent.press(screen.getByText('Todos'));
    await screen.findByText('Supino reto (barra)');

    await fireEvent.press(screen.getByLabelText('Abrir Supino reto (barra)'));
    expect(cb.onOpen).toHaveBeenCalledWith(BENCH_ID);
    await fireEvent.press(screen.getByText('Novo exercício'));
    expect(cb.onCreate).toHaveBeenCalled();
  });

  it('sem resultados', async () => {
    await renderWithData(<ExerciseLibraryView onOpen={jest.fn()} onCreate={jest.fn()} />);
    await screen.findByText('Supino reto (barra)');
    await fireEvent.changeText(screen.getByLabelText('Buscar exercício'), 'zzz');
    expect(await screen.findByText('Nenhum exercício encontrado')).toBeTruthy();
  });
});
