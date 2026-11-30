import type { Exercise } from '@/domain/types';

export const USER_ID = '11111111-1111-4111-8111-111111111111';
/** Outro usuário: seus dados nunca podem aparecer para USER_ID. */
export const OTHER_USER_ID = '22222222-2222-4222-8222-222222222222';

export const GLOBAL_EXERCISES: Exercise[] = [
  { id: 'aaaaaaaa-0000-4000-8000-000000000001', userId: null, name: 'Supino reto (barra)', trackingType: 'weight_reps', primaryMuscle: 'peito', secondaryMuscles: ['triceps', 'ombros'], equipment: 'barra', archivedAt: null , imageUrl: null},
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', userId: null, name: 'Barra fixa', trackingType: 'bodyweight_reps', primaryMuscle: 'costas', secondaryMuscles: ['biceps'], equipment: 'peso_corporal', archivedAt: null , imageUrl: null},
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', userId: null, name: 'Prancha', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'peso_corporal', archivedAt: null , imageUrl: null},
];

/** Exercício de OTHER_USER_ID. Nome, músculo e equipamento colidem de propósito com filtros usados nos testes. */
export const OTHER_USER_EXERCISE: Exercise = {
  id: 'bbbbbbbb-0000-4000-8000-000000000001', userId: OTHER_USER_ID, name: 'Supino alheio', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'peso_corporal', archivedAt: null, imageUrl: null,
};

/** Seed passado à factory: catálogo global + um exercício de outro usuário. */
export const SEED_EXERCISES: Exercise[] = [...GLOBAL_EXERCISES, OTHER_USER_EXERCISE];

export const BENCH_ID = GLOBAL_EXERCISES[0].id;
export const PULLUP_ID = GLOBAL_EXERCISES[1].id;
