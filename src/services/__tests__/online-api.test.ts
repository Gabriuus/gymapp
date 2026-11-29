import { inviteLink, inviteStatus, newInviteCode, toInvite, toSuggestion } from '@/services/online-api';
import { createFakeOnlineApi } from '@/testing/fake-online-api';

describe('convites', () => {
  it('gera código e link', () => {
    expect(newInviteCode(() => '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d')).toBe('0A1B-2C3D');
    expect(newInviteCode()).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(inviteLink('0A1B-2C3D', 'https://app.exemplo')).toBe('https://app.exemplo/sign-in?invite=0A1B-2C3D');
  });

  it('converte linha e calcula status', () => {
    const invite = toInvite({ code: 'ABCD-1234', note: 'x', created_at: '2026-11-29 10:00:00+00', expires_at: '2026-12-06 10:00:00+00', used_at: null, revoked_at: null });
    expect(invite).toEqual({ code: 'ABCD-1234', note: 'x', createdAt: '2026-11-29T10:00:00.000Z', expiresAt: '2026-12-06T10:00:00.000Z', usedAt: null, revokedAt: null });
    const now = new Date('2026-12-01T00:00:00.000Z');
    expect(inviteStatus(invite, now)).toBe('ativo');
    expect(inviteStatus({ ...invite, usedAt: '2026-11-30T00:00:00.000Z' }, now)).toBe('usado');
    expect(inviteStatus({ ...invite, revokedAt: '2026-11-30T00:00:00.000Z' }, now)).toBe('revogado');
    expect(inviteStatus(invite, new Date('2026-12-07T00:00:00.000Z'))).toBe('expirado');
  });
});

describe('sugestões', () => {
  it('converte linha', () => {
    expect(toSuggestion({
      id: 's1', user_id: 'u', exercise_id: 'e1', name: 'Remada', tracking_type: 'weight_reps', primary_muscle: 'costas',
      secondary_muscles: ['biceps'], equipment: 'barra', comment: 'c', status: 'pending', review_note: '', created_at: '2026-11-29T10:00:00Z', created_exercise_id: null,
    })).toEqual({
      id: 's1', userId: 'u', exerciseId: 'e1', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas',
      secondaryMuscles: ['biceps'], equipment: 'barra', comment: 'c', status: 'pending', reviewNote: '', createdAt: '2026-11-29T10:00:00.000Z', createdExerciseId: null,
    });
  });

  it('fake: enviar, listar, aprovar e recusar', async () => {
    const api = createFakeOnlineApi();
    await api.submitSuggestion({ exerciseId: 'e1', name: 'Remada', trackingType: 'weight_reps', primaryMuscle: 'costas', secondaryMuscles: [], equipment: 'barra', comment: '' });
    const [pending] = await api.listSuggestions('pending');
    expect((await api.mySuggestionFor('e1'))?.status).toBe('pending');
    const created = await api.approveSuggestion(pending.id, 'Remada Pendlay');
    expect(created).toBeTruthy();
    expect((await api.mySuggestionFor('e1'))?.status).toBe('approved');
    await api.submitSuggestion({ exerciseId: null, name: 'X', trackingType: 'duration', primaryMuscle: 'abdomen', secondaryMuscles: [], equipment: 'nenhum', comment: '' });
    const [other] = await api.listSuggestions('pending');
    await api.rejectSuggestion(other.id, 'duplicado');
    expect((await api.listSuggestions('rejected'))[0].reviewNote).toBe('duplicado');
  });
});
