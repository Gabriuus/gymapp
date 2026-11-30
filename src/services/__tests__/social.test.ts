import { followErrorMessage } from '@/features/social/social-errors';
import { toComment, toFeedItem, toFollow, toPersonProfile } from '@/services/social';
import { createFakeOnlineApi } from '@/testing/fake-online-api';

describe('social: conversões', () => {
  it('follow, feed e comentário', () => {
    expect(toFollow({ id: 'f1', follower_id: 'me', followee_id: 'b', status: 'pending', created_at: '2026-12-01 10:00:00+00', other_username: 'bia', other_display_name: 'Bia', i_follow: true }))
      .toEqual({ id: 'f1', followerId: 'me', followeeId: 'b', status: 'pending', createdAt: '2026-12-01T10:00:00.000Z', name: '@bia', iFollow: true });
    expect(toFeedItem({
      id: 'w1', user_id: 'b', username: null, display_name: 'Bia', name: 'Push', notes: '', started_at: '2026-12-01T10:00:00+00:00', finished_at: '2026-12-01T11:00:00+00:00',
      exercise_names: ['Supino'], completed_sets: 3, volume_kg: '480.00', like_count: 2, comment_count: 1, liked_by_me: false,
    })).toEqual({
      id: 'w1', userId: 'b', authorName: 'Bia', name: 'Push', notes: '', startedAt: '2026-12-01T10:00:00.000Z', finishedAt: '2026-12-01T11:00:00.000Z',
      exerciseNames: ['Supino'], completedSets: 3, volumeKg: 480, likeCount: 2, commentCount: 1, likedByMe: false,
    });
    expect(toComment({ id: 'c1', user_id: 'a', username: 'ana', display_name: '', body: 'Boa!', created_at: '2026-12-01T12:00:00Z', can_delete: true }))
      .toEqual({ id: 'c1', userId: 'a', authorName: '@ana', body: 'Boa!', createdAt: '2026-12-01T12:00:00.000Z', canDelete: true });
  });

  it('converte o perfil da pessoa', () => {
    expect(toPersonProfile({
      user_id: 'b', username: 'bia', display_name: 'Bia', is_private: true, can_view: false,
      follow_status: 'pending', workout_count: null, follower_count: 3, following_count: 1,
    })).toEqual({
      userId: 'b', name: '@bia', username: 'bia', isPrivate: true, canView: false,
      followStatus: 'pending', workoutCount: null, followerCount: 3, followingCount: 1,
    });
    expect(toPersonProfile({ user_id: 'c', username: null, display_name: 'Caio', can_view: true, follow_status: null, workout_count: 4, follower_count: 0, following_count: 0 }))
      .toMatchObject({ name: 'Caio', username: null, canView: true, followStatus: null, workoutCount: 4 });
  });

  it('mensagens de erro ao seguir', () => {
    expect(followErrorMessage(Object.assign(new Error('x'), { code: 'P0002' }))).toBe('Usuário não encontrado.');
    expect(followErrorMessage(Object.assign(new Error('x'), { code: '23505' }))).toBe('Você já segue ou já pediu para seguir essa pessoa.');
    expect(followErrorMessage(Object.assign(new Error('x'), { code: '22023' }))).toBe('Você não pode seguir a si mesmo.');
  });

  it('fake: seguir, feed, curtir e comentar', async () => {
    const api = createFakeOnlineApi();
    api.knownUsers = { bia: { id: 'b', displayName: 'Bia', isPrivate: true }, caio: { id: 'c', displayName: 'Caio' } };
    expect(await api.followUser('@Caio')).toBe('active');
    expect(await api.followUser('bia')).toBe('pending');
    await expect(api.followUser('caio')).rejects.toMatchObject({ code: '23505' });
    expect((await api.listFollows()).map((f) => `${f.name}:${f.status}`)).toEqual(['@caio:active', '@bia:pending']);

    api.feedItems = [
      { id: 'w1', userId: 'c', authorName: '@caio', name: 'A', notes: '', startedAt: '2026-12-01T09:00:00.000Z', finishedAt: '2026-12-01T10:00:00.000Z', exerciseNames: [], completedSets: 0, volumeKg: 0, likeCount: 0, commentCount: 0, likedByMe: false },
      { id: 'w2', userId: 'c', authorName: '@caio', name: 'B', notes: '', startedAt: '2026-12-02T09:00:00.000Z', finishedAt: '2026-12-02T10:00:00.000Z', exerciseNames: [], completedSets: 0, volumeKg: 0, likeCount: 0, commentCount: 0, likedByMe: false },
    ];
    const first = await api.feed({ limit: 1 });
    expect(first.map((i) => i.name)).toEqual(['B']);
    expect((await api.feed({ limit: 1, before: { finishedAt: first[0].finishedAt, id: first[0].id } })).map((i) => i.name)).toEqual(['A']);

    await api.setLike('w1', true);
    expect(await api.workoutSocial('w1')).toEqual({ likeCount: 1, likedByMe: true });
    await api.addComment('w1', ' Boa! ');
    const [comment] = await api.listComments('w1');
    expect(comment).toMatchObject({ body: 'Boa!', canDelete: true });
    await api.deleteComment(comment.id);
    expect(await api.listComments('w1')).toEqual([]);
  });
});
