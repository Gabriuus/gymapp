import { canonicalRestEnd } from '../repositories/rest-timer-rules';
import type { RestTimerRepo } from '../repositories/types';
import type { MemoryStore } from './store';

export function memoryRestTimerRepo(store: MemoryStore): RestTimerRepo {
  return {
    async get() {
      return store.restTimer ? { ...store.restTimer } : null;
    },
    async set(state) {
      const restEndsAt = canonicalRestEnd(state.restEndsAt);
      store.restTimer = { workoutId: state.workoutId, restEndsAt };
      store.changed();
    },
    async clear() {
      store.restTimer = undefined;
      store.changed();
    },
  };
}
