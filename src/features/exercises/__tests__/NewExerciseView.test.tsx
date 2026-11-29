import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { renderWithData, testRepos } from '@/testing/render';

describe('NewExerciseView', () => {
  it('mostra erros e não grava', async () => {
    const repos = testRepos();
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    await fireEvent.press(await screen.findByText('Criar'));
    expect(await screen.findByText('Dê um nome')).toBeTruthy();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('cria e devolve o id', async () => {
    const repos = testRepos();
    const onCreated = jest.fn();
    await renderWithData(<NewExerciseView onCreated={onCreated} onCancel={jest.fn()} />, { repos });
    await fireEvent.changeText(await screen.findByLabelText('Nome do exercício'), 'Remada Pendlay');
    await fireEvent.press(screen.getByLabelText('Tipo: Peso e repetições'));
    await fireEvent.press(screen.getByLabelText('Músculo principal: Costas'));
    await fireEvent.press(screen.getByLabelText('Músculo secundário: Bíceps'));
    await fireEvent.press(screen.getByLabelText('Equipamento: Barra'));
    await fireEvent.press(screen.getByText('Criar'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const created = await repos.exercises.get(onCreated.mock.calls[0][0]);
    expect(created).toMatchObject({ name: 'Remada Pendlay', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'barra' });
  });
});
