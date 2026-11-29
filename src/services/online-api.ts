import type { SupabaseClient } from '@supabase/supabase-js';
import { toCanonicalIso, toCanonicalIsoOrNull } from '@/data/sql/timestamps';
import type { TrackingType } from '@/domain/types';
import { appNewId } from './ids';

export interface Invite {
  code: string;
  note: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  revokedAt: string | null;
}

export type InviteStatus = 'ativo' | 'usado' | 'expirado' | 'revogado';
export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

export interface SuggestionFields {
  name: string;
  trackingType: TrackingType;
  primaryMuscle: string;
  secondaryMuscles: string[];
  equipment: string;
}

export interface NewSuggestion extends SuggestionFields {
  exerciseId: string | null;
  comment: string;
}

export interface Suggestion extends NewSuggestion {
  id: string;
  userId: string;
  status: SuggestionStatus;
  reviewNote: string;
  createdAt: string;
  createdExerciseId: string | null;
}

/** Dados que não sincronizam (spec §13): lidos e gravados direto no Supabase, só com internet. */
export interface OnlineApi {
  listInvites(): Promise<Invite[]>;
  createInvite(input: { code: string; expiresAt: string; note: string }): Promise<void>;
  revokeInvite(code: string): Promise<void>;
  submitSuggestion(input: NewSuggestion): Promise<void>;
  /** Sugestão mais recente do usuário para o exercício, ou `null`. */
  mySuggestionFor(exerciseId: string): Promise<Suggestion | null>;
  listSuggestions(status: SuggestionStatus): Promise<Suggestion[]>;
  /** Cria o exercício global e devolve o id. `name` vazio mantém o sugerido. */
  approveSuggestion(id: string, name: string): Promise<string>;
  rejectSuggestion(id: string, note: string): Promise<void>;
}

/** Código `XXXX-XXXX` a partir de um UUID aleatório (hex em maiúsculas). */
export function newInviteCode(random: () => string = appNewId): string {
  const hex = random().replace(/-/g, '').toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
}

export function inviteLink(code: string, origin: string): string {
  return `${origin.replace(/\/$/, '')}/sign-in?invite=${code}`;
}

export function inviteStatus(invite: Invite, now: Date): InviteStatus {
  if (invite.revokedAt) return 'revogado';
  if (invite.usedAt) return 'usado';
  return new Date(invite.expiresAt).getTime() <= now.getTime() ? 'expirado' : 'ativo';
}

interface InviteRowIn {
  code: string; note: string; created_at: string; expires_at: string; used_at: string | null; revoked_at: string | null;
}

export const toInvite = (r: InviteRowIn): Invite => ({
  code: r.code,
  note: r.note ?? '',
  createdAt: toCanonicalIso(r.created_at),
  expiresAt: toCanonicalIso(r.expires_at),
  usedAt: toCanonicalIsoOrNull(r.used_at),
  revokedAt: toCanonicalIsoOrNull(r.revoked_at),
});

interface SuggestionRowIn {
  id: string; user_id: string; exercise_id: string | null; name: string; tracking_type: string; primary_muscle: string;
  secondary_muscles: string[] | null; equipment: string; comment: string; status: string; review_note: string;
  created_at: string; created_exercise_id: string | null;
}

export const toSuggestion = (r: SuggestionRowIn): Suggestion => ({
  id: r.id,
  userId: r.user_id,
  exerciseId: r.exercise_id,
  name: r.name,
  trackingType: r.tracking_type as TrackingType,
  primaryMuscle: r.primary_muscle,
  secondaryMuscles: r.secondary_muscles ?? [],
  equipment: r.equipment,
  comment: r.comment ?? '',
  status: r.status as SuggestionStatus,
  reviewNote: r.review_note ?? '',
  createdAt: toCanonicalIso(r.created_at),
  createdExerciseId: r.created_exercise_id,
});

const check = (error: { message: string; code?: string } | null) => {
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
};

export function supabaseOnlineApi(client: SupabaseClient): OnlineApi {
  return {
    async listInvites() {
      const { data, error } = await client.from('invites').select('*').order('created_at', { ascending: false });
      check(error);
      return (data ?? []).map(toInvite);
    },
    async createInvite({ code, expiresAt, note }) {
      check((await client.from('invites').insert({ code, expires_at: expiresAt, note })).error);
    },
    async revokeInvite(code) {
      check((await client.from('invites').update({ revoked_at: new Date().toISOString() }).eq('code', code).is('used_at', null)).error);
    },
    async submitSuggestion(s) {
      check((await client.from('exercise_suggestions').insert({
        exercise_id: s.exerciseId, name: s.name, tracking_type: s.trackingType, primary_muscle: s.primaryMuscle,
        secondary_muscles: s.secondaryMuscles, equipment: s.equipment, comment: s.comment,
      })).error);
    },
    async mySuggestionFor(exerciseId) {
      const { data, error } = await client.from('exercise_suggestions').select('*').eq('exercise_id', exerciseId)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      check(error);
      return data ? toSuggestion(data) : null;
    },
    async listSuggestions(status) {
      const { data, error } = await client.from('exercise_suggestions').select('*').eq('status', status).order('created_at', { ascending: true });
      check(error);
      return (data ?? []).map(toSuggestion);
    },
    async approveSuggestion(id, name) {
      const { data, error } = await client.rpc('approve_suggestion', { p_id: id, p_name: name });
      check(error);
      return data as string;
    },
    async rejectSuggestion(id, note) {
      check((await client.rpc('reject_suggestion', { p_id: id, p_note: note })).error);
    },
  };
}

/** Mensagem curta para falhas da API online (sem rede, nome duplicado…). */
export function onlineErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === '23505') return 'Já existe um exercício com esse nome no catálogo.';
  if (code === '42501') return 'Você não tem permissão para isso.';
  return 'Não foi possível concluir. Verifique a conexão e tente de novo.';
}
