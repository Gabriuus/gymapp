import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { FeedView } from '@/features/social/FeedView';
import type { FeedItem } from '@/services/social';
import { createFakeOnlineApi } from '@/testing/fake-online-api';
import { renderWithData } from '@/testing/render';

const item = (id: string, finishedAt: string, extra: Partial<FeedItem> = {}): FeedItem => ({
  id, userId: 'b', authorName: '@bia', name: `Treino ${id}`, notes: '', startedAt: '2026-12-01T09:00:00.000Z', finishedAt,
  exerciseNames: ['Supino reto (barra)', 'Prancha'], completedSets: 6, volumeKg: 1200, likeCount: 0, commentCount: 2, likedByMe: false, ...extra,
});

const onOpenPerson = jest.fn();

describe('FeedView', () => {
  it('mostra o cartão, curte e abre o treino', async () => {
    const online = createFakeOnlineApi();
    online.feedItems = [item('w1', '2026-12-01T10:00:00.000Z')];
    const onOpenWorkout = jest.fn();
    await renderWithData(<FeedView onOpenWorkout={onOpenWorkout} onOpenPeople={jest.fn()} onOpenPerson={onOpenPerson} />, { online });
    expect(await screen.findByText('Treino w1')).toBeTruthy();
    expect(screen.getByText('@bia')).toBeTruthy();
    expect(screen.getByText('1:00:00 · 1.200 kg · 6 séries')).toBeTruthy();
    expect(screen.getByText('Supino reto (barra), Prancha')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Curtir treino de @bia'));
    expect(await screen.findByLabelText('Descurtir treino de @bia')).toBeTruthy();
    await waitFor(() => expect(online.feedItems[0]).toMatchObject({ likeCount: 1, likedByMe: true }));

    await fireEvent.press(screen.getByLabelText('Abrir treino de @bia'));
    expect(onOpenWorkout).toHaveBeenCalledWith('w1', '@bia');

    await fireEvent.press(screen.getByLabelText('Abrir perfil de @bia'));
    expect(onOpenPerson).toHaveBeenCalledWith('b');
  });

  it('carrega mais páginas', async () => {
    const online = createFakeOnlineApi();
    online.feedItems = [item('w1', '2026-12-01T10:00:00.000Z'), item('w2', '2026-12-02T10:00:00.000Z')];
    await renderWithData(<FeedView onOpenWorkout={jest.fn()} onOpenPeople={jest.fn()} onOpenPerson={onOpenPerson} pageSize={1} />, { online });
    expect(await screen.findByText('Treino w2')).toBeTruthy();
    expect(screen.queryByText('Treino w1')).toBeNull();
    await fireEvent.press(screen.getByText('Carregar mais'));
    expect(await screen.findByText('Treino w1')).toBeTruthy();
  });

  it('vazio leva a Pessoas', async () => {
    const onOpenPeople = jest.fn();
    await renderWithData(<FeedView onOpenWorkout={jest.fn()} onOpenPeople={onOpenPeople} onOpenPerson={jest.fn()} />);
    expect(await screen.findByText('Seu feed está vazio')).toBeTruthy();
    await fireEvent.press(screen.getByText('Encontrar pessoas'));
    expect(onOpenPeople).toHaveBeenCalled();
  });
});
