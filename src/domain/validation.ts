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

const ZERO_MESSAGE = 'Deve ser maior que zero';
const INVALID_NUMBER = 'Número inválido';
const INTEGER_MESSAGE = 'Use um número inteiro ≥ 0';
const TOO_HIGH = 'Valor alto demais';
// Limites das colunas: weight_kg numeric(7,2), distance_m numeric(9,2); reps e duration_s integer.
const MAX_WEIGHT_EXCLUSIVE = 100000;
const MAX_DISTANCE_EXCLUSIVE = 10000000;
const MAX_REPS = 100000;
const MAX_DURATION_S = 604800; // uma semana

export function validateSet(t: TrackingType, input: SetInput): SetErrors {
  const errors: SetErrors = {};
  // Marca campos não finitos como inválidos; retorna false para pular as demais checagens do campo.
  const finiteOk = (field: SetField): boolean => {
    const value = input[field];
    if (value !== null && !Number.isFinite(value)) {
      errors[field] = INVALID_NUMBER;
      return false;
    }
    return true;
  };

  for (const field of REQUIRED[t]) {
    if (input[field] === null) errors[field] = 'Obrigatório';
  }
  if (finiteOk('weightKg') && input.weightKg !== null) {
    if (Math.abs(input.weightKg) >= MAX_WEIGHT_EXCLUSIVE) errors.weightKg = TOO_HIGH;
    else if (input.weightKg < 0 && t !== 'bodyweight_reps') errors.weightKg = 'Não pode ser negativo';
  }
  if (finiteOk('reps') && input.reps !== null) {
    if (input.reps < 0 || !Number.isInteger(input.reps)) errors.reps = INTEGER_MESSAGE;
    else if (input.reps > MAX_REPS) errors.reps = TOO_HIGH;
  }
  const mustBePositive = t === 'distance_duration';
  if (finiteOk('distanceM') && input.distanceM !== null) {
    if (input.distanceM < 0) errors.distanceM = 'Não pode ser negativa';
    else if (input.distanceM >= MAX_DISTANCE_EXCLUSIVE) errors.distanceM = TOO_HIGH;
    else if (mustBePositive && input.distanceM === 0) errors.distanceM = ZERO_MESSAGE;
  }
  if (finiteOk('durationS') && input.durationS !== null) {
    if (input.durationS < 0) errors.durationS = 'Não pode ser negativo';
    else if (!Number.isInteger(input.durationS)) errors.durationS = INTEGER_MESSAGE;
    else if (input.durationS > MAX_DURATION_S) errors.durationS = TOO_HIGH;
    else if (mustBePositive && input.durationS === 0) errors.durationS = ZERO_MESSAGE;
  }
  if (finiteOk('rpe') && input.rpe !== null) {
    const halfSteps = input.rpe * 2;
    if (input.rpe < 6 || input.rpe > 10 || Math.abs(halfSteps - Math.round(halfSteps)) >= 1e-9) {
      errors.rpe = 'RPE entre 6 e 10, de 0,5 em 0,5';
    }
  }
  return errors;
}

export function isValid(errors: SetErrors): boolean {
  return Object.keys(errors).length === 0;
}
