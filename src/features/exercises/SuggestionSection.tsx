import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Exercise } from '@/domain/types';
import { onlineErrorMessage, type Suggestion } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

export function SuggestionSection({ exercise }: { exercise: Exercise }) {
  const api = useOnlineApi();
  const [current, setCurrent] = useState<Suggestion | null | undefined>(undefined);
  const [composing, setComposing] = useState(false);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setCurrent(await api.mySuggestionFor(exercise.id));
    } catch (e) {
      setError(onlineErrorMessage(e));
      setCurrent(null);
    }
  }, [api, exercise.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.submitSuggestion({
        exerciseId: exercise.id,
        name: exercise.name,
        trackingType: exercise.trackingType,
        primaryMuscle: exercise.primaryMuscle,
        secondaryMuscles: exercise.secondaryMuscles,
        equipment: exercise.equipment,
        comment: comment.trim(),
      });
      setComposing(false);
      setComment('');
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const status =
    current?.status === 'pending' ? 'Sugestão pendente'
      : current?.status === 'approved' ? 'Aprovada: já está no catálogo'
        : current?.status === 'rejected' ? `Recusada: ${current.reviewNote || 'sem motivo informado'}` : null;
  const canSuggest = current !== undefined && (current === null || current.status === 'rejected');

  return (
    <Card>
      <AppText variant="heading">Catálogo</AppText>
      {status ? <AppText tone={current?.status === 'approved' ? 'success' : 'muted'}>{status}</AppText> : null}
      {error ? <AppText tone="danger">{error}</AppText> : null}
      {composing ? (
        <View style={styles.compose}>
          <TextField label="Comentário (opcional)" accessibilityLabel="Comentário da sugestão" value={comment} onChangeText={setComment} multiline />
          <Button label="Enviar sugestão" onPress={() => void send()} loading={busy} />
          <Button label="Cancelar" variant="ghost" onPress={() => setComposing(false)} />
        </View>
      ) : canSuggest ? (
        <Button label="Sugerir para o catálogo" variant="secondary" icon="paper-plane-outline" onPress={() => setComposing(true)} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  compose: { gap: spacing.sm },
});
