import {
  byPosition,
  type NewWorkoutExercise,
  type NewWorkoutSet,
  type Workout,
  type WorkoutDetail,
  type WorkoutExercise,
  type WorkoutSet,
} from '@/domain/types';
import type { WorkoutRepo } from '../repositories/types';
import { clone, notFound, type MemoryStore } from './store';

const summary = ({ id, routineId, name, notes, startedAt, finishedAt }: WorkoutDetail): Workout => ({
  id, routineId, name, notes, startedAt, finishedAt,
});

const nextPosition = (items: { position: number }[]) =>
  items.length === 0 ? 0 : Math.max(...items.map((i) => i.position)) + 1;

export function memoryWorkoutRepo(store: MemoryStore): WorkoutRepo {
  const buildSet = (workoutExerciseId: string, input: NewWorkoutSet, position: number): WorkoutSet => ({
    id: store.newId(),
    workoutExerciseId,
    position,
    setType: input.setType ?? 'normal',
    weightKg: input.weightKg ?? null,
    reps: input.reps ?? null,
    durationS: input.durationS ?? null,
    distanceM: input.distanceM ?? null,
    rpe: null,
    completedAt: null,
  });

  const buildExercise = (workoutId: string, input: NewWorkoutExercise, position: number): WorkoutExercise => {
    const id = store.newId();
    return {
      id,
      workoutId,
      exerciseId: input.exerciseId,
      position,
      supersetGroup: input.supersetGroup ?? null,
      restSeconds: input.restSeconds ?? null,
      notes: input.notes ?? '',
      sets: (input.sets ?? []).map((s, i) => buildSet(id, s, i)),
    };
  };

  const findWorkout = (id: string) => {
    const w = store.workouts.find((x) => x.id === id);
    if (!w) throw notFound('Treino', id);
    return w;
  };

  const findExercise = (id: string) => {
    for (const w of store.workouts) {
      const e = w.exercises.find((x) => x.id === id);
      if (e) return { workout: w, exercise: e };
    }
    throw notFound('Exercício do treino', id);
  };

  const findSet = (id: string) => {
    for (const w of store.workouts) {
      for (const e of w.exercises) {
        const s = e.sets.find((x) => x.id === id);
        if (s) return { exercise: e, set: s };
      }
    }
    throw notFound('Série', id);
  };

  const sorted = (w: WorkoutDetail): WorkoutDetail => {
    const copy = clone(w);
    copy.exercises.sort(byPosition);
    for (const e of copy.exercises) e.sets.sort(byPosition);
    return copy;
  };

  const unfinished = () =>
    store.workouts.filter((w) => w.finishedAt === null).sort((a, b) => b.startedAt.localeCompare(a.startedAt));

  return {
    async getActive() {
      const [first] = unfinished();
      return first ? sorted(first) : null;
    },

    async listUnfinished() {
      return unfinished().map(summary);
    },

    async start(input) {
      const id = store.newId();
      const workout: WorkoutDetail = {
        id,
        routineId: input.routineId,
        name: input.name,
        notes: '',
        startedAt: store.now().toISOString(),
        finishedAt: null,
        exercises: input.exercises.map((e, i) => buildExercise(id, e, i)),
      };
      store.workouts.push(workout);
      return sorted(workout);
    },

    async get(id) {
      const w = store.workouts.find((x) => x.id === id);
      return w ? sorted(w) : null;
    },

    async update(id, patch) {
      Object.assign(findWorkout(id), clone(patch));
    },

    async delete(id) {
      store.workouts = store.workouts.filter((w) => w.id !== id);
    },

    async addExercise(workoutId, input) {
      const w = findWorkout(workoutId);
      const exercise = buildExercise(workoutId, input, nextPosition(w.exercises));
      w.exercises.push(exercise);
      return clone(exercise);
    },

    async updateExercise(id, patch) {
      Object.assign(findExercise(id).exercise, clone(patch));
    },

    async removeExercise(id) {
      const { workout } = findExercise(id);
      workout.exercises = workout.exercises.filter((e) => e.id !== id);
    },

    async addSet(workoutExerciseId, input) {
      const { exercise } = findExercise(workoutExerciseId);
      const set = buildSet(workoutExerciseId, input, nextPosition(exercise.sets));
      exercise.sets.push(set);
      return clone(set);
    },

    async updateSet(id, patch) {
      Object.assign(findSet(id).set, clone(patch));
    },

    async removeSet(id) {
      const { exercise } = findSet(id);
      exercise.sets = exercise.sets.filter((s) => s.id !== id);
    },

    async listFinished({ limit, before }) {
      return store.workouts
        .filter((w) => w.finishedAt !== null && (before === undefined || w.finishedAt < before))
        .sort((a, b) => (b.finishedAt as string).localeCompare(a.finishedAt as string))
        .slice(0, limit)
        .map(summary);
    },
  };
}
