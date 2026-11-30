import { byPosition, type RoutineDetail, type RoutineExercise, type RoutineSet } from '@/domain/types';
import { moveItem, normalizeSupersets, toggleSupersetWithNext } from '@/features/supersets';
import { nextSetType } from '@/features/workout/set-fields';

export type TargetField = 'targetWeightKg' | 'targetReps' | 'targetDurationS' | 'targetDistanceM';

/** Ações do editor. Os ids novos vêm prontos na ação: o reducer é puro (StrictMode-safe). */
export type DraftAction =
  | { type: 'rename'; name: string }
  | { type: 'addExercises'; items: { id: string; exerciseId: string; setIds: string[] }[] }
  | { type: 'removeExercise'; routineExerciseId: string }
  | { type: 'moveExercise'; routineExerciseId: string; direction: -1 | 1 }
  | { type: 'addSet'; routineExerciseId: string; setId: string }
  | { type: 'removeSet'; routineExerciseId: string; setId: string }
  | { type: 'cycleSetType'; routineExerciseId: string; setId: string }
  | { type: 'setRepsRange'; routineExerciseId: string; setId: string; min: number | null; max: number | null }
  | { type: 'setRoutineNotes'; notes: string }
  | { type: 'setTarget'; routineExerciseId: string; setId: string; field: TargetField; value: number | null }
  | { type: 'setRest'; routineExerciseId: string; restSeconds: number | null }
  | { type: 'toggleSupersetWithNext'; routineExerciseId: string }
  | { type: 'setNotes'; routineExerciseId: string; notes: string };

export const DEFAULT_ROUTINE_SETS = 3;

/** Opções do botão de descanso; `null` = padrão do perfil. */
export const REST_OPTIONS: (number | null)[] = [null, 30, 45, 60, 90, 120, 150, 180, 240, 300];

export function nextRestOption(current: number | null): number | null {
  const i = REST_OPTIONS.indexOf(current);
  return i < 0 ? null : REST_OPTIONS[(i + 1) % REST_OPTIONS.length];
}

export function emptyRoutine(id: string): RoutineDetail {
  return { id, name: '', notes: '', position: 0, exercises: [] };
}

const emptySet = (id: string, position: number): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: null, targetReps: null, targetRepsMax: null, targetDurationS: null, targetDistanceM: null,
});

/** Ordena exercícios e séries por position, renumera a partir de 0 e normaliza as superséries. */
export function normalizeDraft(d: RoutineDetail): RoutineDetail {
  const exercises = [...d.exercises].sort(byPosition).map((e, i) => ({
    ...e,
    position: i,
    sets: [...e.sets].sort(byPosition).map((s, j) => ({ ...s, position: j })),
  }));
  return { ...d, exercises: normalizeSupersets(exercises) };
}

const mapExercise = (d: RoutineDetail, id: string, fn: (e: RoutineExercise) => RoutineExercise): RoutineDetail => ({
  ...d,
  exercises: d.exercises.map((e) => (e.id === id ? fn(e) : e)),
});

const mapSet = (e: RoutineExercise, setId: string, fn: (s: RoutineSet) => RoutineSet): RoutineExercise => ({
  ...e,
  sets: e.sets.map((s) => (s.id === setId ? fn(s) : s)),
});

const ordered = (d: RoutineDetail) => [...d.exercises].sort(byPosition);

const withTarget = (s: RoutineSet, field: TargetField, value: number | null): RoutineSet => {
  const next = { ...s };
  next[field] = value;
  return next;
};

export function routineDraftReducer(state: RoutineDetail, action: DraftAction): RoutineDetail {
  switch (action.type) {
    case 'rename':
      return { ...state, name: action.name };
    case 'addExercises': {
      const start = state.exercises.length;
      const added: RoutineExercise[] = action.items.map((item, k) => ({
        id: item.id,
        exerciseId: item.exerciseId,
        position: start + k,
        supersetGroup: null,
        restSeconds: null,
        notes: '',
        sets: item.setIds.map((setId, j) => emptySet(setId, j)),
      }));
      return { ...state, exercises: [...ordered(state), ...added] };
    }
    case 'removeExercise':
      return normalizeDraft({ ...state, exercises: state.exercises.filter((e) => e.id !== action.routineExerciseId) });
    case 'moveExercise': {
      const list = ordered(state);
      const index = list.findIndex((e) => e.id === action.routineExerciseId);
      const moved = moveItem(list, index, action.direction).map((e, i) => ({ ...e, position: i }));
      return { ...state, exercises: normalizeSupersets(moved) };
    }
    case 'addSet':
      return mapExercise(state, action.routineExerciseId, (e) => {
        const sets = [...e.sets].sort(byPosition);
        const last = sets.length > 0 ? sets[sets.length - 1] : null;
        const position = last ? last.position + 1 : 0;
        const base = emptySet(action.setId, position);
        const copy = last
          ? { ...base, targetWeightKg: last.targetWeightKg, targetReps: last.targetReps, targetRepsMax: last.targetRepsMax, targetDurationS: last.targetDurationS, targetDistanceM: last.targetDistanceM }
          : base;
        return { ...e, sets: [...sets, copy] };
      });
    case 'removeSet':
      return mapExercise(state, action.routineExerciseId, (e) => ({
        ...e,
        sets: [...e.sets].sort(byPosition).filter((s) => s.id !== action.setId).map((s, j) => ({ ...s, position: j })),
      }));
    case 'cycleSetType':
      return mapExercise(state, action.routineExerciseId, (e) => mapSet(e, action.setId, (s) => ({ ...s, setType: nextSetType(s.setType) })));
    case 'setRepsRange':
      return mapExercise(state, action.routineExerciseId, (e) =>
        mapSet(e, action.setId, (s) => ({ ...s, targetReps: action.min, targetRepsMax: action.max })));
    case 'setRoutineNotes':
      return { ...state, notes: action.notes };
    case 'setTarget':
      return mapExercise(state, action.routineExerciseId, (e) => mapSet(e, action.setId, (s) => withTarget(s, action.field, action.value)));
    case 'setRest':
      return mapExercise(state, action.routineExerciseId, (e) => ({ ...e, restSeconds: action.restSeconds }));
    case 'setNotes':
      return mapExercise(state, action.routineExerciseId, (e) => ({ ...e, notes: action.notes }));
    case 'toggleSupersetWithNext':
      return { ...state, exercises: toggleSupersetWithNext(ordered(state), action.routineExerciseId) };
  }
}

/** Cria a ação de adicionar exercícios, gerando os ids (exercício + séries vazias). */
export function addExercisesAction(exerciseIds: string[], newId: () => string, setsPerExercise = DEFAULT_ROUTINE_SETS): DraftAction {
  return {
    type: 'addExercises',
    items: exerciseIds.map((exerciseId) => ({
      id: newId(),
      exerciseId,
      setIds: Array.from({ length: setsPerExercise }, () => newId()),
    })),
  };
}

/** Mensagem do primeiro problema que impede salvar, ou null. */
export function validateDraft(d: RoutineDetail): string | null {
  if (d.name.trim() === '') return 'Dê um nome à rotina.';
  if (d.exercises.length === 0) return 'Adicione ao menos um exercício.';
  return null;
}

export function nextRoutinePosition(routines: { position: number }[]): number {
  return routines.length === 0 ? 0 : Math.max(...routines.map((r) => r.position)) + 1;
}
