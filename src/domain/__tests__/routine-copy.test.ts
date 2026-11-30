import { routineFromWorkout, workoutExercisesFromRoutine } from '@/domain/routine-copy';
import type { RoutineDetail, WorkoutDetail } from '@/domain/types';

describe('workoutExercisesFromRoutine', () => {
  it('copia exercícios e tipos de série em ordem, sem valores', () => {
    const routine: RoutineDetail = {
      id: 'r', name: 'Push A', notes: '', position: 0,
      exercises: [
        { id: 're2', exerciseId: 'fly', position: 1, supersetGroup: 1, restSeconds: 60, notes: 'leve', sets: [
          { id: 'rs3', position: 0, setType: 'normal', targetWeightKg: 14, targetReps: 12, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
        ] },
        { id: 're1', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [
          { id: 'rs2', position: 1, setType: 'normal', targetWeightKg: 80, targetReps: 8, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
          { id: 'rs1', position: 0, setType: 'warmup', targetWeightKg: 40, targetReps: 10, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
        ] },
      ],
    };
    expect(workoutExercisesFromRoutine(routine)).toEqual([
      { exerciseId: 'bench', supersetGroup: null, restSeconds: null, notes: '', sets: [{ setType: 'warmup' }, { setType: 'normal' }] },
      { exerciseId: 'fly', supersetGroup: 1, restSeconds: 60, notes: '', sets: [{ setType: 'normal' }] },
    ]);
  });
});

describe('routineFromWorkout', () => {
  it('cria rotina com alvos iguais aos valores do treino', () => {
    let n = 0;
    const newId = () => `id-${++n}`;
    const workout: WorkoutDetail = {
      id: 'w', routineId: null, name: 'Treino livre', notes: 'n', startedAt: '2026-11-28T09:00:00.000Z', finishedAt: '2026-11-28T10:00:00.000Z',
      exercises: [{ id: 'we', workoutId: 'w', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: 120, notes: '', sets: [
        { id: 's1', workoutExerciseId: 'we', position: 0, setType: 'normal', weightKg: 80, reps: 8, durationS: null, distanceM: null, rpe: 8, completedAt: '2026-11-28T09:10:00.000Z' },
      ] }],
    };
    expect(routineFromWorkout(workout, newId, 3)).toEqual({
      id: 'id-1', name: 'Treino livre', notes: 'n', position: 3,
      exercises: [{ id: 'id-2', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: 120, notes: '', sets: [
        { id: 'id-3', position: 0, setType: 'normal', targetWeightKg: 80, targetReps: 8, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
      ] }],
    });
  });
});
