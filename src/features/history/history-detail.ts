import type { Repos } from '@/data/repositories/types';
import { routineFromWorkout } from '@/domain/routine-copy';
import type { Exercise, UnitSystem, WorkoutDetail } from '@/domain/types';
import { nextRoutinePosition } from '@/features/routines/routine-draft';
import { computeSummary, type WorkoutSummary } from '@/features/workout/summary';

export interface HistoryDetail {
  workout: WorkoutDetail;
  summary: WorkoutSummary;
  exercises: Map<string, Exercise>;
  unit: UnitSystem;
}

/** Treino finalizado com resumo e exercícios. `null` se não existe ou ainda está em andamento. */
export async function loadHistoryDetail(repos: Repos, workoutId: string): Promise<HistoryDetail | null> {
  const workout = await repos.workouts.get(workoutId);
  if (!workout || workout.finishedAt === null) return null;
  const summary = await computeSummary(repos, workoutId);
  if (!summary) return null;
  const ids = [...new Set(workout.exercises.map((e) => e.exerciseId))];
  const found = await Promise.all(ids.map((id) => repos.exercises.get(id)));
  const exercises = new Map(found.filter((e): e is Exercise => e !== null).map((e) => [e.id, e]));
  return { workout, summary, exercises, unit: summary.unit };
}

/** Spec §6.4: "salvar como rotina" — alvos = valores registrados, no fim da lista. */
export async function saveWorkoutAsRoutine(repos: Repos, workout: WorkoutDetail, newId: () => string): Promise<string> {
  const position = nextRoutinePosition(await repos.routines.list());
  const routine = routineFromWorkout(workout, newId, position);
  await repos.routines.save(routine);
  return routine.id;
}
