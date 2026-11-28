import type { SetValues, TrackingType } from './types';

export type SetField = 'weightKg' | 'reps' | 'durationS' | 'distanceM' | 'rpe';
export type SetErrors = Partial<Record<SetField, string>>;
export interface SetInput extends SetValues {
  rpe: number | null;
}

const REQUIRED: Record<TrackingType, SetField[]> = {
  weight_reps: ['weightKg', 'reps'],
  bodyweight_reps: ['reps'],
  duration: ['durationS'],
  distance_duration: ['distanceM', 'durationS'],
};

const VISIBLE: Record<TrackingType, SetField[]> = {
  weight_reps: ['weightKg', 'reps'],
  bodyweight_reps: ['weightKg', 'reps'],
  duration: ['weightKg', 'durationS'],
  distance_duration: ['distanceM', 'durationS'],
};

export function requiredFields(t: TrackingType): SetField[] {
  return REQUIRED[t];
}

export function visibleFields(t: TrackingType): SetField[] {
  return VISIBLE[t];
}

export function validateSet(t: TrackingType, input: SetInput): SetErrors {
  const errors: SetErrors = {};
  for (const field of REQUIRED[t]) {
    if (input[field] === null) errors[field] = 'Obrigatório';
  }
  if (input.weightKg !== null && input.weightKg < 0 && t !== 'bodyweight_reps') {
    errors.weightKg = 'Não pode ser negativo';
  }
  if (input.reps !== null && (input.reps < 0 || !Number.isInteger(input.reps))) {
    errors.reps = 'Use um número inteiro ≥ 0';
  }
  if (input.distanceM !== null && input.distanceM < 0) errors.distanceM = 'Não pode ser negativa';
  if (input.durationS !== null && input.durationS < 0) errors.durationS = 'Não pode ser negativo';
  if (input.rpe !== null && (input.rpe < 6 || input.rpe > 10 || !Number.isInteger(input.rpe * 2))) {
    errors.rpe = 'RPE entre 6 e 10, de 0,5 em 0,5';
  }
  return errors;
}

export function isValid(errors: SetErrors): boolean {
  return Object.keys(errors).length === 0;
}
