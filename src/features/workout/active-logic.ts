import type { WorkoutExercisePatch, WorkoutSetPatch } from '@/data/repositories/types';
import { countCompletedSets, isCompleted, workoutVolume } from '@/domain/metrics';
import { placeholderFor, previousValues, resolveForCompletion, targetValues, type TargetValues } from '@/domain/prefill';
import {
  byPosition,
  type Exercise, type RoutineDetail, type RoutineExercise, type SetValues, type TrackingType,
  type UnitSystem, type WorkoutDetail, type WorkoutExercise, type WorkoutSet,
} from '@/domain/types';
import { isValid, validateSet, visibleFields, type SetErrors, type SetField, type SetInput } from '@/domain/validation';
import { moveItem, normalizeSupersets, toggleSupersetWithNext } from '@/features/supersets';
import { commitFieldInput, parseFieldInput, setBadges } from './set-fields';

/** Alvos da rotina congelados no início: id do exercício do treino → alvo por índice de série. */
export type TargetsSnapshot = Record<string, (TargetValues | null)[]>;

/** Valores digitados que ainda não chegaram ao repositório (o ✓ os usa). */
export type SetOverrides = Partial<Record<SetField, number | null>>;

const orderedExercises = (w: WorkoutDetail) => [...w.exercises].sort(byPosition);

/** Casa a k-ésima ocorrência de um exercício no treino com a k-ésima na rotina (ambas por position). */
export function snapshotTargets(routine: RoutineDetail | null, workout: WorkoutDetail): TargetsSnapshot {
  if (!routine) return {};
  const pools = new Map<string, RoutineExercise[]>();
  for (const re of [...routine.exercises].sort(byPosition)) pools.set(re.exerciseId, [...(pools.get(re.exerciseId) ?? []), re]);
  const used = new Map<string, number>();
  const snapshot: TargetsSnapshot = {};
  for (const we of orderedExercises(workout)) {
    const k = used.get(we.exerciseId) ?? 0;
    used.set(we.exerciseId, k + 1);
    const re = pools.get(we.exerciseId)?.[k];
    if (re) snapshot[we.id] = [...re.sets].sort(byPosition).map(targetValues);
  }
  return snapshot;
}

/** Instruções da rotina por exercício do treino (mesmo casamento de `snapshotTargets`). */
export function snapshotInstructions(routine: RoutineDetail | null, workout: WorkoutDetail): Record<string, string> {
  if (!routine) return {};
  const pools = new Map<string, RoutineExercise[]>();
  for (const re of [...routine.exercises].sort(byPosition)) pools.set(re.exerciseId, [...(pools.get(re.exerciseId) ?? []), re]);
  const used = new Map<string, number>();
  const out: Record<string, string> = {};
  for (const we of orderedExercises(workout)) {
    const k = used.get(we.exerciseId) ?? 0;
    used.set(we.exerciseId, k + 1);
    const note = pools.get(we.exerciseId)?.[k]?.notes.trim();
    if (note) out[we.id] = note;
  }
  return out;
}

export interface SetRowVM {
  set: WorkoutSet;
  /** Índice 0-based na ordem de position (é o que casa com "Anterior" e com o alvo). */
  index: number;
  badge: string;
  previous: SetValues | null;
  placeholder: SetValues | null;
  /** "8–12" quando a dica vem de um alvo em faixa (sem valor anterior); senão null. */
  repsHint: string | null;
  completed: boolean;
}

export interface ExerciseVM {
  workoutExercise: WorkoutExercise;
  name: string;
  trackingType: TrackingType;
  /** Nota do usuário neste treino. */
  note: string;
  /** Última nota do usuário para este exercício em outro treino (dica). */
  previousNote: string | null;
  /** Instrução da rotina, congelada no início do treino (somente leitura). */
  instruction: string | null;
  /** Nota fixa do exercício (spec §16.1), pessoal e editada no detalhe do exercício. */
  exerciseNote: string | null;
  /** Imagem do exercício (spec §16.3). */
  imageUrl: string | null;
  /** Colunas de valores (sem RPE, que é sempre a penúltima coluna). */
  fields: SetField[];
  rows: SetRowVM[];
  supersetGroup: number | null;
  linkedWithNext: boolean;
  isFirst: boolean;
  isLast: boolean;
}

