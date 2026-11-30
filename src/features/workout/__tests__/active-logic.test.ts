import { BENCH_ID, GLOBAL_EXERCISES, PULLUP_ID } from '@/data/repositories/contract/fixtures';
import type { Exercise, RoutineDetail, RoutineSet, WorkoutDetail, WorkoutExercise, WorkoutSet } from '@/domain/types';
import {
  buildExerciseVMs, completeSetPatch, elapsedSeconds, fieldUpdatePatch, finishDecision, headerStats,
  moveExerciseChanges, overridesFromDrafts, removeExerciseChanges, snapshotTargets, supersetChanges, uncompleteSetPatch,
} from '@/features/workout/active-logic';

const PLANK_ID = GLOBAL_EXERCISES[2].id;
const NOW = new Date('2026-11-28T10:02:05.000Z');
const byId = new Map<string, Exercise>(GLOBAL_EXERCISES.map((e) => [e.id, e]));

const set = (id: string, position: number, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id, workoutExerciseId: 'we', position, setType: 'normal', weightKg: null, reps: null, durationS: null, distanceM: null, rpe: null, completedAt: null, ...extra,
});
const wex = (id: string, exerciseId: string, position: number, sets: WorkoutSet[], supersetGroup: number | null = null): WorkoutExercise => ({
  id, workoutId: 'w', exerciseId, position, supersetGroup, restSeconds: null, notes: '', sets,
});
const workout = (exercises: WorkoutExercise[]): WorkoutDetail => ({
  id: 'w', routineId: 'r', name: 'Push', notes: '', startedAt: '2026-11-28T10:00:00.000Z', finishedAt: null, exercises,
});
const target = (id: string, position: number, weight: number | null, reps: number | null): RoutineSet => ({
  id, position, setType: 'normal', targetWeightKg: weight, targetReps: reps, targetRepsMax: null, targetDurationS: null, targetDistanceM: null,
});
const done = '2026-11-28T10:01:00.000Z';

describe('snapshotTargets', () => {
  const routine: RoutineDetail = {
    id: 'r', name: 'Push', notes: '', position: 0,
    exercises: [
      { id: 're3', exerciseId: BENCH_ID, position: 2, supersetGroup: null, restSeconds: null, notes: '', sets: [target('t5', 0, 40, 15)] },
      { id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: null, notes: '', sets: [target('t2', 1, 60, 8), target('t1', 0, 60, 10)] },
      { id: 're2', exerciseId: PULLUP_ID, position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [target('t3', 0, null, 12)] },
    ],
  };

  it('casa a k-ésima ocorrência de cada exercício', () => {
    const w = workout([wex('we1', BENCH_ID, 0, []), wex('we2', PULLUP_ID, 1, []), wex('we3', BENCH_ID, 2, [])]);
    const snap = snapshotTargets(routine, w);
    expect(snap.we1).toEqual([
      { weightKg: 60, reps: 10, durationS: null, distanceM: null, repsMax: null },
      { weightKg: 60, reps: 8, durationS: null, distanceM: null, repsMax: null },
    ]);
    expect(snap.we2).toEqual([{ weightKg: null, reps: 12, durationS: null, distanceM: null, repsMax: null }]);
    expect(snap.we3).toEqual([{ weightKg: 40, reps: 15, durationS: null, distanceM: null, repsMax: null }]);
  });

  it('sem rotina não há alvos', () => {
    expect(snapshotTargets(null, workout([wex('we1', BENCH_ID, 0, [])]))).toEqual({});
  });
});

