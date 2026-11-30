import type { Exercise, RoutineDetail } from '@/domain/types';
import type { CoachLink, Invite, NewSuggestion, OnlineApi, Suggestion, SuggestionStatus } from '@/services/online-api';
import type { StudentData } from '@/services/student-data';
import type { FeedItem, Follow, PersonProfile, SocialWorkout, WorkoutComment } from '@/services/social';

export interface FakeOnlineApi extends OnlineApi {
  invites: Invite[];
  suggestions: Suggestion[];
  /** Próximas chamadas falham com este erro (simula sem rede). */
  failWith: Error | null;
  username: string | null;
  /** `@usuário`s já usados por outras pessoas (setUsername falha com 23505). */
  takenUsernames: string[];
  links: CoachLink[];
  /** `@usuário` → pessoa que pode ser convidada. */
  knownUsers: Record<string, { id: string; displayName: string; isPrivate?: boolean }>;
  /** studentId → cópia devolvida por fetchStudentData. */
  students: Record<string, StudentData>;
  isPrivate: boolean;
  follows: Follow[];
  feedItems: FeedItem[];
  /** workoutId → comentários. */
  comments: Record<string, WorkoutComment[]>;
  /** workoutId → treino devolvido por fetchWorkout. */
  socialWorkouts: Record<string, SocialWorkout>;
  /** userId → perfil devolvido por personProfile. */
  people: Record<string, PersonProfile>;
  /** userId → treinos devolvidos por personFeed. */
  personFeedItems: Record<string, FeedItem[]>;
  /** userId → rotinas devolvidas por personRoutines. */
  personRoutineData: Record<string, { routines: RoutineDetail[]; exercises: Exercise[] }>;
  /** caminho → imagem enviada por uploadExerciseImage. */
  uploads: Record<string, Blob>;
}

