import type { SupabaseClient } from '@supabase/supabase-js';
import { toCanonicalIso, toCanonicalIsoOrNull } from '@/data/sql/timestamps';
import type { Exercise, RoutineDetail, TrackingType } from '@/domain/types';
import { appNewId } from './ids';
import { buildStudentData, type PgRow, type StudentData } from './student-data';
import { toComment, toFeedItem, toFollow, toPersonProfile, type FeedCursor, type PersonProfile, type FeedItem, type Follow, type FollowStatus, type SocialWorkout, type WorkoutComment, type WorkoutSocial } from './social';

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
export type CoachLinkStatus = 'pending' | 'active';

export interface CoachLink {
  id: string;
  coachId: string;
  studentId: string;
  status: CoachLinkStatus;
  createdAt: string;
  /** `@usuário` da outra pessoa do vínculo (sem `@`), se definido. */
  otherUsername: string | null;
  otherDisplayName: string;
  /** `true` quando o usuário atual é o treinador deste vínculo. */
  iAmCoach: boolean;
}

export const toCoachLink = (r: PgRow): CoachLink => ({
  id: String(r.id),
  coachId: String(r.coach_id),
  studentId: String(r.student_id),
  status: r.status === 'active' ? 'active' : 'pending',
  createdAt: toCanonicalIso(String(r.created_at)),
  otherUsername: typeof r.other_username === 'string' ? r.other_username : null,
  otherDisplayName: typeof r.other_display_name === 'string' ? r.other_display_name : '',
  iAmCoach: r.i_am_coach === true,
});

export function linkName(l: Pick<CoachLink, 'otherUsername' | 'otherDisplayName'>): string {
  if (l.otherUsername) return `@${l.otherUsername}`;
  return l.otherDisplayName.trim() || 'Sem nome';
}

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
  /** Grava o `@usuário` (o servidor apara e põe em minúsculas). 23505 = já existe. */
  setUsername(username: string): Promise<void>;
  listCoachLinks(): Promise<CoachLink[]>;
  /** P0002 = usuário inexistente; 23505 = já convidado; 22023 = a si mesmo. */
  inviteStudent(username: string): Promise<void>;
  respondCoachInvite(linkId: string, accept: boolean): Promise<void>;
  endCoachLink(linkId: string): Promise<void>;
  /** Cópia completa dos dados do aluno (exige vínculo ativo). */
  fetchStudentData(studentId: string): Promise<StudentData>;
  coachSaveRoutine(studentId: string, routine: RoutineDetail): Promise<void>;
  coachDeleteRoutine(routineId: string): Promise<void>;
  setPrivate(isPrivate: boolean): Promise<void>;
  /** Devolve `active` (perfil público) ou `pending` (privado). P0002, 23505, 22023 como em follow_user. */
  followUser(username: string): Promise<FollowStatus>;
  respondFollow(followId: string, accept: boolean): Promise<void>;
  removeFollow(followId: string): Promise<void>;
  listFollows(): Promise<Follow[]>;
  /** Treinos finalizados visíveis, `finishedAt DESC, id DESC`. `before` = último item da página anterior. */
  feed(opts: { limit: number; before?: FeedCursor }): Promise<FeedItem[]>;
  setLike(workoutId: string, liked: boolean): Promise<void>;
  workoutSocial(workoutId: string): Promise<WorkoutSocial>;
  listComments(workoutId: string): Promise<WorkoutComment[]>;
  addComment(workoutId: string, body: string): Promise<void>;
  deleteComment(commentId: string): Promise<void>;
  /** `null` se o treino não existe ou não é visível. */
  fetchWorkout(workoutId: string): Promise<SocialWorkout | null>;
  personProfile(userId: string): Promise<PersonProfile | null>;
  /** Treinos finalizados da pessoa (mesma ordem e cursor do feed). Vazio se não puder ver. */
  personFeed(userId: string, opts: { limit: number; before?: FeedCursor }): Promise<FeedItem[]>;
  /** Rotinas da pessoa e os exercícios personalizados dela (o catálogo já está no aparelho). */
  personRoutines(userId: string): Promise<{ routines: RoutineDetail[]; exercises: Exercise[] }>;
  /** Sobe a imagem (JPEG) no bucket exercise-images e devolve a URL pública (spec §16.3). */
  uploadExerciseImage(path: string, image: Blob): Promise<string>;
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

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>;

