import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import type { Exercise } from '@/domain/types';
import { AppText, Button, Chip, IconButton, TextField } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { ExerciseImage } from './ExerciseImage';
import { equipmentLabel, MUSCLE_FILTERS, muscleLabel } from './labels';

export interface ExercisePickerProps {
  visible: boolean;
  onClose: () => void;
  /** Exercícios escolhidos, na ordem em que foram tocados. */
  onConfirm: (exercises: Exercise[]) => void;
  title?: string;
}

/** Modal de busca e seleção múltipla. O corpo só existe com o modal aberto (estado zera ao fechar). */
export function ExercisePicker(props: ExercisePickerProps) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      {props.visible ? <PickerBody {...props} /> : null}
    </Modal>
  );
}

function PickerBody({ onClose, onConfirm, title = 'Adicionar exercícios' }: ExercisePickerProps) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [selected, setSelected] = useState<Exercise[]>([]);
  const list = useLiveQuery(
    (repos) => repos.exercises.list({ query: query.trim() || undefined, primaryMuscle: muscle ?? undefined }),
    [query, muscle],
  );

  const toggle = (exercise: Exercise) =>
    setSelected((prev) => (prev.some((e) => e.id === exercise.id) ? prev.filter((e) => e.id !== exercise.id) : [...prev, exercise]));

  return (
    <View style={styles.root}>
      <View style={styles.column}>
        <View style={styles.header}>
          <IconButton icon="close" accessibilityLabel="Fechar" onPress={onClose} color={colors.text} size={24} />
          <AppText variant="title" style={styles.title}>{title}</AppText>
        </View>
        <View style={styles.search}>
          <TextField
            placeholder="Buscar exercício"
            accessibilityLabel="Buscar exercício"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsBar} contentContainerStyle={styles.chips}>
          <Chip label="Todos" selected={muscle === null} onPress={() => setMuscle(null)} />
          {MUSCLE_FILTERS.map((m) => (
            <Chip key={m} label={muscleLabel(m)} selected={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} />
          ))}
        </ScrollView>
        <FlatList
          data={list.data ?? []}
          keyExtractor={(e) => e.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          ListEmptyComponent={list.data === undefined ? undefined : <AppText tone="muted" center style={styles.empty}>Nenhum exercício encontrado.</AppText>}
          renderItem={({ item }) => (
            <ExerciseRow exercise={item} order={selected.findIndex((e) => e.id === item.id)} onPress={() => toggle(item)} />
          )}
        />
        <View style={styles.footer}>
          <Button
            label={selected.length === 0 ? 'Selecione exercícios' : `Adicionar (${selected.length})`}
            onPress={() => selected.length > 0 && onConfirm(selected)}
            disabled={selected.length === 0}
            fullWidth
          />
        </View>
      </View>
    </View>
  );
}

function ExerciseRow({ exercise, order, onPress }: { exercise: Exercise; order: number; onPress: () => void }) {
  const isSelected = order >= 0;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: isSelected }}
      accessibilityLabel={exercise.name}
      onPress={onPress}
      style={({ pressed }) => [styles.row, isSelected && styles.rowSelected, pressed && styles.pressed]}
    >
      {exercise.imageUrl && !isSelected ? (
        <ExerciseImage url={exercise.imageUrl} width={40} height={40} accessibilityLabel={`Imagem de ${exercise.name}`} />
      ) : (
        <View style={[styles.avatar, isSelected && styles.avatarSelected]}>
          <AppText variant="heading" style={{ color: isSelected ? '#FFFFFF' : colors.textMuted }}>
            {isSelected ? String(order + 1) : exercise.name.charAt(0).toUpperCase()}
          </AppText>
        </View>
      )}
      <View style={styles.rowText}>
        <AppText variant="heading" numberOfLines={1}>{exercise.name}</AppText>
        <AppText variant="label" tone="muted" numberOfLines={1}>
          {`${muscleLabel(exercise.primaryMuscle)} · ${equipmentLabel(exercise.equipment)}${exercise.userId ? ' · Personalizado' : ''}`}
        </AppText>
      </View>
      {isSelected ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 720 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  title: { flex: 1 },
  search: { paddingHorizontal: spacing.lg },
  chipsBar: { flexGrow: 0, marginTop: spacing.md },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl, gap: spacing.xs },
  empty: { marginTop: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.control },
  rowSelected: { backgroundColor: colors.primarySoft },
  pressed: { backgroundColor: colors.surface },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  avatarSelected: { backgroundColor: colors.primary },
  rowText: { flex: 1, gap: 2 },
  footer: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.surfaceAlt, backgroundColor: colors.bg },
});
