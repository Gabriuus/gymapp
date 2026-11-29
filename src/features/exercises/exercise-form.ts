import { normalizeSearch } from '@/domain/text';
import type { TrackingType } from '@/domain/types';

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
export function validateExerciseForm(form: ExerciseForm, existing: { name: string }[]): ExerciseFormErrors {
  const errors: ExerciseFormErrors = {};
  const name = form.name.trim();
  if (name === '') errors.name = 'Dê um nome';
  else if (name.length > 80) errors.name = 'Use até 80 caracteres';
  else if (existing.some((e) => normalizeSearch(e.name) === normalizeSearch(name))) errors.name = 'Já existe um exercício com esse nome';
  if (!form.trackingType) errors.trackingType = 'Escolha o tipo';
  if (!form.primaryMuscle) errors.primaryMuscle = 'Escolha o músculo';
  if (!form.equipment) errors.equipment = 'Escolha o equipamento';
  return errors;
}
