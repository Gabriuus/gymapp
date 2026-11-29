import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { Profile } from '@/data/repositories/types';
import { useLiveQuery } from '@/data/useLiveQuery';
import { formatDuration } from '@/domain/units';
import { AppText, Card, Chip } from '@/ui/components';
import { spacing } from '@/ui/theme';

const UNITS: { value: Profile['unitSystem']; label: string }[] = [
  { value: 'metric', label: 'Quilos (kg)' },
  { value: 'imperial', label: 'Libras (lb)' },
];
export const DEFAULT_REST_OPTIONS = [60, 90, 120, 150, 180, 240];

export function PreferencesCard() {
  const { repos } = useData();
  const profile = useLiveQuery((r) => r.profile.get(), []);
  const [failure, setFailure] = useState<string | null>(null);

  const save = async (patch: Partial<Profile>) => {
    setFailure(null);
    try {
      await repos.profile.update(patch);
    } catch {
      setFailure('Não foi possível salvar a preferência.');
    }
  };

  const p = profile.data;
  return (
    <Card>
      <AppText variant="caption" tone="muted">Unidade de peso</AppText>
      <View style={styles.chips}>
        {UNITS.map((u) => (
          <Chip key={u.value} label={u.label} accessibilityLabel={`Unidade: ${u.label}`} selected={p?.unitSystem === u.value} onPress={() => void save({ unitSystem: u.value })} />
        ))}
      </View>
      <AppText variant="caption" tone="muted">Descanso padrão</AppText>
      <View style={styles.chips}>
        {DEFAULT_REST_OPTIONS.map((s) => (
          <Chip key={s} label={formatDuration(s)} accessibilityLabel={`Descanso padrão: ${formatDuration(s)}`} selected={p?.defaultRestSeconds === s} onPress={() => void save({ defaultRestSeconds: s })} />
        ))}
      </View>
      {failure && <AppText tone="danger">{failure}</AppText>}
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
