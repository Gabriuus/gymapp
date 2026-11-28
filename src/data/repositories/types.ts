import type {
  CompletedSetRecord,
  Exercise,
  NewWorkoutExercise,
  NewWorkoutSet,
  Routine,
  RoutineDetail,
  TrackingType,
  Workout,
  WorkoutDetail,
  WorkoutExercise,
  WorkoutSet,
} from '@/domain/types';

export interface ExerciseFilter {
  query?: string;
  primaryMuscle?: string;
  equipment?: string;
  includeArchived?: boolean;
}

export interface NewExercise {
  name: string;
  trackingType: TrackingType;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
}

export interface ExerciseRepo {
  /** Catálogo global + exercícios do usuário, ordenados por nome. */
  list(filter?: ExerciseFilter): Promise<Exercise[]>;
  get(id: string): Promise<Exercise | null>;
  create(input: NewExercise): Promise<Exercise>;
  /** Só exercícios do usuário. Lança erro para o catálogo global. */
  archive(id: string): Promise<void>;
}

export interface RoutineRepo {
  /** Ordenadas por position. */
  list(): Promise<Routine[]>;
  get(id: string): Promise<RoutineDetail | null>;
  /** Cria ou substitui a rotina inteira, incluindo exercícios e séries. */
  save(detail: RoutineDetail): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface StartWorkoutInput {
  name: string;
  routineId: string | null;
  exercises: NewWorkoutExercise[];
}

export type WorkoutExercisePatch = Partial<Pick<WorkoutExercise, 'position' | 'supersetGroup' | 'restSeconds' | 'notes'>>;
export type WorkoutSetPatch = Partial<Omit<WorkoutSet, 'id' | 'workoutExerciseId'>>;
export type WorkoutPatch = Partial<Pick<Workout, 'name' | 'notes' | 'startedAt' | 'finishedAt'>>;

export interface WorkoutRepo {
  /** Treino não finalizado mais recente (por startedAt), ou null. */
  getActive(): Promise<WorkoutDetail | null>;
  /** Todos os não finalizados, mais recentes primeiro. */
  listUnfinished(): Promise<Workout[]>;
  start(input: StartWorkoutInput): Promise<WorkoutDetail>;
  get(id: string): Promise<WorkoutDetail | null>;
  update(id: string, patch: WorkoutPatch): Promise<void>;
  delete(id: string): Promise<void>;
  addExercise(workoutId: string, input: NewWorkoutExercise): Promise<WorkoutExercise>;
  updateExercise(id: string, patch: WorkoutExercisePatch): Promise<void>;
  removeExercise(id: string): Promise<void>;
  addSet(workoutExerciseId: string, input: NewWorkoutSet): Promise<WorkoutSet>;
  updateSet(id: string, patch: WorkoutSetPatch): Promise<void>;
  removeSet(id: string): Promise<void>;
  /** Finalizados, finishedAt decrescente. `before` filtra finishedAt < before. */
  listFinished(opts: { limit: number; before?: string }): Promise<Workout[]>;
}

export interface StatsRepo {
  /** Séries concluídas do exercício em treinos finalizados, por finishedAt e position crescentes. */
  completedSets(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<CompletedSetRecord[]>;
  /** Séries concluídas do exercício no treino finalizado mais recente que o contém, por position. */
  lastWorkoutSets(exerciseId: string, opts?: { excludeWorkoutId?: string }): Promise<WorkoutSet[]>;
}

export interface Repos {
  exercises: ExerciseRepo;
  routines: RoutineRepo;
  workouts: WorkoutRepo;
  stats: StatsRepo;
}

export type ReposFactory = (opts: { userId: string; seedExercises: Exercise[] }) => Promise<Repos>;
