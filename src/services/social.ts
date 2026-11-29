import { toCanonicalIso } from '@/data/sql/timestamps';
import type { Exercise, WorkoutDetail } from '@/domain/types';
import type { PgRow } from './student-data';

export type FollowStatus = 'pending' | 'active';

export interface Follow {
  id: string;
  followerId: string;
  followeeId: string;
  status: FollowStatus;
  createdAt: string;
  /** `@usuário` (ou nome) da outra pessoa do vínculo. */
  name: string;
  /** `true` quando o usuário atual é quem segue. */
  iFollow: boolean;
}

export interface FeedItem {
  id: string;
  userId: string;
  authorName: string;
  name: string;
  notes: string;
  startedAt: string;
  finishedAt: string;
  exerciseNames: string[];
  completedSets: number;
  volumeKg: number;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
}

export interface FeedCursor {
  finishedAt: string;
  id: string;
}

export interface WorkoutComment {
  id: string;
  userId: string;
  authorName: string;
  body: string;
  createdAt: string;
  canDelete: boolean;
}

export interface WorkoutSocial {
  likeCount: number;
  likedByMe: boolean;
}

/** Treino de outra pessoa (ou o próprio), lido online, com os exercícios que ele usa. */
export interface SocialWorkout {
  workout: WorkoutDetail;
  exercises: Exercise[];
}

export function personName(username: unknown, displayName: unknown): string {
  if (typeof username === 'string' && username) return `@${username}`;
  return (typeof displayName === 'string' ? displayName.trim() : '') || 'Sem nome';
}

export const toFollow = (r: PgRow): Follow => ({
  id: String(r.id),
  followerId: String(r.follower_id),
  followeeId: String(r.followee_id),
  status: r.status === 'active' ? 'active' : 'pending',
  createdAt: toCanonicalIso(String(r.created_at)),
  name: personName(r.other_username, r.other_display_name),
  iFollow: r.i_follow === true,
});

export const toFeedItem = (r: PgRow): FeedItem => ({
  id: String(r.id),
  userId: String(r.user_id),
  authorName: personName(r.username, r.display_name),
  name: typeof r.name === 'string' ? r.name : '',
  notes: typeof r.notes === 'string' ? r.notes : '',
  startedAt: toCanonicalIso(String(r.started_at)),
  finishedAt: toCanonicalIso(String(r.finished_at)),
  exerciseNames: Array.isArray(r.exercise_names) ? r.exercise_names.map(String) : [],
  completedSets: Number(r.completed_sets ?? 0),
  volumeKg: Number(r.volume_kg ?? 0),
  likeCount: Number(r.like_count ?? 0),
  commentCount: Number(r.comment_count ?? 0),
  likedByMe: r.liked_by_me === true,
});

export const toComment = (r: PgRow): WorkoutComment => ({
  id: String(r.id),
  userId: String(r.user_id),
  authorName: personName(r.username, r.display_name),
  body: typeof r.body === 'string' ? r.body : '',
  createdAt: toCanonicalIso(String(r.created_at)),
  canDelete: r.can_delete === true,
});
