import { byPosition, type WorkoutDetail } from './types';

export function restEndsAtFrom(seconds: number, now: Date): string {
  return new Date(now.getTime() + seconds * 1000).toISOString();
}

export function restRemainingSeconds(restEndsAt: string | null, now: Date): number {
  if (restEndsAt === null) return 0;
  const ms = new Date(restEndsAt).getTime() - now.getTime();
  return Math.max(0, Math.ceil(ms / 1000));
}

export function adjustRestEnd(restEndsAt: string, deltaSeconds: number, now: Date): string | null {
  const end = new Date(restEndsAt).getTime() + deltaSeconds * 1000;
  return end <= now.getTime() ? null : new Date(end).toISOString();
}

/**
 * Segundos de descanso a iniciar após concluir `setId`, ou null se não deve iniciar.
 * Numa supersérie, só o último exercício do grupo (por position) dispara o descanso.
 */
export function restAfterCompletion(w: WorkoutDetail, setId: string, defaultRestSeconds: number): number | null {
  const exercise = w.exercises.find((e) => e.sets.some((s) => s.id === setId));
  if (!exercise) return null;
  if (exercise.supersetGroup !== null) {
    const group = w.exercises.filter((e) => e.supersetGroup === exercise.supersetGroup).sort(byPosition);
    if (group[group.length - 1].id !== exercise.id) return null;
  }
  return exercise.restSeconds ?? defaultRestSeconds;
}
