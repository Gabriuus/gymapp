import type { Exercise } from '@/domain/types';

export const USER_ID = '11111111-1111-4111-8111-111111111111';

export const GLOBAL_EXERCISES: Exercise[] = [
  { id: 'aaaaaaaa-0000-4000-8000-000000000001', userId: null, name: 'Supino reto (barra)', trackingType: 'weight_reps', primaryMuscle: 'peito', secondaryMuscles: ['triceps', 'ombros'], equipment: 'barra', archivedAt: null },
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', userId: null, name: 'Barra fixa', trackingType: 'bodyweight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'peso_corporal', archivedAt: null },
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', userId: null, name: 'Prancha', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'peso_corporal', archivedAt: null },
];

export const BENCH_ID = GLOBAL_EXERCISES[0].id;
export const PULLUP_ID = GLOBAL_EXERCISES[1].id;
