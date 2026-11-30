import { byPosition, type NewWorkoutExercise, type RoutineDetail, type WorkoutDetail } from './types';

export function workoutExercisesFromRoutine(r: RoutineDetail): NewWorkoutExercise[] {
  return [...r.exercises].sort(byPosition).map((e) => ({
    exerciseId: e.exerciseId,
    supersetGroup: e.supersetGroup,
    restSeconds: e.restSeconds,
    // A nota da rotina é instrução (somente leitura no treino); a nota do treino é do usuário.
    notes: '',
    sets: [...e.sets].sort(byPosition).map((s) => ({ setType: s.setType })),
  }));
}

export function routineFromWorkout(w: WorkoutDetail, newId: () => string, position: number): RoutineDetail {
  return {
    id: newId(),
    name: w.name,
    notes: w.notes,
    position,
    exercises: [...w.exercises].sort(byPosition).map((e, i) => ({
      id: newId(),
      exerciseId: e.exerciseId,
      position: i,
      supersetGroup: e.supersetGroup,
      restSeconds: e.restSeconds,
      notes: e.notes,
      sets: [...e.sets].sort(byPosition).map((s, j) => ({
        id: newId(),
        position: j,
        setType: s.setType,
        targetWeightKg: s.weightKg,
        targetReps: s.reps, targetRepsMax: null,
        targetDurationS: s.durationS,
        targetDistanceM: s.distanceM,
      })),
    })),
  };
}