export function createFakeOnlineApi(now: () => Date = () => new Date()): FakeOnlineApi {
  let seq = 0;
  const api: FakeOnlineApi = {
    invites: [],
    suggestions: [],
    failWith: null,
    username: null,
    takenUsernames: [],
    links: [],
    knownUsers: {},
    students: {},
    isPrivate: false,
    follows: [],
    feedItems: [],
    comments: {},
    socialWorkouts: {},
    people: {},
    personFeedItems: {},
    personRoutineData: {},
    uploads: {},
    async listInvites() {
      if (api.failWith) throw api.failWith;
      return [...api.invites].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },
    async createInvite({ code, expiresAt, note }) {
      if (api.failWith) throw api.failWith;
      api.invites.push({ code, note, createdAt: now().toISOString(), expiresAt, usedAt: null, revokedAt: null });
    },
    async revokeInvite(code) {
      if (api.failWith) throw api.failWith;
      const found = api.invites.find((i) => i.code === code && i.usedAt === null);
      if (found) found.revokedAt = now().toISOString();
    },
    async submitSuggestion(s: NewSuggestion) {
      if (api.failWith) throw api.failWith;
      api.suggestions.push({ ...s, id: `sug-${++seq}`, userId: 'me', status: 'pending', reviewNote: '', createdAt: new Date(now().getTime() + seq).toISOString(), createdExerciseId: null });
    },
    async mySuggestionFor(exerciseId) {
      if (api.failWith) throw api.failWith;
      const mine = api.suggestions.filter((s) => s.exerciseId === exerciseId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return mine[0] ?? null;
    },
    async listSuggestions(status: SuggestionStatus) {
      if (api.failWith) throw api.failWith;
      return api.suggestions.filter((s) => s.status === status);
    },
    async approveSuggestion(id, name) {
      if (api.failWith) throw api.failWith;
      const s = api.suggestions.find((x) => x.id === id && x.status === 'pending');
      if (!s) throw new Error('Sugestão já revisada');
      s.status = 'approved';
      s.createdExerciseId = `global-${id}`;
      if (name.trim()) s.name = name.trim();
      return s.createdExerciseId;
    },
    async rejectSuggestion(id, note) {
      if (api.failWith) throw api.failWith;
      const s = api.suggestions.find((x) => x.id === id && x.status === 'pending');
      if (!s) throw new Error('Sugestão já revisada');
      s.status = 'rejected';
      s.reviewNote = note;
    },
    async setUsername(username) {
      if (api.failWith) throw api.failWith;
      const value = username.trim().toLowerCase();
      if (api.takenUsernames.includes(value)) throw Object.assign(new Error('duplicate'), { code: '23505' });
      api.username = value;
    },
    async listCoachLinks() {
      if (api.failWith) throw api.failWith;
      return api.links.map((l) => ({ ...l }));
    },
    async inviteStudent(username) {
      if (api.failWith) throw api.failWith;
      const value = username.trim().replace(/^@/, '').toLowerCase();
      const user = api.knownUsers[value];
      if (!user) throw Object.assign(new Error('Usuário não encontrado'), { code: 'P0002' });
      if (api.links.some((l) => l.studentId === user.id && l.iAmCoach)) throw Object.assign(new Error('duplicate'), { code: '23505' });
      api.links.push({
        id: `link-${++seq}`, coachId: 'me', studentId: user.id, status: 'pending', createdAt: now().toISOString(),
        otherUsername: value, otherDisplayName: user.displayName, iAmCoach: true,
      });
    },
    async respondCoachInvite(linkId, accept) {
      if (api.failWith) throw api.failWith;
      const link = api.links.find((l) => l.id === linkId && l.status === 'pending');
      if (!link) throw Object.assign(new Error('Convite não encontrado'), { code: 'P0002' });
      if (accept) link.status = 'active';
      else api.links = api.links.filter((l) => l.id !== linkId);
    },
    async endCoachLink(linkId) {
      if (api.failWith) throw api.failWith;
      api.links = api.links.filter((l) => l.id !== linkId);
    },
    async fetchStudentData(studentId) {
      if (api.failWith) throw api.failWith;
      const data = api.students[studentId];
      if (!data) throw Object.assign(new Error('Aluno não encontrado'), { code: '42501' });
      return JSON.parse(JSON.stringify(data)) as StudentData;
    },
    async coachSaveRoutine(studentId, routine: RoutineDetail) {
      if (api.failWith) throw api.failWith;
      const data = api.students[studentId];
      if (!data) throw Object.assign(new Error('sem vínculo'), { code: '42501' });
      data.routines = [...data.routines.filter((r) => r.id !== routine.id), JSON.parse(JSON.stringify(routine)) as RoutineDetail];
      data.routineCoaches[routine.id] = 'me';
    },
    async coachDeleteRoutine(routineId) {
      if (api.failWith) throw api.failWith;
      for (const data of Object.values(api.students)) {
        data.routines = data.routines.filter((r) => r.id !== routineId);
        delete data.routineCoaches[routineId];
      }
    },
    async setPrivate(isPrivate) {
      if (api.failWith) throw api.failWith;
      api.isPrivate = isPrivate;
      if (!isPrivate) for (const f of api.follows) if (!f.iFollow) f.status = 'active';
    },
    async followUser(username) {
      if (api.failWith) throw api.failWith;
      const value = username.trim().replace(/^@/, '').toLowerCase();
      const user = api.knownUsers[value];
      if (!user) throw Object.assign(new Error('Usuário não encontrado'), { code: 'P0002' });
      if (api.follows.some((f) => f.iFollow && f.followeeId === user.id)) throw Object.assign(new Error('duplicate'), { code: '23505' });
      const status = user.isPrivate ? 'pending' : 'active';
      api.follows.push({ id: `follow-${++seq}`, followerId: 'me', followeeId: user.id, status, createdAt: now().toISOString(), name: `@${value}`, iFollow: true });
      return status;
    },
    async respondFollow(followId, accept) {
      if (api.failWith) throw api.failWith;
      const f = api.follows.find((x) => x.id === followId && !x.iFollow && x.status === 'pending');
      if (!f) throw Object.assign(new Error('Pedido não encontrado'), { code: 'P0002' });
      if (accept) f.status = 'active';
      else api.follows = api.follows.filter((x) => x.id !== followId);
    },
    async removeFollow(followId) {
      if (api.failWith) throw api.failWith;
      api.follows = api.follows.filter((x) => x.id !== followId);
    },
    async listFollows() {
      if (api.failWith) throw api.failWith;
      return api.follows.map((f) => ({ ...f }));
    },
    async feed({ limit, before }) {
      if (api.failWith) throw api.failWith;
      const key = (i: { finishedAt: string; id: string }) => `${i.finishedAt}|${i.id}`;
      return [...api.feedItems]
        .sort((a, b) => (key(a) < key(b) ? 1 : -1))
        .filter((i) => !before || key(i) < key(before))
        .slice(0, limit)
        .map((i) => ({ ...i }));
    },
    async setLike(workoutId, liked) {
      if (api.failWith) throw api.failWith;
      let item = api.feedItems.find((i) => i.id === workoutId);
      if (!item) {
        item = { id: workoutId, userId: 'x', authorName: 'x', name: '', notes: '', startedAt: now().toISOString(), finishedAt: now().toISOString(), exerciseNames: [], completedSets: 0, volumeKg: 0, likeCount: 0, commentCount: 0, likedByMe: false };
        api.feedItems.push(item);
      }
      if (item.likedByMe !== liked) item.likeCount += liked ? 1 : -1;
      item.likedByMe = liked;
    },
    async workoutSocial(workoutId) {
      if (api.failWith) throw api.failWith;
      const item = api.feedItems.find((i) => i.id === workoutId);
      return { likeCount: item?.likeCount ?? 0, likedByMe: item?.likedByMe ?? false };
    },
    async listComments(workoutId) {
      if (api.failWith) throw api.failWith;
      return (api.comments[workoutId] ?? []).map((c) => ({ ...c }));
    },
    async addComment(workoutId, body) {
      if (api.failWith) throw api.failWith;
      const list = (api.comments[workoutId] ??= []);
      list.push({ id: `comment-${++seq}`, userId: 'me', authorName: '@eu', body: body.trim(), createdAt: new Date(now().getTime() + seq).toISOString(), canDelete: true });
      const item = api.feedItems.find((i) => i.id === workoutId);
      if (item) item.commentCount += 1;
    },
    async deleteComment(commentId) {
      if (api.failWith) throw api.failWith;
      for (const [workoutId, list] of Object.entries(api.comments)) {
        if (list.some((c) => c.id === commentId)) {
          api.comments[workoutId] = list.filter((c) => c.id !== commentId);
          const item = api.feedItems.find((i) => i.id === workoutId);
          if (item) item.commentCount -= 1;
        }
      }
    },
    async uploadExerciseImage(path, image) {
      if (api.failWith) throw api.failWith;
      api.uploads[path] = image;
      return `https://fake.storage/${path}?v=1`;
    },
    async personProfile(userId) {
      if (api.failWith) throw api.failWith;
      const found = api.people[userId];
      return found ? { ...found } : null;
    },
    async personFeed(userId, { limit, before }) {
      if (api.failWith) throw api.failWith;
      const key = (i: { finishedAt: string; id: string }) => `${i.finishedAt}|${i.id}`;
      return [...(api.personFeedItems[userId] ?? [])]
        .sort((a, b) => (key(a) < key(b) ? 1 : -1))
        .filter((i) => !before || key(i) < key(before))
        .slice(0, limit);
    },
    async personRoutines(userId) {
      if (api.failWith) throw api.failWith;
      return JSON.parse(JSON.stringify(api.personRoutineData[userId] ?? { routines: [], exercises: [] }));
    },
    async fetchWorkout(workoutId) {
      if (api.failWith) throw api.failWith;
      const found = api.socialWorkouts[workoutId];
      return found ? (JSON.parse(JSON.stringify(found)) as SocialWorkout) : null;
    },
  };
  return api;
}
