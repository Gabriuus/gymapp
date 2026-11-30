import { buildStudentData } from '@/services/student-data';

describe('buildStudentData', () => {
  it('monta a cópia do aluno a partir das linhas do Postgres', () => {
    const data = buildStudentData({
      exercises: [{ id: 'e1', user_id: null, name: 'Supino', tracking_type: 'weight_reps', primary_muscle: 'peito', secondary_muscles: ['triceps'], equipment: 'barra', archived_at: null }],
      routines: [
        { id: 'r2', name: 'Pull', notes: '', position: 1, coach_id: null },
        { id: 'r1', name: 'Push', notes: 'n', position: 0, coach_id: 'coach' },
      ],
      routineExercises: [{ id: 're1', routine_id: 'r1', exercise_id: 'e1', position: 0, superset_group: null, rest_seconds: 90, notes: 'Pausa' }],
      routineSets: [
        { id: 'rs2', routine_exercise_id: 're1', position: 1, set_type: 'drop', target_weight_kg: 50, target_reps: 10, target_duration_s: null, target_distance_m: null },
        { id: 'rs1', routine_exercise_id: 're1', position: 0, set_type: 'normal', target_weight_kg: 60.5, target_reps: 8, target_reps_max: 12, target_duration_s: null, target_distance_m: null },
      ],
      workouts: [
        { id: 'w1', routine_id: 'r1', name: 'Push', notes: '', started_at: '2026-11-29T10:00:00+00:00', finished_at: '2026-11-29T11:00:00+00:00' },
        { id: 'w2', routine_id: null, name: 'Aberto', notes: '', started_at: '2026-11-30T10:00:00+00:00', finished_at: null },
      ],
      workoutExercises: [{ id: 'we1', workout_id: 'w1', exercise_id: 'e1', position: 0, superset_group: null, rest_seconds: null, notes: '' }],
      workoutSets: [{ id: 'ws1', workout_exercise_id: 'we1', position: 0, set_type: 'normal', weight_kg: 60, reps: 8, duration_s: null, distance_m: null, rpe: 8.5, completed_at: '2026-11-29T10:30:00+00:00' }],
    });

    expect(data.exercises[0]).toEqual({ id: 'e1', userId: null, name: 'Supino', trackingType: 'weight_reps', primaryMuscle: 'peito', secondaryMuscles: ['triceps'], equipment: 'barra', archivedAt: null , imageUrl: null});
    expect(data.routines.map((r) => r.id)).toEqual(['r1', 'r2']);
    expect(data.routineCoaches).toEqual({ r1: 'coach' });
    expect(data.routines[0].exercises[0]).toMatchObject({ id: 're1', exerciseId: 'e1', restSeconds: 90, notes: 'Pausa' });
    expect(data.routines[0].exercises[0].sets.map((s) => [s.id, s.setType, s.targetWeightKg, s.targetReps, s.targetRepsMax])).toEqual([['rs1', 'normal', 60.5, 8, 12], ['rs2', 'drop', 50, 10, null]]);
    expect(data.workouts).toHaveLength(1);
    expect(data.workouts[0]).toMatchObject({ id: 'w1', routineId: 'r1', startedAt: '2026-11-29T10:00:00.000Z', finishedAt: '2026-11-29T11:00:00.000Z' });
    expect(data.workouts[0].exercises[0].sets[0]).toEqual({
      id: 'ws1', workoutExerciseId: 'we1', position: 0, setType: 'normal', weightKg: 60, reps: 8, durationS: null, distanceM: null, rpe: 8.5, completedAt: '2026-11-29T10:30:00.000Z',
    });
  });
});
