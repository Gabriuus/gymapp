import type { ExerciseNoteRepo } from '../repositories/types';
import type { MemoryStore } from './store';

export function memoryExerciseNoteRepo(store: MemoryStore): ExerciseNoteRepo {
  return {
    async get(exerciseId) {
      return store.exerciseNotes[exerciseId] ?? '';
    },
    async set(exerciseId, note) {
      const text = note.trim();
      if (text) store.exerciseNotes[exerciseId] = text;
      else delete store.exerciseNotes[exerciseId];
      store.changed();
    },
    async all() {
      return { ...store.exerciseNotes };
    },
  };
}
