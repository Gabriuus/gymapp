import type { Profile, RestTimerState, UserRole } from '../repositories/types';
import type { Exercise, RoutineDetail, WorkoutDetail } from '@/domain/types';

export interface MemoryStore {
  userId: string;
  now: () => Date;
  newId: () => string;
  exercises: Exercise[];
  routines: RoutineDetail[];
  workouts: WorkoutDetail[];
  /** Ausente até a primeira atualização; `get` devolve `DEFAULT_PROFILE` nesse caso. */
  profile?: Profile;
  /** Papel sincronizado do servidor (ausente = `user`). */
  role?: UserRole;
  /** `@usuário` sincronizado (ausente = null). */
  username?: string;
  /** Perfil privado sincronizado (ausente = público). */
  isPrivate?: boolean;
  /** routineId → coachId das rotinas vinculadas (vêm do sync; o app nunca as cria). */
  routineCoaches: Record<string, string>;
  /** exerciseId → nota fixa (spec §16.1). */
  exerciseNotes: Record<string, string>;
  /** Descanso em andamento (ausente = nenhum). */
  restTimer?: RestTimerState;
  /** Avisa os assinantes de `Repos.subscribe`. Chamar após cada mutação bem-sucedida. */
  changed: () => void;
}

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Ordem binária de strings. Timestamps canônicos (toISOString) e ids comparam corretamente assim. */
export const compareAsc = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
export const compareDesc = (a: string, b: string): number => compareAsc(b, a);

/** Aplica um patch: só as chaves de `allowed`; `undefined` é ignorado, `null` limpa. */
export function applyPatch<T extends object>(target: T, patch: Partial<T>, allowed: readonly (keyof T)[]): void {
  for (const key of allowed) {
    const value = patch[key];
    if (value !== undefined) target[key] = clone(value) as T[typeof key];
  }
}

export function notFound(kind: string, id: string): Error {
  return new Error(`${kind} não encontrado: ${id}`);
}
