import type { Exercise, RoutineDetail, WorkoutDetail } from '@/domain/types';

export interface MemoryStore {
  userId: string;
  now: () => Date;
  newId: () => string;
  exercises: Exercise[];
  routines: RoutineDetail[];
  workouts: WorkoutDetail[];
}

export const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function notFound(kind: string, id: string): Error {
  return new Error(`${kind} não encontrado: ${id}`);
}