describe('buildExerciseVMs', () => {
  const previousSets = {
    [BENCH_ID]: [
      set('p0', 0, { weightKg: 80, reps: 8, completedAt: done }),
      set('p1', 1, { weightKg: 85, reps: 6 }),
      set('p2', 2, { weightKg: 85, reps: 6, completedAt: done }),
    ],
  };
  const targets = { we1: [null, { weightKg: 60, reps: 10, durationS: null, distanceM: null, repsMax: null }, null] };

  it('placeholder = anterior da mesma posição, senão o alvo', () => {
    const w = workout([wex('we1', BENCH_ID, 0, [set('s2', 2), set('s0', 0, { setType: 'warmup' }), set('s1', 1)])]);
    const [vm] = buildExerciseVMs({ workout: w, exercisesById: byId, previousSets, targets });
    expect(vm.name).toBe('Supino reto (barra)');
    expect(vm.fields).toEqual(['weightKg', 'reps']);
    expect(vm.rows.map((r) => r.set.id)).toEqual(['s0', 's1', 's2']);
    expect(vm.rows.map((r) => r.badge)).toEqual(['A', '1', '2']);
    expect(vm.rows[0].placeholder).toEqual({ weightKg: 80, reps: 8, durationS: null, distanceM: null });
    expect(vm.rows[1].previous).toBeNull();
    expect(vm.rows[1].placeholder).toEqual({ weightKg: 60, reps: 10, durationS: null, distanceM: null, repsMax: null });
    expect(vm.rows[2].placeholder).toEqual({ weightKg: 85, reps: 6, durationS: null, distanceM: null });
  });

  it('alvo em faixa vira dica "8–12" só quando não há valor anterior', () => {
    const range = { we1: [{ weightKg: 60, reps: 8, durationS: null, distanceM: null, repsMax: 12 }, { weightKg: 60, reps: 8, durationS: null, distanceM: null, repsMax: 12 }] };
    const w = workout([wex('we1', BENCH_ID, 0, [set('s0', 0), set('s1', 1)])]);
    const prevFirstOnly = { [BENCH_ID]: [set('p0', 0, { weightKg: 80, reps: 10, completedAt: done })] };
    const [vm] = buildExerciseVMs({ workout: w, exercisesById: byId, previousSets: prevFirstOnly, targets: range });
    expect(vm.rows[0].repsHint).toBeNull();
    expect(vm.rows[1].repsHint).toBe('8–12');
    expect(vm.rows[1].placeholder?.reps).toBe(8);
  });

  it('ordem, supersérie e exercício indisponível', () => {
    const w = workout([
      wex('we2', PULLUP_ID, 1, [], 1),
      wex('we1', BENCH_ID, 0, [], 1),
      wex('we3', 'sumiu', 2, []),
    ]);
    const vms = buildExerciseVMs({ workout: w, exercisesById: byId, previousSets: {}, targets: {} });
    expect(vms.map((v) => [v.workoutExercise.id, v.linkedWithNext, v.isFirst, v.isLast])).toEqual([
      ['we1', true, true, false], ['we2', false, false, false], ['we3', false, false, true],
    ]);
    expect(vms[1].fields).toEqual(['weightKg', 'reps']);
    expect(vms[2].name).toBe('Exercício indisponível');
    expect(vms[2].trackingType).toBe('weight_reps');
  });
});

describe('✓ e edição', () => {
  const placeholder = { weightKg: 80, reps: 8, durationS: null, distanceM: null };

  it('campos vazios aceitam o placeholder', () => {
    expect(completeSetPatch('weight_reps', { set: set('s', 0), placeholder }, {}, NOW)).toEqual({
      ok: true,
      patch: { weightKg: 80, reps: 8, durationS: null, distanceM: null, rpe: null, completedAt: NOW.toISOString() },
    });
  });

  it('o digitado vence o placeholder', () => {
    const result = completeSetPatch('weight_reps', { set: set('s', 0, { reps: 10 }), placeholder }, { weightKg: 82.5 }, NOW);
    expect(result).toMatchObject({ ok: true, patch: { weightKg: 82.5, reps: 10 } });
  });

  it('sem valor algum devolve os campos obrigatórios', () => {
    expect(completeSetPatch('weight_reps', { set: set('s', 0), placeholder: null }, {}, NOW)).toEqual({
      ok: false, errors: { weightKg: 'Obrigatório', reps: 'Obrigatório' },
    });
    expect(completeSetPatch('duration', { set: set('s', 0), placeholder: null }, {}, NOW)).toEqual({
      ok: false, errors: { durationS: 'Obrigatório' },
    });
  });

  it('valor inválido não conclui', () => {
    const result = completeSetPatch('weight_reps', { set: set('s', 0), placeholder }, { reps: 8.5 }, NOW);
    expect(result).toEqual({ ok: false, errors: { reps: 'Use um número inteiro ≥ 0' } });
  });

  it('desmarcar limpa completedAt', () => {
    expect(uncompleteSetPatch()).toEqual({ completedAt: null });
  });

  it('edição de campo', () => {
    expect(fieldUpdatePatch('weight_reps', set('s', 0, { weightKg: 80 }), 'weightKg', null)).toEqual({ ok: true, patch: { weightKg: null } });
    expect(fieldUpdatePatch('weight_reps', set('s', 0, { weightKg: 80, reps: 8, completedAt: done }), 'reps', null)).toEqual({ ok: false, error: 'Obrigatório' });
    expect(fieldUpdatePatch('weight_reps', set('s', 0), 'weightKg', -5)).toEqual({ ok: false, error: 'Não pode ser negativo' });
    expect(fieldUpdatePatch('bodyweight_reps', set('s', 0), 'weightKg', -20)).toEqual({ ok: true, patch: { weightKg: -20 } });
    expect(fieldUpdatePatch('weight_reps', set('s', 0), 'rpe', 8.5)).toEqual({ ok: true, patch: { rpe: 8.5 } });
  });

  it('edição sem mudança não gera patch', () => {
    expect(fieldUpdatePatch('weight_reps', set('s', 0, { weightKg: 80, reps: 8, completedAt: done }), 'weightKg', 80)).toEqual({ ok: true, patch: {} });
  });

  it('rascunhos viram overrides sem deriva de unidade', () => {
    const stored = set('s', 0, { weightKg: 80, reps: 8 });
    // 80 kg exibido em lb é "176,4": reconverter daria 80,014 kg. Texto inalterado não entra.
    expect(overridesFromDrafts(stored, { weightKg: '176,4', reps: '8' }, 'imperial')).toEqual({ ok: true, overrides: {} });
    expect(overridesFromDrafts(stored, { weightKg: '100', reps: '10', rpe: '' }, 'metric')).toEqual({ ok: true, overrides: { weightKg: 100, reps: 10 } });
    expect(overridesFromDrafts(stored, { weightKg: '' }, 'metric')).toEqual({ ok: true, overrides: { weightKg: null } });
    expect(overridesFromDrafts(stored, { reps: 'abc', durationS: '1:75' }, 'metric')).toEqual({
      ok: false, errors: { reps: 'Número inválido', durationS: 'Use segundos ou m:ss' },
    });
  });
});

