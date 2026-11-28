import type { Profile } from './types';

export function assertValidProfilePatch(patch: Partial<Profile>): void {
  const rest = patch.defaultRestSeconds;
  if (rest !== undefined && (!Number.isInteger(rest) || rest < 0 || rest > 3600)) {
    throw new Error('Descanso padrão deve ser um inteiro entre 0 e 3600 segundos');
  }
  const unit = patch.unitSystem;
  if (unit !== undefined && unit !== 'metric' && unit !== 'imperial') {
    throw new Error(`Sistema de unidades desconhecido: ${String(unit)}`);
  }
}

export function mergeProfile(current: Profile, patch: Partial<Profile>): Profile {
  return {
    displayName: patch.displayName ?? current.displayName,
    unitSystem: patch.unitSystem ?? current.unitSystem,
    defaultRestSeconds: patch.defaultRestSeconds ?? current.defaultRestSeconds,
  };
}
