import type { UnitSystem } from './types';

export const KG_PER_LB = 0.45359237;
const METERS_PER_MILE = 1609.344;

const round1 = (n: number) => Math.round(n * 10) / 10;

export function toDisplayWeight(kg: number, unit: UnitSystem): number {
  return unit === 'metric' ? round1(kg) : round1(kg / KG_PER_LB);
}

export function fromDisplayWeight(value: number, unit: UnitSystem): number {
  return unit === 'metric' ? value : value * KG_PER_LB;
}

export function weightUnitLabel(unit: UnitSystem): string {
  return unit === 'metric' ? 'kg' : 'lb';
}

export function formatNumber(n: number, maxFractionDigits = 1): string {
  return n.toLocaleString('pt-BR', { maximumFractionDigits: maxFractionDigits });
}

export function formatWeight(kg: number, unit: UnitSystem): string {
  return `${formatNumber(toDisplayWeight(kg, unit))} ${weightUnitLabel(unit)}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

export function formatDistance(meters: number, unit: UnitSystem): string {
  if (unit === 'imperial') return `${formatNumber(meters / METERS_PER_MILE, 2)} mi`;
  if (meters < 1000) return `${formatNumber(meters, 0)} m`;
  return `${formatNumber(meters / 1000, 2)} km`;
}
