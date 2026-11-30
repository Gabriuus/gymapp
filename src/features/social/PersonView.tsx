import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import { byPosition, type Exercise, type RoutineDetail } from '@/domain/types';
import { appNewId } from '@/services/ids';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import type { FeedCursor, PersonProfile } from '@/services/social';
import { AppText, Button, Card, Chip, EmptyState, IconButton, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { copyRoutine } from './copy-routine';
import { FeedCard } from './FeedCard';
import { usePagedFeed } from './usePagedFeed';

export interface PersonViewProps {
  userId: string;
  /** Usuário logado: no próprio perfil, as rotinas não oferecem cópia. */
  currentUserId?: string;
  onClose: () => void;
  onOpenWorkout: (workoutId: string, authorName: string) => void;
}

type Tab = 'treinos' | 'rotinas';
type Message = { text: string; tone: 'success' | 'danger' };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function statsLine(p: PersonProfile): string {
  return [
    p.workoutCount !== null ? plural(p.workoutCount, 'treino', 'treinos') : null,
    plural(p.followerCount, 'seguidor', 'seguidores'),
    `${p.followingCount} seguindo`,
  ].filter(Boolean).join(' · ');
}

/** Spec §16.2: perfil de uma pessoa, com histórico e rotinas para quem pode ver. */
export function PersonView({ userId, currentUserId, onClose, onOpenWorkout }: PersonViewProps) {
  const api = useOnlineApi();
  const isSelf = currentUserId === userId;
  const [profile, setProfile] = useState<PersonProfile | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>('treinos');
  const [message, setMessage] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);

  const loadProfile = useCallback(async () => {
    try {
      setProfile(await api.personProfile(userId));
    } catch (e) {
      setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
      setProfile((current) => current ?? null);
    }
  }, [api, userId]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const follow = async () => {
    if (!profile?.username) return;
    setBusy(true);
    setMessage(null);
    try {
      const status = await api.followUser(profile.username);
      if (status === 'active') await loadProfile();
      else setProfile({ ...profile, followStatus: status });
    } catch (e) {
      setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>Perfil</AppText>
    </View>
  );

  if (profile === undefined) {
    return (
      <ScreenContainer header={header}>
        <ActivityIndicator color={colors.primary} />
      </ScreenContainer>
    );
  }
  if (profile === null) {
    return (
      <ScreenContainer header={header}>
        {message ? <AppText tone={message.tone}>{message.text}</AppText> : <EmptyState icon="person-outline" title="Perfil indisponível" message="Essa pessoa não foi encontrada." />}
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer header={header}>
      <View style={styles.titleBlock}>
        <AppText variant="title">{profile.name}</AppText>
        <AppText tone="muted" tabular>{statsLine(profile)}</AppText>
      </View>
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}

      {!profile.canView ? (
        <Card>
          <AppText tone="muted">Perfil privado. Siga para ver os treinos e as rotinas.</AppText>
          {profile.followStatus === 'pending' ? (
            <AppText tone="muted">Pedido enviado</AppText>
          ) : profile.username ? (
            <Button label="Seguir" icon="person-add-outline" onPress={() => void follow()} loading={busy} />
          ) : null}
        </Card>
      ) : (
        <>
          <View style={styles.tabs}>
            <Chip label="Treinos" selected={tab === 'treinos'} onPress={() => setTab('treinos')} />
            <Chip label="Rotinas" selected={tab === 'rotinas'} onPress={() => setTab('rotinas')} />
          </View>
          {tab === 'treinos' ? (
            <PersonWorkouts userId={userId} onOpenWorkout={onOpenWorkout} />
          ) : (
            <PersonRoutines userId={userId} canCopy={!isSelf} />
          )}
        </>
      )}
    </ScreenContainer>
  );
}

function PersonWorkouts({ userId, onOpenWorkout }: { userId: string; onOpenWorkout: PersonViewProps['onOpenWorkout'] }) {
  const api = useOnlineApi();
  const unit = useLiveQuery((r) => r.profile.get(), []).data?.unitSystem ?? 'metric';
  const fetchPage = useCallback((opts: { limit: number; before?: FeedCursor }) => api.personFeed(userId, opts), [api, userId]);
  const { items, hasMore, loadingMore, error, loadMore, toggleLike } = usePagedFeed(fetchPage, 20);

  if (items === null) return <ActivityIndicator color={colors.primary} />;
  return (
    <>
      {error ? <AppText tone="danger">{error}</AppText> : null}
      {items.length === 0 && !error ? <EmptyState icon="barbell-outline" title="Nenhum treino ainda" message="Os treinos finalizados aparecem aqui." /> : null}
      {items.map((item) => (
        <FeedCard key={item.id} item={item} unit={unit} onOpen={() => onOpenWorkout(item.id, item.authorName)} onToggleLike={() => void toggleLike(item)} />
      ))}
      {hasMore ? <Button label="Carregar mais" variant="secondary" onPress={() => void loadMore()} loading={loadingMore} /> : null}
    </>
  );
}

function PersonRoutines({ userId, canCopy }: { userId: string; canCopy: boolean }) {
  const api = useOnlineApi();
  const { repos } = useData();
  const catalog = useLiveQuery((r) => r.exercises.list(), []).data ?? [];
  const [data, setData] = useState<{ routines: RoutineDetail[]; exercises: Exercise[] } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [copying, setCopying] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.personRoutines(userId).then(
      (result) => active && setData(result),
      (e: unknown) => {
        if (!active) return;
        setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
        setData({ routines: [], exercises: [] });
      },
    );
    return () => {
      active = false;
    };
  }, [api, userId]);

  if (data === null) return <ActivityIndicator color={colors.primary} />;

  const nameOf = (id: string) => data.exercises.find((e) => e.id === id)?.name ?? catalog.find((e) => e.id === id)?.name ?? 'Exercício indisponível';
  const routines = [...data.routines].sort(byPosition);

  const copy = async (routine: RoutineDetail) => {
    setCopying(routine.id);
    setMessage(null);
    try {
      await copyRoutine(repos, routine, data.exercises, appNewId);
      setMessage({ text: 'Rotina copiada para as suas.', tone: 'success' });
    } catch {
      setMessage({ text: 'Não foi possível copiar a rotina.', tone: 'danger' });
    } finally {
      setCopying(null);
    }
  };

  return (
    <>
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
      {routines.length === 0 && !message ? <EmptyState icon="list-outline" title="Nenhuma rotina" message="As rotinas dessa pessoa aparecem aqui." /> : null}
      {routines.map((routine) => (
        <Card key={routine.id}>
          <AppText variant="heading">{routine.name}</AppText>
          {routine.notes.trim() ? <AppText tone="muted">{routine.notes.trim()}</AppText> : null}
          {[...routine.exercises].sort(byPosition).map((re) => (
            <AppText key={re.id} tone="muted">{`${nameOf(re.exerciseId)} · ${plural(re.sets.length, 'série', 'séries')}`}</AppText>
          ))}
          {canCopy ? (
            <Button
              label="Copiar para minhas rotinas"
              icon="copy-outline"
              variant="secondary"
              accessibilityLabel={`Copiar ${routine.name} para minhas rotinas`}
              onPress={() => void copy(routine)}
              loading={copying === routine.id}
              disabled={copying !== null}
            />
          ) : null}
        </Card>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  titleBlock: { gap: spacing.xs },
  tabs: { flexDirection: 'row', gap: spacing.sm },
});
