import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { Exercise } from '@/domain/types';
import { onlineErrorMessage } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button } from '@/ui/components';
import { spacing } from '@/ui/theme';
import { canPickImage, pickExerciseImage } from './pick-image';

type Message = { text: string; tone: 'success' | 'danger' };

/**
 * Spec §16.3: enviar, trocar ou remover a imagem. Para o dono do exercício personalizado e, no
 * catálogo, para o admin. Por enquanto só na web.
 */
export function ExerciseImageActions({ exercise, isAdmin }: { exercise: Exercise; isAdmin: boolean }) {
  const { repos } = useData();
  const api = useOnlineApi();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  if (!canPickImage || !(exercise.userId !== null || isAdmin)) return null;

  const run = async (fn: () => Promise<Message | null>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await fn());
    } catch (e) {
      setMessage({ text: onlineErrorMessage(e), tone: 'danger' });
    } finally {
      setBusy(false);
    }
  };

  const upload = () =>
    run(async () => {
      const blob = await pickExerciseImage();
      if (!blob) return null;
      const path = exercise.userId === null ? `catalog/${exercise.id}.jpg` : `${exercise.userId}/${exercise.id}.jpg`;
      const url = await api.uploadExerciseImage(path, blob);
      await repos.exercises.update(exercise.id, { imageUrl: url });
      return { text: 'Imagem atualizada.', tone: 'success' };
    });

  const remove = () =>
    run(async () => {
      await repos.exercises.update(exercise.id, { imageUrl: null });
      return { text: 'Imagem removida.', tone: 'success' };
    });

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <Button
          label={exercise.imageUrl ? 'Trocar imagem' : 'Adicionar imagem'}
          icon="image-outline"
          variant="secondary"
          size="sm"
          onPress={() => void upload()}
          loading={busy}
        />
        {exercise.imageUrl ? <Button label="Remover imagem" variant="ghost" size="sm" onPress={() => void remove()} disabled={busy} /> : null}
      </View>
      {message ? <AppText tone={message.tone}>{message.text}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