export interface BuildInput {
  workout: WorkoutDetail;
  exercisesById: ReadonlyMap<string, Exercise>;
  /** `stats.lastWorkoutSets(exerciseId, { excludeWorkoutId })` por exerciseId: todas as séries, concluídas ou não. */
  previousSets: Readonly<Record<string, WorkoutSet[]>>;
  targets: TargetsSnapshot;
  /** Por id de exercício do catálogo. */
  previousNotes?: Record<string, string | null>;
  /** Por id de exercício do treino. */
  instructions?: Record<string, string>;
  /** Nota fixa por id de exercício do catálogo (spec §16.1). */
  exerciseNotes?: Record<string, string>;
}

export function buildExerciseVMs({ workout, exercisesById, previousSets, targets, previousNotes = {}, instructions = {}, exerciseNotes = {} }: BuildInput): ExerciseVM[] {
  const ordered = orderedExercises(workout);
  return ordered.map((we, i) => {
    const exercise = exercisesById.get(we.exerciseId);
    const trackingType = exercise?.trackingType ?? 'weight_reps';
    const previous = previousValues(previousSets[we.exerciseId] ?? []);
    const sets = [...we.sets].sort(byPosition);
    const badges = setBadges(sets.map((s) => s.setType));
    const next = ordered[i + 1];
    return {
      workoutExercise: we,
      name: exercise?.name ?? 'Exercício indisponível',
      trackingType,
      note: we.notes,
      previousNote: previousNotes[we.exerciseId] ?? null,
      instruction: instructions[we.id] ?? null,
      exerciseNote: exerciseNotes[we.exerciseId] ?? null,
      imageUrl: exercise?.imageUrl ?? null,
      fields: visibleFields(trackingType),
      rows: sets.map((set, index) => {
        const target = targets[we.id]?.[index] ?? null;
        const prev = previous[index] ?? null;
        return {
          set,
          index,
          badge: badges[index],
          previous: prev,
          placeholder: placeholderFor(index, previous, target),
          repsHint: !prev && target?.reps != null && target.repsMax != null ? `${target.reps}–${target.repsMax}` : null,
          completed: isCompleted(set),
        };
      }),
      supersetGroup: we.supersetGroup,
      linkedWithNext: we.supersetGroup !== null && next !== undefined && next.supersetGroup === we.supersetGroup,
      isFirst: i === 0,
      isLast: i === ordered.length - 1,
    };
  });
}

const valuesOf = (s: WorkoutSet): SetInput => ({ weightKg: s.weightKg, reps: s.reps, durationS: s.durationS, distanceM: s.distanceM, rpe: s.rpe });

export type CompletionResult = { ok: true; patch: WorkoutSetPatch } | { ok: false; errors: SetErrors };

/**
 * ✓ numa série: o que foi digitado (`overrides`) vence o que está gravado; campos ainda vazios
 * aceitam o placeholder. Sem valor válido, devolve os erros (o campo é destacado) e não conclui.
 */
export function completeSetPatch(
  trackingType: TrackingType,
  row: Pick<SetRowVM, 'set' | 'placeholder'>,
  overrides: SetOverrides,
  now: Date,
): CompletionResult {
  const input: SetInput = { ...valuesOf(row.set), ...overrides };
  const resolved = resolveForCompletion(input, row.placeholder);
  const errors = validateSet(trackingType, { ...resolved, rpe: input.rpe });
  if (!isValid(errors)) return { ok: false, errors };
  return { ok: true, patch: { ...resolved, rpe: input.rpe, completedAt: now.toISOString() } };
}

export type OverridesResult = { ok: true; overrides: SetOverrides } | { ok: false; errors: SetErrors };

/**
 * Textos ainda não gravados (rascunhos dos campos) → `overrides` do ✓. Usa `commitFieldInput`: texto
 * igual ao que o campo já exibe para o valor gravado não entra (reconvertê-lo, ex. lb → kg, mudaria o
 * valor armazenado sem o usuário ter editado nada). Texto inválido devolve o erro do campo.
 */
