import type { Exercise, RoutineDetail, WorkoutDetail } from '@/domain/types';

export interface MemoryStore {
  userId: string;
  now: () => Date;
  newId: () => string;
  exercises: Exercise[];
  routines: RoutineDetail[];
  workouts: WorkoutDetail[];
  /** Avisa os assinantes de `Repos.subscribe`. Chamar após cada mutação bem-sucedida. */
  changed: () => void;
}

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Ordem binária de strings. Timestamps canônicos (toISOString) e ids comparam corretamente assim. */
export const compareAsc = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export const compareDesc = (a: string, b: string): number => compareAsc(b, a);

/** Aplica um patch: chaves `undefined` são ignoradas, `null` limpa. */
export function applyPatch<T extends object>(target: T, patch: Partial<T>): void {
  for (const key of Object.keys(patch) as (keyof T)[]) {
    const value = patch[key];
    if (value !== undefined) target[key] = clone(value) as T[keyof T];
  }
}

export function notFound(kind: string, id: string): Error {
  return new Error(`${kind} não encontrado: ${id}`);
}
