import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { BENCH_ID } from '@/data/repositories/contract/fixtures';
import type { RoutineDetail } from '@/domain/types';
import { PersonView } from '@/features/social/PersonView';
import type { FeedItem, PersonProfile } from '@/services/social';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData, testRepos } from '@/testing/render';

const bia = (extra: Partial<PersonProfile> = {}): PersonProfile => ({
  userId: 'b', name: '@bia', username: 'bia', isPrivate: true, canView: false, followStatus: null,
  workoutCount: null, followerCount: 2, followingCount: 0, ...extra,
});

const item: FeedItem = {
  id: 'w1', userId: 'b', authorName: '@bia', name: 'Treino de perna', notes: '', startedAt: '2026-12-01T09:00:00.000Z',
  finishedAt: '2026-12-01T10:00:00.000Z', exerciseNames: ['Agachamento'], completedSets: 5, volumeKg: 1000,
  likeCount: 0, commentCount: 0, likedByMe: false,
};

const routine: RoutineDetail = {
  id: 'r1', name: 'Push da Bia', notes: 'Foco em técnica', position: 0,
  exercises: [{
    id: 're1', exerciseId: BENCH_ID, position: 0, supersetGroup: null, restSeconds: 90, notes: '',
    sets: [0, 1, 2].map((i) => ({ id: `s${i}`, position: i, setType: 'normal' as const, targetWeightKg: 60, targetReps: 8, targetRepsMax: 12, targetDurationS: null, targetDistanceM: null })),
  }],
};

describe('PersonView', () => {
  it('privado e não seguido: aviso e Seguir', async () => {
    const online = createFakeOnlineApi();
    online.people.b = bia();
    const followUser = jest.spyOn(online, 'followUser').mockResolvedValue('pending');
    await renderWithData(<PersonView userId="b" onClose={jest.fn()} onOpenWorkout={jest.fn()} />, { online });
    expect(await screen.findByText('Perfil privado. Siga para ver os treinos e as rotinas.')).toBeTruthy();
    expect(screen.getByText('2 seguidores · 0 seguindo')).toBeTruthy();
    await fireEvent.press(screen.getByText('Seguir'));
    expect(await screen.findByText('Pedido enviado')).toBeTruthy();
    expect(followUser).toHaveBeenCalledWith('bia');
  });

  it('seguido: números e treinos que abrem o detalhe', async () => {
    const online = createFakeOnlineApi();
    online.people.b = bia({ canView: true, followStatus: 'active', workoutCount: 1 });
    online.personFeedItems.b = [item];
    const onOpenWorkout = jest.fn();
    await renderWithData(<PersonView userId="b" onClose={jest.fn()} onOpenWorkout={onOpenWorkout} />, { online });
    expect(await screen.findByText('1 treino · 2 seguidores · 0 seguindo')).toBeTruthy();
    expect(await screen.findByText('Treino de perna')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Abrir treino de @bia'));
    expect(onOpenWorkout).toHaveBeenCalledWith('w1', '@bia');
  });

  it('rotinas: lista e copia para as suas', async () => {
    const online = createFakeOnlineApi();
    online.people.b = bia({ canView: true, followStatus: 'active', workoutCount: 0 });
    online.personRoutineData.b = { routines: [routine], exercises: [] };
    const repos = testRepos();
    await renderWithData(<PersonView userId="b" onClose={jest.fn()} onOpenWorkout={jest.fn()} />, { online, repos });
    await fireEvent.press(await screen.findByText('Rotinas'));
    expect(await screen.findByText('Supino reto (barra) · 3 séries')).toBeTruthy();
    expect(screen.getByText('Foco em técnica')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Copiar Push da Bia para minhas rotinas'));
    expect(await screen.findByText('Rotina copiada para as suas.')).toBeTruthy();
    await waitFor(async () => expect((await repos.routines.list()).map((r) => r.name)).toEqual(['Push da Bia']));
  });

  it('pessoa não encontrada', async () => {
    const online = createFakeOnlineApi();
    await renderWithData(<PersonView userId="x" onClose={jest.fn()} onOpenWorkout={jest.fn()} />, { online });
    expect(await screen.findByText('Perfil indisponível')).toBeTruthy();
  });
});