/** Lê todas as páginas (o PostgREST devolve no máximo 1000 linhas por pedido). */
async function fetchAll(page: (from: number, to: number) => Page): Promise<PgRow[]> {
  const size = 1000;
  const out: PgRow[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1);
    check(error);
    const rows = (data ?? []) as PgRow[];
    out.push(...rows);
    if (rows.length < size) return out;
  }
}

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
    async setUsername(username) {
      check((await client.rpc('set_username', { p_username: username })).error);
    },
    async listCoachLinks() {
      const { data, error } = await client.rpc('my_coach_links');
      check(error);
      return ((data ?? []) as PgRow[]).map(toCoachLink);
    },
    async inviteStudent(username) {
      check((await client.rpc('coach_invite', { p_username: username })).error);
    },
    async respondCoachInvite(linkId, accept) {
      check((await client.rpc('coach_respond', { p_link: linkId, p_accept: accept })).error);
    },
    async endCoachLink(linkId) {
      check((await client.rpc('coach_end', { p_link: linkId })).error);
    },
    async fetchStudentData(studentId) {
      const own = (table: string) =>
        fetchAll((from, to) => client.from(table).select('*').eq('user_id', studentId).order('id').range(from, to));
      const [exercises, routines, routineExercises, routineSets, workouts, workoutExercises, workoutSets] = await Promise.all([
        fetchAll((from, to) => client.from('exercises').select('*').or(`user_id.is.null,user_id.eq.${studentId}`).order('id').range(from, to)),
        own('routines'),
        own('routine_exercises'),
        own('routine_sets'),
        fetchAll((from, to) => client.from('workouts').select('*').eq('user_id', studentId).not('finished_at', 'is', null).order('id').range(from, to)),
        own('workout_exercises'),
        own('workout_sets'),
      ]);
      return buildStudentData({ exercises, routines, routineExercises, routineSets, workouts, workoutExercises, workoutSets });
    },
    async coachSaveRoutine(studentId, routine) {
      check((await client.rpc('coach_save_routine', { p_student: studentId, p_routine: routine })).error);
    },
    async coachDeleteRoutine(routineId) {
      check((await client.rpc('coach_delete_routine', { p_id: routineId })).error);
    },
    async setPrivate(isPrivate) {
      check((await client.rpc('set_profile_private', { p_private: isPrivate })).error);
    },
    async followUser(username) {
      const { data, error } = await client.rpc('follow_user', { p_username: username });
      check(error);
      return data === 'active' ? 'active' : 'pending';
    },
    async respondFollow(followId, accept) {
      check((await client.rpc('respond_follow', { p_id: followId, p_accept: accept })).error);
    },
    async removeFollow(followId) {
      check((await client.rpc('remove_follow', { p_id: followId })).error);
    },
    async listFollows() {
      const { data, error } = await client.rpc('my_follows');
      check(error);
      return ((data ?? []) as PgRow[]).map(toFollow);
    },
    async personProfile(userId) {
      const { data, error } = await client.rpc('person_profile', { p_user: userId });
      check(error);
      const row = ((data ?? []) as PgRow[])[0];
      return row ? toPersonProfile(row) : null;
    },
    async personFeed(userId, { limit, before }) {
      const { data, error } = await client.rpc('person_feed', {
        p_user: userId,
        p_before_finished: before?.finishedAt ?? null,
        p_before_id: before?.id ?? null,
        p_limit: limit,
      });
      check(error);
      return ((data ?? []) as PgRow[]).map(toFeedItem);
    },
    async uploadExerciseImage(path, image) {
      const bucket = client.storage.from('exercise-images');
      const { error } = await bucket.upload(path, image, { upsert: true, contentType: 'image/jpeg' });
      check(error);
      // O ?v= muda a cada envio: a imagem nova não fica escondida atrás da antiga no cache.
      return `${bucket.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
    },
    async personRoutines(userId) {
      const own = (table: string) =>
        fetchAll((from, to) => client.from(table).select('*').eq('user_id', userId).order('id').range(from, to));
      const [exercises, routines, routineExercises, routineSets] = await Promise.all([
        own('exercises'), own('routines'), own('routine_exercises'), own('routine_sets'),
      ]);
      const data = buildStudentData({ exercises, routines, routineExercises, routineSets, workouts: [], workoutExercises: [], workoutSets: [] });
      return { routines: data.routines, exercises: data.exercises };
    },
    async feed({ limit, before }) {
      const { data, error } = await client.rpc('feed', {
        p_before_finished: before?.finishedAt ?? null,
        p_before_id: before?.id ?? null,
        p_limit: limit,
      });
      check(error);
      return ((data ?? []) as PgRow[]).map(toFeedItem);
    },
    async setLike(workoutId, liked) {
      check((await client.rpc('set_like', { p_workout: workoutId, p_liked: liked })).error);
    },
    async workoutSocial(workoutId) {
      const { data, error } = await client.rpc('workout_social', { p_workout: workoutId });
      check(error);
      const row = ((data ?? []) as PgRow[])[0];
      return { likeCount: Number(row?.like_count ?? 0), likedByMe: row?.liked_by_me === true };
    },
    async listComments(workoutId) {
      const { data, error } = await client.rpc('list_comments', { p_workout: workoutId });
      check(error);
      return ((data ?? []) as PgRow[]).map(toComment);
    },
    async addComment(workoutId, body) {
      check((await client.rpc('add_comment', { p_workout: workoutId, p_body: body })).error);
    },
    async deleteComment(commentId) {
      check((await client.rpc('delete_comment', { p_id: commentId })).error);
    },
    async fetchWorkout(workoutId) {
      const { data: workout, error } = await client.from('workouts').select('*').eq('id', workoutId).not('finished_at', 'is', null).maybeSingle();
      check(error);
      if (!workout) return null;
      const workoutExercises = await fetchAll((from, to) => client.from('workout_exercises').select('*').eq('workout_id', workoutId).order('id').range(from, to));
      const ids = workoutExercises.map((r) => String(r.id));
      const exerciseIds = [...new Set(workoutExercises.map((r) => String(r.exercise_id)))];
      const [workoutSets, exercises] = await Promise.all([
        ids.length === 0 ? Promise.resolve([] as PgRow[]) : fetchAll((from, to) => client.from('workout_sets').select('*').in('workout_exercise_id', ids).order('id').range(from, to)),
        exerciseIds.length === 0 ? Promise.resolve([] as PgRow[]) : fetchAll((from, to) => client.from('exercises').select('*').in('id', exerciseIds).order('id').range(from, to)),
      ]);
      const data = buildStudentData({ exercises, routines: [], routineExercises: [], routineSets: [], workouts: [workout as PgRow], workoutExercises, workoutSets });
      return data.workouts[0] ? { workout: data.workouts[0], exercises: data.exercises } : null;
    },
  };
}

/** Mensagem curta para falhas da API online (sem rede, nome duplicado…). */
export function onlineErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === '23505') return 'Já existe um exercício com esse nome no catálogo.';
  if (code === '42501') return 'Você não tem permissão para isso.';
  if (code === 'P0002') return 'Não encontrado.';
  return 'Não foi possível concluir. Verifique a conexão e tente de novo.';
}
