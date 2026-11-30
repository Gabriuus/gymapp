import type { Repos } from '@/data/repositories/types';
import { byPosition, type Exercise, type RoutineDetail, type RoutineExercise } from '@/domain/types';
import { nextRoutinePosition, normalizeDraft } from '@/features/routines/routine-draft';

const key = (e: Pick<Exercise, 'name' | 'trackingType'>) => `${e.name.trim().toLowerCase()}|${e.trackingType}`;

/**
 * Copia a rotina de outra pessoa para as suas (spec §16.2). A cópia é independente. Exercícios do
 * catálogo mantêm o id; os personalizados da outra pessoa viram seus (reaproveita um seu com o
 * mesmo nome e tipo, ou cria). Exercício que não dá para resolver é pulado. Devolve o id novo.
 */
export async function copyRoutine(repos: Repos, source: RoutineDetail, sourceExercises: Exercise[], newId: () => string): Promise<string> {
  const local = await repos.exercises.list();
  const localById = new Map(local.map((e) => [e.id, e]));
  const mineByKey = new Map(local.filter((e) => e.userId !== null && !e.archivedAt).map((e) => [key(e), e.id]));
  const theirsById = new Map(sourceExercises.map((e) => [e.id, e]));
  const resolved = new Map<string, string | null>();

  const resolve = async (exerciseId: string): Promise<string | null> => {
    const cached = resolved.get(exerciseId);
    if (cached !== undefined) return cached;
    let id: string | null = null;
    const known = localById.get(exerciseId);
    if (known && known.userId === null) {
      id = known.id;
    } else {
      const theirs = theirsById.get(exerciseId);
      if (theirs) {
        id = mineByKey.get(key(theirs)) ?? null;
        if (!id) {
          const created = await repos.exercises.create({
            name: theirs.name.trim(),
            trackingType: theirs.trackingType,
            primaryMuscle: theirs.primaryMuscle,
            secondaryMuscles: theirs.secondaryMuscles,
            equipment: theirs.equipment,
          });
          id = created.id;
          mineByKey.set(key(theirs), id);
        }
      }
    }
    resolved.set(exerciseId, id);
    return id;
  };

  const exercises: RoutineExercise[] = [];
  for (const re of [...source.exercises].sort(byPosition)) {
    const exerciseId = await resolve(re.exerciseId);
    if (!exerciseId) continue;
    exercises.push({
      ...re,
      id: newId(),
      exerciseId,
      position: exercises.length,
      sets: [...re.sets].sort(byPosition).map((s) => ({ ...s, id: newId() })),
    });
  }
  const id = newId();
  // normalizeDraft refaz as posições e desfaz superséries que ficaram com um exercício só.
  await repos.routines.save(normalizeDraft({
    id,
    name: source.name,
    notes: source.notes,
    position: nextRoutinePosition(await repos.routines.list()),
    exercises,
  }));
  return id;
}
