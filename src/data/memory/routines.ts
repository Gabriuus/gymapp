import { byPosition } from '@/domain/types';
import type { RoutineRepo } from '../repositories/types';
import { clone, type MemoryStore } from './store';

export function memoryRoutineRepo(store: MemoryStore): RoutineRepo {
  return {
    async list() {
      return clone(store.routines)
        .sort(byPosition)
        .map(({ id, name, notes, position }) => ({ id, name, notes, position }));
    },

    async get(id) {
      const found = store.routines.find((r) => r.id === id);
      return found ? clone(found) : null;
    },

    async save(detail) {
      store.routines = store.routines.filter((r) => r.id !== detail.id);
      store.routines.push(clone(detail));
      store.changed();
    },

    async delete(id) {
      store.routines = store.routines.filter((r) => r.id !== id);
      delete store.routineCoaches[id];
      store.changed();
    },

    async coachOf(id) {
      return store.routineCoaches[id] ?? null;
    },
  };
}
