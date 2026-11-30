import { normalizeSearch } from '@/domain/text';
import type { Exercise } from '@/domain/types';
import type { ExerciseFilter, ExercisePatch, ExerciseRepo, NewExercise } from '../repositories/types';
import { clone, notFound, type MemoryStore } from './store';

const collator = new Intl.Collator('pt-BR');

export function memoryExerciseRepo(store: MemoryStore): ExerciseRepo {
  const visible = (e: Exercise) => e.userId === null || e.userId === store.userId;

  return {
    async list(filter: ExerciseFilter = {}) {
      const query = filter.query ? normalizeSearch(filter.query) : '';
      return clone(
        store.exercises
          .filter(visible)
          .filter((e) => filter.includeArchived || e.archivedAt === null)
          .filter((e) => !query || normalizeSearch(e.name).includes(query))
          .filter((e) => !filter.primaryMuscle || e.primaryMuscle === filter.primaryMuscle)
          .filter((e) => !filter.equipment || e.equipment === filter.equipment)
          .sort((a, b) => collator.compare(a.name, b.name)),
      );
    },

    async get(id) {
      const found = store.exercises.find((e) => e.id === id && visible(e));
      return found ? clone(found) : null;
    },

    async create(input: NewExercise, opts: { catalog?: boolean } = {}) {
      if (opts.catalog && store.role !== 'admin') throw new Error('Apenas o admin cria exercícios do catálogo');
      const exercise: Exercise = {
        id: store.newId(),
        userId: opts.catalog ? null : store.userId,
        name: input.name,
        trackingType: input.trackingType,
        primaryMuscle: input.primaryMuscle,
        secondaryMuscles: [...input.secondaryMuscles],
        equipment: input.equipment,
        archivedAt: null, imageUrl: null,
      };
      store.exercises.push(exercise);
      store.changed();
      return clone(exercise);
    },

    async update(id, patch: ExercisePatch) {
      const found = store.exercises.find((e) => e.id === id && visible(e));
      if (!found) throw notFound('Exercício', id);
      if (found.userId === null && store.role !== 'admin') throw new Error('Exercícios do catálogo não podem ser editados');
      const name = patch.name === undefined ? undefined : patch.name.trim();
      if (name === '') throw new Error('Nome do exercício não pode ficar vazio');
      if (name !== undefined) found.name = name;
      if (patch.trackingType !== undefined) found.trackingType = patch.trackingType;
      if (patch.primaryMuscle !== undefined) found.primaryMuscle = patch.primaryMuscle;
      if (patch.secondaryMuscles !== undefined) found.secondaryMuscles = [...patch.secondaryMuscles];
      if (patch.equipment !== undefined) found.equipment = patch.equipment;
      if (patch.imageUrl !== undefined) found.imageUrl = patch.imageUrl;
      store.changed();
    },

    async archive(id) {
      const found = store.exercises.find((e) => e.id === id && visible(e));
      if (!found) throw notFound('Exercício', id);
      if (found.userId === null) throw new Error('Exercícios do catálogo não podem ser arquivados');
      found.archivedAt = store.now().toISOString();
      store.changed();
    },
  };
}
