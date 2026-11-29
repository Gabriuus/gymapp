import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID, GLOBAL_EXERCISES } from '@/data/repositories/contract/fixtures';
import type { WorkoutDetail } from '@/domain/types';
import { SocialWorkoutView } from '@/features/social/SocialWorkoutView';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const workout: WorkoutDetail = {
  id: 'w1', routineId: null, name: 'Push da Bia', notes: 'Dia bom', startedAt: '2026-12-01T10:00:00.000Z', finishedAt: '2026-12-01T11:00:00.000Z',
  exercises: [{
    id: 'we1', workoutId: 'w1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '',
    sets: [
      { id: 's1', workoutExerciseId: 'we1', position: 0, setType: 'warmup', weightKg: 20, reps: 10, durationS: null, distanceM: null, rpe: null, completedAt: '2026-12-01T10:10:00.000Z' },
      { id: 's2', workoutExerciseId: 'we1', position: 1, setType: 'normal', weightKg: 60, reps: 8, durationS: null, distanceM: null, rpe: null, completedAt: '2026-12-01T10:20:00.000Z' },
      { id: 's3', workoutExerciseId: 'we1', position: 2, setType: 'normal', weightKg: 60, reps: 8, durationS: null, distanceM: null, rpe: null, completedAt: null },
    ],
  }],
};

describe('SocialWorkoutView', () => {
  it('mostra o treino, curte, comenta e apaga', async () => {
    const online = createFakeOnlineApi();
    online.socialWorkouts = { w1: { workout, exercises: GLOBAL_EXERCISES } };
    await renderWithData(<SocialWorkoutView workoutId="w1" authorName="@bia" onClose={jest.fn()} />, { online });
    expect(await screen.findByText('Push da Bia')).toBeTruthy();
    expect(screen.getByText('@bia')).toBeTruthy();
    expect(screen.getByText('Dia bom')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra)')).toBeTruthy();
    expect(screen.getByText(/2 séries$/)).toBeTruthy();
    // Só as séries concluídas: o aquecimento (A) e a primeira normal (1).
    expect(screen.getAllByText(/^(A|1) \d/)).toHaveLength(2);

    await fireEvent.press(screen.getByLabelText('Curtir'));
    expect(await screen.findByText('1 curtida')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Escrever comentário'), 'Mandou bem!');
    await fireEvent.press(screen.getByText('Comentar'));
    expect(await screen.findByText('Mandou bem!')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Apagar comentário de @eu'));
    await waitFor(() => expect(screen.queryByText('Mandou bem!')).toBeNull());
  });

  it('treino indisponível', async () => {
    await renderWithData(<SocialWorkoutView workoutId="nada" authorName="@bia" onClose={jest.fn()} />);
    expect(await screen.findByText('Treino indisponível')).toBeTruthy();
  });
});
