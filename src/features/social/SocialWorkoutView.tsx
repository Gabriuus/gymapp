import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { countCompletedSets, workoutVolume } from '@/domain/metrics';
import { byPosition, type SetType } from '@/domain/types';
import { formatDuration, formatWeight } from '@/domain/units';
import { historyDateLabel } from '@/features/history/history-data';
import { formatSetValues } from '@/features/workout/set-fields';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { SocialWorkout, WorkoutComment, WorkoutSocial } from '@/services/social';
import { AppText, Button, Card, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

const BADGE: Record<SetType, string | null> = { normal: null, warmup: 'A', drop: 'D', failure: 'F' };

export interface SocialWorkoutViewProps {
  workoutId: string;
  authorName: string;
  onClose: () => void;
}

export function SocialWorkoutView({ workoutId, authorName, onClose }: SocialWorkoutViewProps) {
  const api = useOnlineApi();
  const unit = useLiveQuery((r) => r.profile.get(), []).data?.unitSystem ?? 'metric';
  const [data, setData] = useState<SocialWorkout | null | undefined>(undefined);
  const [social, setSocial] = useState<WorkoutSocial>({ likeCount: 0, likedByMe: false });
  const [comments, setComments] = useState<WorkoutComment[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSocial = useCallback(async () => {
    const [s, c] = await Promise.all([api.workoutSocial(workoutId), api.listComments(workoutId)]);
    setSocial(s);
    setComments(c);
  }, [api, workoutId]);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const w = await api.fetchWorkout(workoutId);
        if (!alive) return;
        setData(w);
        if (w) await loadSocial();
      } catch (e) {
        if (alive) {
          setError(onlineErrorMessage(e));
          setData(null);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [api, workoutId, loadSocial]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      await loadSocial();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>Treino</AppText>
    </View>
  );

  if (data === undefined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (data === null) {
    return (
      <ScreenContainer header={header}>
        {error ? <AppText tone="danger">{error}</AppText> : null}
        <EmptyState icon="lock-closed-outline" title="Treino indisponível" message="Ele pode ter sido excluído ou você não segue mais essa pessoa." actionLabel="Voltar" onAction={onClose} />
      </ScreenContainer>
    );
  }

  const { workout, exercises } = data;
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const durationS = workout.finishedAt ? Math.max(0, Math.round((new Date(workout.finishedAt).getTime() - new Date(workout.startedAt).getTime()) / 1000)) : 0;
  const volume = workoutVolume(workout, (id) => byId.get(id)?.trackingType);
  const sets = countCompletedSets(workout);
  const body = draft.trim();

  return (
    <ScreenContainer header={header}>
      <View style={styles.titleBlock}>
        <AppText variant="heading">{authorName}</AppText>
        <AppText variant="title">{workout.name || 'Treino'}</AppText>
        <AppText tone="muted">{historyDateLabel(workout.finishedAt ?? workout.startedAt)}</AppText>
        <AppText tone="muted" tabular>{`${formatDuration(durationS)} · ${formatWeight(volume, unit)} · ${sets} ${sets === 1 ? 'série' : 'séries'}`}</AppText>
        {workout.notes ? <AppText>{workout.notes}</AppText> : null}
      </View>

      {[...workout.exercises].sort(byPosition).map((we) => {
        const exercise = byId.get(we.exerciseId);
        let n = 0;
        return (
          <Card key={we.id}>
            <AppText variant="heading">{exercise?.name ?? 'Exercício indisponível'}</AppText>
            {[...we.sets].sort(byPosition).filter((s) => s.completedAt !== null).map((s) => {
              const badge = BADGE[s.setType] ?? String(++n);
              return (
                <AppText key={s.id} tone={s.setType === 'warmup' ? 'muted' : 'default'} tabular>
                  {`${badge}  ${exercise ? formatSetValues(exercise.trackingType, s, unit) : '—'}`}
                </AppText>
              );
            })}
          </Card>
        );
      })}

      <View style={styles.row}>
        <IconButton
          icon={social.likedByMe ? 'heart' : 'heart-outline'}
          color={social.likedByMe ? colors.danger : colors.textMuted}
          accessibilityLabel={social.likedByMe ? 'Descurtir' : 'Curtir'}
          onPress={() => void run(() => api.setLike(workoutId, !social.likedByMe))}
        />
        <AppText tone="muted">{`${social.likeCount} ${social.likeCount === 1 ? 'curtida' : 'curtidas'}`}</AppText>
      </View>

      <AppText variant="caption" tone="muted">Comentários</AppText>
      {comments.length === 0 ? <AppText tone="muted">Nenhum comentário ainda.</AppText> : null}
      {comments.map((c) => (
        <Card key={c.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="label" tone="primary">{c.authorName}</AppText>
              <AppText>{c.body}</AppText>
              <AppText tone="faint">{historyDateLabel(c.createdAt)}</AppText>
            </View>
            {c.canDelete ? (
              <IconButton icon="trash-outline" color={colors.danger} accessibilityLabel={`Apagar comentário de ${c.authorName}`} onPress={() => void run(() => api.deleteComment(c.id))} />
            ) : null}
          </View>
        </Card>
      ))}
      {error ? <AppText tone="danger">{error}</AppText> : null}
      <TextField label="Comentário" accessibilityLabel="Escrever comentário" value={draft} onChangeText={setDraft} multiline maxLength={500} />
      <Button
        label="Comentar"
        icon="send"
        disabled={body.length === 0}
        loading={busy}
        onPress={() =>
          void run(async () => {
            await api.addComment(workoutId, body);
            setDraft('');
          })
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  titleBlock: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
