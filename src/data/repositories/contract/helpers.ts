import type { NewWorkoutExercise, SetType } from '@/domain/types';
import type { Repos } from '../types';

export interface SetSpec {
  weightKg: number;
  reps: number;
  done: boolean;
  setType?: SetType;
}

export interface ExerciseSpec {
  exerciseId: string;
  sets: SetSpec[];
}

const toNew = ({ exerciseId, sets }: ExerciseSpec): NewWorkoutExercise => ({
  exerciseId,
  sets: sets.map((s) => ({ setType: s.setType ?? 'normal', weightKg: s.weightKg, reps: s.reps })),
});

/** Cria um treino finalizado em `finishedAt` com vários exercícios; séries `done` ficam concluídas. */
export async function finishedWorkoutWith(repos: Repos, finishedAt: string, exercises: ExerciseSpec[]): Promise<string> {
  const w = await repos.workouts.start({ name: 'Treino', routineId: null, exercises: exercises.map(toNew) });
  for (let e = 0; e < exercises.length; e++) {
    const specs = exercises[e].sets;
    for (let i = 0; i < specs.length; i++) {
      if (specs[i].done) await repos.workouts.updateSet(w.exercises[e].sets[i].id, { completedAt: finishedAt });
    }
  }
  await repos.workouts.update(w.id, { startedAt: finishedAt, finishedAt });
  return w.id;
}

/** Atalho para um treino finalizado com um único exercício. */
export function finishedWorkout(repos: Repos, finishedAt: string, exerciseId: string, sets: SetSpec[]): Promise<string> {
  return finishedWorkoutWith(repos, finishedAt, [{ exerciseId, sets }]);
}

/** Comparações por código de unidade, iguais ao `ORDER BY id` de um banco com collation binária. */
export const byIdAsc = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
export const byIdDesc = (a: string, b: string) => (a < b ? 1 : a > b ? -1 : 0);

/**
 * Espera `predicate` ficar verdadeiro (a notificação de mudança pode ser assíncrona num adaptador).
 * Falha após `timeoutMs`.
 */
export async function eventually(predicate: () => boolean, timeoutMs = 1000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('condição não satisfeita a tempo');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/** Dá tempo para notificações assíncronas pendentes chegarem antes de afirmar que nada aconteceu. */
export const settle = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));
