import type { Invite, NewSuggestion, OnlineApi, Suggestion, SuggestionStatus } from '@/services/online-api';

export interface FakeOnlineApi extends OnlineApi {
  invites: Invite[];
  suggestions: Suggestion[];
  /** Próximas chamadas falham com este erro (simula sem rede). */
  failWith: Error | null;
}

export function createFakeOnlineApi(now: () => Date = () => new Date()): FakeOnlineApi {
  let seq = 0;
  const api: FakeOnlineApi = {
    invites: [],
    suggestions: [],
    failWith: null,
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
  };
  return api;
}
