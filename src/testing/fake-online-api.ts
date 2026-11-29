import type { RoutineDetail } from '@/domain/types';
import type { CoachLink, Invite, NewSuggestion, OnlineApi, Suggestion, SuggestionStatus } from '@/services/online-api';
import type { StudentData } from '@/services/student-data';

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
  knownUsers: Record<string, { id: string; displayName: string }>;
  /** studentId → cópia devolvida por fetchStudentData. */
  students: Record<string, StudentData>;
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
  };
  return api;
}
