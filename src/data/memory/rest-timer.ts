import { canonicalRestState } from '../repositories/rest-timer-rules';
import type { RestTimerRepo } from '../repositories/types';
import type { MemoryStore } from './store';

export function memoryRestTimerRepo(store: MemoryStore): RestTimerRepo {
  return {
    async get() {
      return store.restTimer ? { ...store.restTimer } : null;
    },
    async set(state) {
      const { workoutId, restEndsAt } = canonicalRestState(state);
      store.restTimer = { workoutId, restEndsAt };
      store.changed();
    },
    async clear() {
      store.restTimer = undefined;
      store.changed();
    },
  };
}
