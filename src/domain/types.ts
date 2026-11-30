export type TrackingType = 'weight_reps' | 'bodyweight_reps' | 'duration' | 'distance_duration';
export type SetType = 'normal' | 'warmup' | 'drop' | 'failure';
export type UnitSystem = 'metric' | 'imperial';

export interface Exercise {
  id: string;
  userId: string | null; // null = catálogo global
  name: string;
  trackingType: TrackingType;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
  archivedAt: string | null;
  /** Caminho relativo (imagem do site) ou URL do Storage; null sem imagem (spec §16.3). */
  imageUrl: string | null;
}

/** Valores medidos de uma série. kg, segundos, metros. */
export interface SetValues {
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  distanceM: number | null;
}

export interface WorkoutSet extends SetValues {
  id: string;
  workoutExerciseId: string;
  position: number;
  setType: SetType;
  rpe: number | null;
  completedAt: string | null; // null = não concluída
}

export interface WorkoutExercise {
  id: string;
  workoutId: string;
  exerciseId: string;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null; // null = padrão do perfil
  notes: string;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  routineId: string | null;
  name: string;
  notes: string;
  startedAt: string;
  finishedAt: string | null; // null = em andamento
}

export interface WorkoutDetail extends Workout {
  exercises: WorkoutExercise[];
}

export interface RoutineSet {
  id: string;
  position: number;
  setType: SetType;
  targetWeightKg: number | null;
  targetReps: number | null;
  /** Máximo da faixa ("8-12" → targetReps 8, targetRepsMax 12). Null quando o alvo é um número só. */
  targetRepsMax: number | null;
  targetDurationS: number | null;
  targetDistanceM: number | null;
}

export interface RoutineExercise {
  id: string;
  exerciseId: string;
  position: number;
  supersetGroup: number | null;
  restSeconds: number | null;
  notes: string;
  sets: RoutineSet[];
}

export interface Routine {
  id: string;
  name: string;
  notes: string;
  position: number;
}

export interface RoutineDetail extends Routine {
  exercises: RoutineExercise[];
}

/** Entrada para criar uma série de treino. Campos omitidos viram null. */
export interface NewWorkoutSet extends Partial<SetValues> {
  setType?: SetType;
}

/** Entrada para adicionar um exercício a um treino. */
export interface NewWorkoutExercise {
  exerciseId: string;
  supersetGroup?: number | null;
  restSeconds?: number | null;
  notes?: string;
  sets?: NewWorkoutSet[];
}

/** Série concluída de um treino finalizado, para estatísticas. */
export interface CompletedSetRecord {
  workoutId: string;
  finishedAt: string;
  set: WorkoutSet;
}

export const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position;
