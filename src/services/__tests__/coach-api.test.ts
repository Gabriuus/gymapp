import { linkName, onlineErrorMessage, toCoachLink } from '@/services/online-api';
import { createFakeOnlineApi } from '@/testing/fake-online-api';

describe('vínculos', () => {
  it('converte a linha e monta o nome', () => {
    const link = toCoachLink({ id: 'l1', coach_id: 'c', student_id: 's', status: 'pending', created_at: '2026-11-29 10:00:00+00', other_username: 'aluno_1', other_display_name: 'Ana', i_am_coach: true });
    expect(link).toEqual({ id: 'l1', coachId: 'c', studentId: 's', status: 'pending', createdAt: '2026-11-29T10:00:00.000Z', otherUsername: 'aluno_1', otherDisplayName: 'Ana', iAmCoach: true });
    expect(linkName(link)).toBe('@aluno_1');
    expect(linkName({ otherUsername: null, otherDisplayName: 'Ana' })).toBe('Ana');
    expect(linkName({ otherUsername: null, otherDisplayName: '' })).toBe('Sem nome');
    expect(onlineErrorMessage(Object.assign(new Error('x'), { code: 'P0002' }))).toBe('Não encontrado.');
  });

  it('fake: convidar, aceitar, salvar rotina e encerrar', async () => {
    const api = createFakeOnlineApi();
    api.knownUsers = { aluno_1: { id: 'stu', displayName: 'Ana' } };
    api.students = { stu: { exercises: [], routines: [], routineCoaches: {}, workouts: [] } };
    await expect(api.inviteStudent('ninguem')).rejects.toMatchObject({ code: 'P0002' });
    await api.inviteStudent('aluno_1');
    const [link] = await api.listCoachLinks();
    expect(link).toMatchObject({ studentId: 'stu', status: 'pending', iAmCoach: true, otherUsername: 'aluno_1' });
    await api.respondCoachInvite(link.id, true);
    expect((await api.listCoachLinks())[0].status).toBe('active');
    await api.coachSaveRoutine('stu', { id: 'r1', name: 'Push', notes: '', position: 0, exercises: [] });
    const data = await api.fetchStudentData('stu');
    expect(data.routines.map((r) => r.name)).toEqual(['Push']);
    expect(data.routineCoaches).toEqual({ r1: 'me' });
    await api.coachDeleteRoutine('r1');
    expect((await api.fetchStudentData('stu')).routines).toEqual([]);
    await api.endCoachLink(link.id);
    expect(await api.listCoachLinks()).toEqual([]);
  });
});
