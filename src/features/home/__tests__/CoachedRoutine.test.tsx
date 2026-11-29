import { screen } from '@testing-library/react-native';
import { createMemoryRepos } from '@/data/memory';
import { COACH_ID, coachedRoutine } from '@/data/repositories/contract/coaching-contract';
import { GLOBAL_EXERCISES, USER_ID } from '@/data/repositories/contract/fixtures';
import { WorkoutHome } from '@/features/home/WorkoutHome';
import { renderWithData } from '@/testing/render';

describe('rotina do treinador na tela inicial', () => {
  it('mostra "Do treinador", sem editar, e permite iniciar', async () => {
    const repos = createMemoryRepos({
      userId: USER_ID,
      seedExercises: GLOBAL_EXERCISES,
      seedRoutines: [coachedRoutine('r1', 'Push do treinador')],
      routineCoaches: { r1: COACH_ID },
    });
    await renderWithData(<WorkoutHome onOpenWorkout={jest.fn()} onNewRoutine={jest.fn()} onEditRoutine={jest.fn()} />, { repos });
    expect(await screen.findByText('Do treinador')).toBeTruthy();
    expect(screen.queryByLabelText('Editar Push do treinador')).toBeNull();
    expect(screen.getByLabelText('Iniciar Push do treinador')).toBeTruthy();
  });
});
