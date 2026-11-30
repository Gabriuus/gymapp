import type { RoutineDetail } from '@/domain/types';
import {
  addExercisesAction, emptyRoutine, nextRestOption, nextRoutinePosition, normalizeDraft, routineDraftReducer, validateDraft,
} from '@/features/routines/routine-draft';

function counter() {
  let n = 0;
  return () => `id-${++n}`;
}

function withTwoExercises(): RoutineDetail {
  const newId = counter();
  return routineDraftReducer(emptyRoutine('r1'), addExercisesAction(['bench', 'pullup'], newId));
}

describe('routineDraftReducer', () => {
  it('renomeia', () => {
    expect(routineDraftReducer(emptyRoutine('r1'), { type: 'rename', name: 'Push' }).name).toBe('Push');
  });

  it('adiciona exercícios com 3 séries normais vazias', () => {
    const d = withTwoExercises();
    expect(d.exercises.map((e) => [e.id, e.exerciseId, e.position])).toEqual([['id-1', 'bench', 0], ['id-5', 'pullup', 1]]);
    expect(d.exercises[0].sets.map((s) => [s.id, s.position, s.setType, s.targetReps])).toEqual([
      ['id-2', 0, 'normal', null], ['id-3', 1, 'normal', null], ['id-4', 2, 'normal', null],
    ]);
    expect(d.exercises[0].supersetGroup).toBeNull();
    expect(d.exercises[0].restSeconds).toBeNull();
  });

  it('define alvo, cicla tipo e adiciona série copiando os alvos da última', () => {
    let d = withTwoExercises();
    d = routineDraftReducer(d, { type: 'setTarget', routineExerciseId: 'id-1', setId: 'id-4', field: 'targetWeightKg', value: 60 });
    d = routineDraftReducer(d, { type: 'setTarget', routineExerciseId: 'id-1', setId: 'id-4', field: 'targetReps', value: 10 });
    d = routineDraftReducer(d, { type: 'cycleSetType', routineExerciseId: 'id-1', setId: 'id-2' });
    d = routineDraftReducer(d, { type: 'addSet', routineExerciseId: 'id-1', setId: 'novo' });
    const sets = d.exercises[0].sets;
    expect(sets[0].setType).toBe('warmup');
    expect(sets.map((s) => s.id)).toEqual(['id-2', 'id-3', 'id-4', 'novo']);
    expect(sets[3]).toEqual({ id: 'novo', position: 3, setType: 'normal', targetWeightKg: 60, targetReps: 10, targetRepsMax: null, targetDurationS: null, targetDistanceM: null });
  });

  it('faixa de repetições é copiada pela série nova; anotações da rotina', () => {
    let d = routineDraftReducer(withTwoExercises(), { type: 'setRepsRange', routineExerciseId: 'id-1', setId: 'id-4', min: 8, max: 12 });
    d = routineDraftReducer(d, { type: 'addSet', routineExerciseId: 'id-1', setId: 'novo' });
    expect(d.exercises[0].sets[3]).toMatchObject({ id: 'novo', targetReps: 8, targetRepsMax: 12 });
    d = routineDraftReducer(d, { type: 'setRoutineNotes', notes: 'Foco em técnica' });
    expect(d.notes).toBe('Foco em técnica');
  });

  it('remove série e renumera', () => {
    const d = routineDraftReducer(withTwoExercises(), { type: 'removeSet', routineExerciseId: 'id-1', setId: 'id-3' });
    expect(d.exercises[0].sets.map((s) => [s.id, s.position])).toEqual([['id-2', 0], ['id-4', 1]]);
  });

  it('descanso e supersérie', () => {
    let d = withTwoExercises();
    d = routineDraftReducer(d, { type: 'setRest', routineExerciseId: 'id-5', restSeconds: 120 });
    d = routineDraftReducer(d, { type: 'toggleSupersetWithNext', routineExerciseId: 'id-1' });
    expect(d.exercises.map((e) => e.supersetGroup)).toEqual([1, 1]);
    expect(d.exercises[1].restSeconds).toBe(120);
    d = routineDraftReducer(d, { type: 'toggleSupersetWithNext', routineExerciseId: 'id-1' });
    expect(d.exercises.map((e) => e.supersetGroup)).toEqual([null, null]);
  });

  it('remover exercício renumera e desfaz o grupo que sobra com 1', () => {
    let d = routineDraftReducer(withTwoExercises(), { type: 'toggleSupersetWithNext', routineExerciseId: 'id-1' });
    d = routineDraftReducer(d, { type: 'removeExercise', routineExerciseId: 'id-1' });
    expect(d.exercises.map((e) => [e.id, e.position, e.supersetGroup])).toEqual([['id-5', 0, null]]);
  });

  it('move exercício e renumera as posições', () => {
    const d = routineDraftReducer(withTwoExercises(), { type: 'moveExercise', routineExerciseId: 'id-5', direction: -1 });
    expect(d.exercises.map((e) => [e.id, e.position])).toEqual([['id-5', 0], ['id-1', 1]]);
  });
});

describe('normalizeDraft', () => {
  it('ordena por position e renumera exercícios e séries a partir de 0', () => {
    const d: RoutineDetail = {
      id: 'r', name: 'X', notes: '', position: 3,
      exercises: [
        { id: 'b', exerciseId: 'e2', position: 7, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
        { id: 'a', exerciseId: 'e1', position: 2, supersetGroup: null, restSeconds: null, notes: '', sets: [
          { id: 's2', position: 9, setType: 'normal', targetWeightKg: null, targetReps: null, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
          { id: 's1', position: 4, setType: 'normal', targetWeightKg: null, targetReps: null, targetRepsMax: null, targetDurationS: null, targetDistanceM: null },
        ] },
      ],
    };
    const n = normalizeDraft(d);
    expect(n.exercises.map((e) => [e.id, e.position])).toEqual([['a', 0], ['b', 1]]);
    expect(n.exercises[0].sets.map((s) => [s.id, s.position])).toEqual([['s1', 0], ['s2', 1]]);
    expect(n.position).toBe(3);
  });
});

describe('auxiliares', () => {
  it('validateDraft exige nome e exercício', () => {
    expect(validateDraft(emptyRoutine('r'))).toBe('Dê um nome à rotina.');
    expect(validateDraft({ ...emptyRoutine('r'), name: '  Push ' })).toBe('Adicione ao menos um exercício.');
    expect(validateDraft({ ...withTwoExercises(), name: 'Push' })).toBeNull();
  });

  it('nextRoutinePosition', () => {
    expect(nextRoutinePosition([])).toBe(0);
    expect(nextRoutinePosition([{ position: 0 }, { position: 4 }])).toBe(5);
  });

  it('nextRestOption cicla padrão → 30s → ... → 5min → padrão', () => {
    expect(nextRestOption(null)).toBe(30);
    expect(nextRestOption(90)).toBe(120);
    expect(nextRestOption(300)).toBeNull();
    expect(nextRestOption(100)).toBeNull();
  });
});

describe('instrução da rotina', () => {
  it('setNotes altera a instrução do exercício', () => {
    const state = routineDraftReducer(emptyRoutine('r1'), addExercisesAction(['e1'], counter(), 1));
    const reId = state.exercises[0].id;
    const next = routineDraftReducer(state, { type: 'setNotes', routineExerciseId: reId, notes: 'Descer em 3 s' });
    expect(next.exercises[0].notes).toBe('Descer em 3 s');
    expect(state.exercises[0].notes).toBe('');
  });
});