export function overridesFromDrafts(
  set: WorkoutSet,
  drafts: Partial<Record<SetField, string>>,
  unit: UnitSystem,
): OverridesResult {
  const overrides: SetOverrides = {};
  const errors: SetErrors = {};
  for (const field of Object.keys(drafts) as SetField[]) {
    const text = drafts[field];
    if (text === undefined) continue;
    const result = commitFieldInput(field, text, set[field], unit);
    if (!result.ok) {
      const parsed = parseFieldInput(field, text, unit);
      errors[field] = parsed.ok ? 'Número inválido' : parsed.error;
    } else if (result.changed) {
      overrides[field] = result.value;
    }
  }
  return isValid(errors) ? { ok: true, overrides } : { ok: false, errors };
}

export function uncompleteSetPatch(): WorkoutSetPatch {
  return { completedAt: null };
}

export type FieldUpdateResult = { ok: true; patch: WorkoutSetPatch } | { ok: false; error: string };

/**
 * Edição de um campo. Série não concluída aceita vazio; concluída precisa continuar válida.
 * Valor igual ao gravado devolve patch vazio (nada a gravar).
 */
export function fieldUpdatePatch(trackingType: TrackingType, set: WorkoutSet, field: SetField, value: number | null): FieldUpdateResult {
  if (set[field] === value) return { ok: true, patch: {} };
  const input = valuesOf(set);
  input[field] = value;
  const error = validateSet(trackingType, input)[field];
  if (error && !(value === null && !isCompleted(set))) return { ok: false, error };
  const patch: WorkoutSetPatch = {};
  patch[field] = value;
  return { ok: true, patch };
}

export function elapsedSeconds(startedAt: string, now: Date): number {
  const ms = now.getTime() - new Date(startedAt).getTime();
  return Number.isNaN(ms) ? 0 : Math.max(0, Math.floor(ms / 1000));
}

export interface HeaderStats {
  durationS: number;
  volumeKg: number;
  completedSets: number;
}

export function headerStats(workout: WorkoutDetail, trackingTypeOf: (exerciseId: string) => TrackingType | undefined, now: Date): HeaderStats {
  return {
    durationS: elapsedSeconds(workout.startedAt, now),
    volumeKg: workoutVolume(workout, trackingTypeOf),
    completedSets: countCompletedSets(workout),
  };
}

export type FinishDecision = 'finish' | 'confirm-discard';

/** Spec §6.3: sem nenhuma série concluída, pergunta se quer descartar. */
export function finishDecision(workout: WorkoutDetail): FinishDecision {
  return countCompletedSets(workout) === 0 ? 'confirm-discard' : 'finish';
}

export interface ExerciseChange {
  id: string;
  patch: WorkoutExercisePatch;
}

/** Patches que levam `before` a `after` (só `position` e `supersetGroup`, só o que mudou). */
function diffExercises(before: WorkoutExercise[], after: { id: string; position: number; supersetGroup: number | null }[]): ExerciseChange[] {
  const byId = new Map(before.map((e) => [e.id, e]));
  const changes: ExerciseChange[] = [];
  for (const a of after) {
    const b = byId.get(a.id);
    if (!b) continue;
    const patch: WorkoutExercisePatch = {};
    if (b.supersetGroup !== a.supersetGroup) patch.supersetGroup = a.supersetGroup;
    if (b.position !== a.position) patch.position = a.position;
    if (Object.keys(patch).length > 0) changes.push({ id: a.id, patch });
  }
  return changes;
}

export function moveExerciseChanges(workout: WorkoutDetail, workoutExerciseId: string, direction: -1 | 1): ExerciseChange[] {
  const list = orderedExercises(workout);
  const index = list.findIndex((e) => e.id === workoutExerciseId);
  if (index < 0) return [];
  const moved = normalizeSupersets(moveItem(list, index, direction)).map((e, i) => ({ ...e, position: i }));
  return diffExercises(list, moved);
}

export function supersetChanges(workout: WorkoutDetail, workoutExerciseId: string): ExerciseChange[] {
  const list = orderedExercises(workout);
  return diffExercises(list, toggleSupersetWithNext(list, workoutExerciseId));
}

/** Depois de remover `workoutExerciseId`, os grupos que sobrarem com um membro são desfeitos. */
export function removeExerciseChanges(workout: WorkoutDetail, workoutExerciseId: string): ExerciseChange[] {
  const list = orderedExercises(workout);
  return diffExercises(list, normalizeSupersets(list.filter((e) => e.id !== workoutExerciseId)));
}
