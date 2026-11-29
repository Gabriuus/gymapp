import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { finishedWorkout } from '@/data/repositories/contract/helpers';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { renderWithData, testRepos } from '@/testing/render';

const make = (repos: ReturnType<typeof testRepos>) =>
  repos.exercises.create({ name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra' });

describe('editar exercício', () => {
  it('salva as mudanças', async () => {
    const repos = testRepos();
    const e = await make(repos);
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView initial={e} onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    expect(await screen.findByText('Editar exercício')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Nome do exercício'), 'Remada curvada');
    await fireEvent.press(screen.getByLabelText('Equipamento: Halteres'));
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(e.id));
    expect(await repos.exercises.get(e.id)).toMatchObject({ name: 'Remada curvada', equipment: 'halteres' });
  });

  it('trava o tipo quando já há séries', async () => {
    const repos = testRepos();
    const e = await make(repos);
    await finishedWorkout(repos, '2026-11-27T10:00:00.000Z', e.id, [{ weightKg: 60, reps: 8, done: true }]);
    await renderWithData(<NewExerciseView initial={e} onCreated={jest.fn()} onCancel={jest.fn()} />, { repos });
    expect(await screen.findByText('O tipo não pode mudar porque já há séries registradas')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Tipo: Duração'));
    await fireEvent.press(screen.getByText('Salvar'));
    await waitFor(async () => expect((await repos.exercises.get(e.id))?.trackingType).toBe('weight_reps'));
  });

  it('detalhe oferece editar só para exercício próprio', async () => {
    const repos = testRepos();
    const e = await make(repos);
    const onEdit = jest.fn();
    await renderWithData(<ExerciseDetailView exerciseId={e.id} onClose={jest.fn()} onEdit={onEdit} />, { repos });
    await fireEvent.press(await screen.findByText('Editar exercício'));
    expect(onEdit).toHaveBeenCalledWith(e.id);
  });
});
