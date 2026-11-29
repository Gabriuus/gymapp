import { normalizeSearch } from '@/domain/text';
import type { Exercise, TrackingType } from '@/domain/types';

export interface ExerciseForm {
  name: string;
  trackingType: TrackingType | null;
  primaryMuscle: string | null;
  secondaryMuscles: string[];
  equipment: string | null;
}

export type ExerciseFormErrors = Partial<Record<'name' | 'trackingType' | 'primaryMuscle' | 'equipment', string>>;

export const emptyExerciseForm = (): ExerciseForm => ({ name: '', trackingType: null, primaryMuscle: null, secondaryMuscles: [], equipment: null });

/** `existing`: exercícios visíveis e não arquivados (catálogo + do usuário). */
export function validateExerciseForm(form: ExerciseForm, existing: { id?: string; name: string }[], opts: { ignoreId?: string } = {}): ExerciseFormErrors {
  const errors: ExerciseFormErrors = {};
  const name = form.name.trim();
  if (name === '') errors.name = 'Dê um nome';
  else if (name.length > 80) errors.name = 'Use até 80 caracteres';
  else if (existing.some((e) => (opts.ignoreId === undefined || e.id !== opts.ignoreId) && normalizeSearch(e.name) === normalizeSearch(name))) errors.name = 'Já existe um exercício com esse nome';
  if (!form.trackingType) errors.trackingType = 'Escolha o tipo';
  if (!form.primaryMuscle) errors.primaryMuscle = 'Escolha o músculo';
  if (!form.equipment) errors.equipment = 'Escolha o equipamento';
  return errors;
}

export const formFromExercise = (e: Exercise): ExerciseForm => ({
  name: e.name,
  trackingType: e.trackingType,
  primaryMuscle: e.primaryMuscle,
  secondaryMuscles: [...e.secondaryMuscles],
  equipment: e.equipment,
});
