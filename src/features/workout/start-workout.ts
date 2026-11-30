import type { Repos } from '@/data/repositories/types';
import { workoutExercisesFromRoutine } from '@/domain/routine-copy';
import type { WorkoutDetail } from '@/domain/types';
import type { RestNotifier } from '@/services/rest-notifier/types';
import { snapshotInstructions, snapshotTargets, type TargetsSnapshot } from './active-logic';

/**
 * Alvos da rotina congelados no início do treino, em memória (notas do Plano 2): editar a rotina no
 * meio do treino não muda os placeholders. Se o app reiniciar, a memória se perde e `loadTargets`
 * relê a rotina uma vez (melhor esforço) e congela a partir daí.
 */
const targetsByWorkout = new Map<string, TargetsSnapshot>();

export function rememberTargets(workoutId: string, targets: TargetsSnapshot): void {
  targetsByWorkout.set(workoutId, targets);
}

export function forgetTargets(workoutId: string): void {
  targetsByWorkout.delete(workoutId);
  instructionsByWorkout.delete(workoutId);
}

/** Instruções da rotina congeladas no início (mesma regra dos alvos). */
const instructionsByWorkout = new Map<string, Record<string, string>>();

export async function loadInstructions(repos: Repos, workout: WorkoutDetail): Promise<Record<string, string>> {
  const cached = instructionsByWorkout.get(workout.id);
  if (cached) return cached;
  const routine = workout.routineId ? await repos.routines.get(workout.routineId) : null;
  const instructions = snapshotInstructions(routine, workout);
  instructionsByWorkout.set(workout.id, instructions);
  return instructions;
}

/** Anotação geral da rotina de origem (spec §16.1). Lida a cada vez: o texto pode mudar na rotina. */
export async function loadRoutineNotes(repos: Repos, workout: WorkoutDetail): Promise<string> {
  if (!workout.routineId) return '';
  const routine = await repos.routines.get(workout.routineId);
  return routine?.notes.trim() ?? '';
}

export async function loadTargets(repos: Repos, workout: WorkoutDetail): Promise<TargetsSnapshot> {
  const cached = targetsByWorkout.get(workout.id);
  if (cached) return cached;
  const routine = workout.routineId ? await repos.routines.get(workout.routineId) : null;
  const targets = snapshotTargets(routine, workout);
  targetsByWorkout.set(workout.id, targets);
  return targets;
}

export function defaultWorkoutName(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return 'Treino da manhã';
  if (hour < 18) return 'Treino da tarde';
  return 'Treino da noite';
}

export function startEmptyWorkout(repos: Repos, now: Date = new Date()): Promise<WorkoutDetail> {
  return repos.workouts.start({ name: defaultWorkoutName(now), routineId: null, exercises: [] });
}

/** Copia a estrutura da rotina (spec §5) e congela os alvos para os placeholders. */
export async function startRoutineWorkout(repos: Repos, routineId: string): Promise<WorkoutDetail> {
  const routine = await repos.routines.get(routineId);
  if (!routine) throw new Error('Rotina não encontrada');
  const workout = await repos.workouts.start({
    name: routine.name,
    routineId: routine.id,
    exercises: workoutExercisesFromRoutine(routine),
  });
  rememberTargets(workout.id, snapshotTargets(routine, workout));
  instructionsByWorkout.set(workout.id, snapshotInstructions(routine, workout));
  return workout;
}

/** Encerra o descanso deste aparelho se ele pertence a `workoutId`. */
export async function stopRestFor(repos: Repos, notifier: RestNotifier, workoutId: string): Promise<void> {
  const rest = await repos.restTimer.get();
  if (rest?.workoutId !== workoutId) return;
  await repos.restTimer.clear();
  await notifier.cancel();
}

export async function discardWorkout(repos: Repos, notifier: RestNotifier, workoutId: string): Promise<void> {
  await stopRestFor(repos, notifier, workoutId);
  await repos.workouts.delete(workoutId);
  forgetTargets(workoutId);
}
