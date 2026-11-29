import type { Repos } from '@/data/repositories/types';
import { byPosition } from '@/domain/types';

export interface StudentRoutineSummary {
  id: string;
  name: string;
  /** Criada pelo treinador atual (só essas ele edita). */
  mine: boolean;
  exerciseNames: string[];
}

export interface TrainedExercise {
  id: string;
  name: string;
  /** Treinos finalizados com ao menos uma série concluída do exercício. */
  sessions: number;
  lastAt: string;
}

export interface StudentHome {
  routines: StudentRoutineSummary[];
  workoutCount: number;
  lastWorkoutAt: string | null;
  trained: TrainedExercise[];
}

export async function loadStudentHome(repos: Repos, coachId: string): Promise<StudentHome> {
  const [routines, catalog, finished] = await Promise.all([
    repos.routines.list(),
    repos.exercises.list({ includeArchived: true }),
    repos.workouts.listFinished({ limit: 100_000 }),
  ]);
  const names = new Map(catalog.map((e) => [e.id, e.name]));
  const summaries = await Promise.all(
    routines.map(async (r) => {
      const [detail, coach] = await Promise.all([repos.routines.get(r.id), repos.routines.coachOf(r.id)]);
      return {
        id: r.id,
        name: r.name,
        mine: coach === coachId,
        exerciseNames: [...(detail?.exercises ?? [])].sort(byPosition).map((e) => names.get(e.exerciseId) ?? 'Exercício'),
      };
    }),
  );

  const details = await Promise.all(finished.map((w) => repos.workouts.get(w.id)));
  const acc = new Map<string, { sessions: Set<string>; lastAt: string }>();
  for (const w of details) {
    if (!w?.finishedAt) continue;
    for (const we of w.exercises) {
      if (!we.sets.some((s) => s.completedAt !== null)) continue;
      const entry = acc.get(we.exerciseId) ?? { sessions: new Set<string>(), lastAt: w.finishedAt };
      entry.sessions.add(w.id);
      if (w.finishedAt > entry.lastAt) entry.lastAt = w.finishedAt;
      acc.set(we.exerciseId, entry);
    }
  }
  const trained = [...acc]
    .map(([id, e]) => ({ id, name: names.get(id) ?? 'Exercício indisponível', sessions: e.sessions.size, lastAt: e.lastAt }))
    .sort((a, b) => (a.lastAt === b.lastAt ? a.name.localeCompare(b.name, 'pt-BR') : a.lastAt < b.lastAt ? 1 : -1));

  return {
    routines: summaries,
    workoutCount: finished.length,
    lastWorkoutAt: finished[0]?.finishedAt ?? null,
    trained,
  };
}