describe('cabeçalho e finalizar', () => {
  const w = workout([
    wex('we1', BENCH_ID, 0, [
      set('a', 0, { setType: 'warmup', weightKg: 40, reps: 10, completedAt: done }),
      set('b', 1, { weightKg: 80, reps: 8, completedAt: done }),
      set('c', 2, { weightKg: 80, reps: 8 }),
    ]),
    wex('we2', PLANK_ID, 1, [set('d', 0, { durationS: 60, completedAt: done })]),
  ]);

  it('duração, volume sem aquecimento e séries concluídas', () => {
    expect(elapsedSeconds(w.startedAt, NOW)).toBe(125);
    expect(headerStats(w, (id) => byId.get(id)?.trackingType, NOW)).toEqual({ durationS: 125, volumeKg: 640, completedSets: 3 });
  });

  it('sem série concluída pede para descartar', () => {
    expect(finishDecision(w)).toBe('finish');
    expect(finishDecision(workout([wex('we1', BENCH_ID, 0, [set('x', 0)])]))).toBe('confirm-discard');
  });
});

describe('mudanças de estrutura', () => {
  const w = () => workout([wex('a', BENCH_ID, 0, [], 1), wex('b', PULLUP_ID, 1, [], 1), wex('c', PLANK_ID, 2, [])]);

  it('mover para fora do grupo desfaz o grupo e renumera', () => {
    expect(moveExerciseChanges(w(), 'c', -1)).toEqual([
      { id: 'a', patch: { supersetGroup: null } },
      { id: 'c', patch: { position: 1 } },
      { id: 'b', patch: { position: 2, supersetGroup: null } },
    ]);
    expect(moveExerciseChanges(w(), 'a', -1)).toEqual([]);
  });

  it('ligar e separar supersérie', () => {
    expect(supersetChanges(w(), 'b')).toEqual([{ id: 'c', patch: { supersetGroup: 1 } }]);
    expect(supersetChanges(w(), 'a')).toEqual([
      { id: 'a', patch: { supersetGroup: null } },
      { id: 'b', patch: { supersetGroup: null } },
    ]);
  });

  it('remover desfaz o grupo que sobra com 1', () => {
    expect(removeExerciseChanges(w(), 'b')).toEqual([{ id: 'a', patch: { supersetGroup: null } }]);
  });
});

import { snapshotInstructions } from '@/features/workout/active-logic';

describe('instruções e notas', () => {
  const routine: RoutineDetail = {
    id: 'r', name: 'R', notes: '', position: 0,
    exercises: [
      { id: 're1', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: 'Pausa no peito', sets: [] },
      { id: 're2', exerciseId: 'bench', position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
    ],
  };
  const notesWorkout: WorkoutDetail = {
    id: 'w', routineId: 'r', name: 'R', notes: '', startedAt: '2026-11-29T10:00:00.000Z', finishedAt: null,
    exercises: [
      { id: 'we1', workoutId: 'w', exerciseId: 'bench', position: 0, supersetGroup: null, restSeconds: null, notes: 'minha nota', sets: [] },
      { id: 'we2', workoutId: 'w', exerciseId: 'bench', position: 1, supersetGroup: null, restSeconds: null, notes: '', sets: [] },
    ],
  };

  it('snapshotInstructions casa a k-ésima ocorrência e ignora vazias', () => {
    expect(snapshotInstructions(routine, notesWorkout)).toEqual({ we1: 'Pausa no peito' });
    expect(snapshotInstructions(null, notesWorkout)).toEqual({});
  });

  it('VM traz nota, nota anterior e instrução', () => {
    const vms = buildExerciseVMs({
      workout: notesWorkout,
      exercisesById: new Map(),
      previousSets: {},
      targets: {},
      previousNotes: { bench: 'banco 3' },
      instructions: { we1: 'Pausa no peito' },
    });
    expect(vms.map((v) => [v.note, v.previousNote, v.instruction])).toEqual([
      ['minha nota', 'banco 3', 'Pausa no peito'],
      ['', 'banco 3', null],
    ]);
  });
});
