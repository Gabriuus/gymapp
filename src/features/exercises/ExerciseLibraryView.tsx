import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AppText, Button, Chip, EmptyState, ScreenContainer, TextField } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { equipmentLabel, MUSCLE_FILTERS, muscleLabel } from './labels';

export interface ExerciseLibraryViewProps {
  onOpen: (exerciseId: string) => void;
  onCreate: () => void;
}

export function ExerciseLibraryView({ onOpen, onCreate }: ExerciseLibraryViewProps) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const list = useLiveQuery((r) => r.exercises.list({ query, primaryMuscle: muscle ?? undefined }), [query, muscle]);

  const header = (
    <View style={styles.header}>
      <TextField accessibilityLabel="Buscar exercício" placeholder="Buscar exercício" value={query} onChangeText={setQuery} autoCorrect={false} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label="Todos" selected={muscle === null} onPress={() => setMuscle(null)} />
        {MUSCLE_FILTERS.map((m) => (
          <Chip key={m} label={muscleLabel(m)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <ScreenContainer header={header} footer={<View style={styles.footer}><Button label="Novo exercício" icon="add" onPress={onCreate} fullWidth /></View>}>
      {list.data === undefined ? (
        <ActivityIndicator color={colors.primary} />
      ) : list.data.length === 0 ? (
        <EmptyState icon="search-outline" title="Nenhum exercício encontrado" message="Tente outra busca ou crie um exercício." />
      ) : (
        list.data.map((e) => (
          <Pressable
            key={e.id}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${e.name}`}
            onPress={() => onOpen(e.id)}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <AppText variant="heading">{e.name}</AppText>
              <AppText tone="muted">{`${muscleLabel(e.primaryMuscle)} · ${equipmentLabel(e.equipment)}`}</AppText>
            </View>
            {e.userId !== null && (
              <View style={styles.tag}>
                <AppText variant="caption" tone="primary">Personalizado</AppText>
              </View>
            )}
          </Pressable>
        ))
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm, padding: spacing.lg, paddingBottom: 0 },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs },
  footer: { padding: spacing.lg },
  item: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.lg },
  pressed: { opacity: 0.85 },
  flex: { flex: 1, gap: 2 },
  tag: { backgroundColor: colors.primarySoft, borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: 2 },
});
