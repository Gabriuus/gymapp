import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { equipmentLabel, muscleLabel, TRACKING_LABELS } from '@/features/exercises/labels';
import { historyDateLabel } from '@/features/history/history-data';
import { onlineErrorMessage, type Suggestion, type SuggestionStatus } from '@/services/online-api';
import { useOnlineApi } from '@/services/OnlineApiContext';
import { AppText, Button, Card, Chip, EmptyState, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';

const FILTERS: { status: SuggestionStatus; label: string; empty: string }[] = [
  { status: 'pending', label: 'Pendentes', empty: 'Nenhuma sugestão pendente' },
  { status: 'approved', label: 'Aprovadas', empty: 'Nenhuma sugestão aprovada' },
  { status: 'rejected', label: 'Recusadas', empty: 'Nenhuma sugestão recusada' },
];

export function SuggestionsView({ onClose }: { onClose?: () => void }) {
  const api = useOnlineApi();
  const [status, setStatus] = useState<SuggestionStatus>('pending');
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setItems(await api.listSuggestions(status));
    } catch (e) {
      setError(onlineErrorMessage(e));
      setItems([]);
    }
  }, [api, status]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, action: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await action();
      await load();
    } catch (e) {
      setError(onlineErrorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const reject = (s: Suggestion) => {
    const note = (notes[s.id] ?? '').trim();
    if (!note) {
      setError('Informe o motivo da recusa.');
      return;
    }
    void act(s.id, () => api.rejectSuggestion(s.id, note));
  };

  const header = onClose ? (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading">Sugestões</AppText>
    </View>
  ) : undefined;

  const filter = FILTERS.find((f) => f.status === status) ?? FILTERS[0];

  return (
    <ScreenContainer header={header}>
      <View style={styles.chips}>
        {FILTERS.map((f) => (
          <Chip key={f.status} label={f.label} selected={status === f.status} onPress={() => setStatus(f.status)} />
        ))}
      </View>
      {error ? <AppText tone="danger">{error}</AppText> : null}
      {items !== null && items.length === 0 ? <EmptyState icon="bulb-outline" title={filter.empty} /> : null}
      {(items ?? []).map((s) => (
        <Card key={s.id}>
          <AppText variant="heading">{s.name}</AppText>
          <AppText tone="muted">{`${muscleLabel(s.primaryMuscle)} · ${equipmentLabel(s.equipment)} · ${TRACKING_LABELS[s.trackingType]}`}</AppText>
          {s.comment ? <AppText>{s.comment}</AppText> : null}
          <AppText tone="faint">{historyDateLabel(s.createdAt)}</AppText>
          {s.status === 'rejected' && s.reviewNote ? <AppText tone="danger">{`Motivo: ${s.reviewNote}`}</AppText> : null}
          {s.status === 'pending' ? (
            <View style={styles.actions}>
              <TextField
                label="Nome no catálogo"
                accessibilityLabel={`Nome no catálogo: ${s.name}`}
                value={names[s.id] ?? s.name}
                onChangeText={(v) => setNames((n) => ({ ...n, [s.id]: v }))}
              />
              <Button label="Aprovar" accessibilityLabel={`Aprovar ${s.name}`} icon="checkmark" loading={busy === s.id} onPress={() => void act(s.id, () => api.approveSuggestion(s.id, (names[s.id] ?? s.name).trim()))} />
              <TextField
                label="Motivo da recusa"
                accessibilityLabel={`Motivo da recusa: ${s.name}`}
                value={notes[s.id] ?? ''}
                onChangeText={(v) => setNotes((n) => ({ ...n, [s.id]: v }))}
              />
              <Button label="Recusar" accessibilityLabel={`Recusar ${s.name}`} variant="danger" icon="close" onPress={() => reject(s)} />
            </View>
          ) : null}
        </Card>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  actions: { gap: spacing.sm },
});
