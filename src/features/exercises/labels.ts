import type { TrackingType } from '@/domain/types';

/** Vocabulário do catálogo (supabase/migrations/..._exercise_catalog.sql) → PT-BR. A ordem é a dos chips. */
export const MUSCLE_LABELS: Record<string, string> = {
  peito: 'Peito',
  costas: 'Costas',
  ombros: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  antebraco: 'Antebraço',
  trapezio: 'Trapézio',
  abdomen: 'Abdômen',
  lombar: 'Lombar',
  quadriceps: 'Quadríceps',
  posterior: 'Posterior de coxa',
  gluteos: 'Glúteos',
  panturrilha: 'Panturrilha',
  corpo_inteiro: 'Corpo inteiro',
  cardio: 'Cardio',
};

export const MUSCLE_FILTERS: string[] = Object.keys(MUSCLE_LABELS);

export const EQUIPMENT_LABELS: Record<string, string> = {
  barra: 'Barra',
  halteres: 'Halteres',
  maquina: 'Máquina',
  smith: 'Smith',
  polia: 'Polia',
  peso_corporal: 'Peso corporal',
  kettlebell: 'Kettlebell',
  nenhum: 'Nenhum',
};

export const TRACKING_LABELS: Record<TrackingType, string> = {
  weight_reps: 'Peso e repetições',
  bodyweight_reps: 'Peso corporal',
  duration: 'Duração',
  distance_duration: 'Distância e tempo',
};

export const muscleLabel = (key: string): string => MUSCLE_LABELS[key] ?? key;
export const equipmentLabel = (key: string): string => EQUIPMENT_LABELS[key] ?? key;
