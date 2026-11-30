import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { UnitSystem } from '@/domain/types';
import type { SetErrors, SetField } from '@/domain/validation';
import { AppText, Button, Card, ConfirmDialog, IconButton } from '@/ui/components';
import { colors, spacing, supersetColor } from '@/ui/theme';
import type { ExerciseVM, SetOverrides } from '../active-logic';
import { fieldLabel } from '../set-fields';
import { NoteField } from './NoteField';
import { ExerciseImage } from '@/features/exercises/ExerciseImage';
import { SET_COLUMNS, SetRow } from './SetRow';

export interface ExerciseCardProps {
  vm: ExerciseVM;
  unit: UnitSystem;
  errors: Record<string, SetErrors>;
  onToggleComplete: (setId: string, overrides: SetOverrides) => void;
  onUpdateField: (setId: string, field: SetField, value: number | null) => void;
  onCycleType: (setId: string) => void;
  onAddSet: () => void;
  onRemoveSet: (setId: string) => void;
  onMove: (direction: -1 | 1) => void;
  onToggleSuperset: () => void;
  onRemove: () => void;
  onUpdateNote: (text: string) => void;
}

export function ExerciseCard({
  vm, unit, errors, onToggleComplete, onUpdateField, onCycleType, onAddSet, onRemoveSet, onMove, onToggleSuperset, onRemove, onUpdateNote,
}: ExerciseCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [removingSet, setRemovingSet] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const accent = vm.supersetGroup !== null ? supersetColor(vm.supersetGroup) : undefined;

  return (
    <Card accentColor={accent} style={styles.card}>
      <View style={styles.header}>
        {vm.imageUrl ? <ExerciseImage url={vm.imageUrl} width={32} height={32} accessibilityLabel={`Imagem de ${vm.name}`} /> : null}
        <View style={styles.title}>
          {accent ? <AppText variant="caption" style={{ color: accent }}>Supersérie</AppText> : null}
          <AppText variant="heading" tone="primary" numberOfLines={2}>{vm.name}</AppText>
        </View>
        <IconButton icon="ellipsis-horizontal" accessibilityLabel={`Opções de ${vm.name}`} onPress={() => setMenuOpen((open) => !open)} color={colors.text} />
      </View>

      {menuOpen ? (
        <View style={styles.menu}>
          <Button label="Subir" icon="arrow-up" size="sm" variant="secondary" disabled={vm.isFirst} onPress={() => onMove(-1)} />
          <Button label="Descer" icon="arrow-down" size="sm" variant="secondary" disabled={vm.isLast} onPress={() => onMove(1)} />
          <Button
            label={vm.linkedWithNext ? 'Separar do próximo' : 'Supersérie com o próximo'}
            icon={vm.linkedWithNext ? 'unlink-outline' : 'link-outline'}
            size="sm"
            variant="secondary"
            disabled={vm.isLast}
            onPress={onToggleSuperset}
          />
          <Button label="Remover exercício" icon="trash-outline" size="sm" variant="danger" onPress={() => setConfirmRemove(true)} />
        </View>
      ) : null}

      {vm.exerciseNote ? (
        <View style={styles.instruction}>
          <Ionicons name="pin-outline" size={16} color={colors.primary} />
          <AppText tone="muted" style={styles.instructionText} accessibilityLabel={`Nota fixa de ${vm.name}`}>{vm.exerciseNote}</AppText>
        </View>
      ) : null}
      {vm.instruction ? (
        <View style={styles.instruction}>
          <Ionicons name="information-circle-outline" size={16} color={colors.primary} />
          <AppText tone="muted" style={styles.instructionText}>{vm.instruction}</AppText>
        </View>
      ) : null}
      <NoteField
        value={vm.note}
        accessibilityLabel={`Anotação de ${vm.name}`}
        placeholder={vm.previousNote ? `Última vez: ${vm.previousNote}` : 'Anotação'}
        onCommit={onUpdateNote}
      />

      <View style={styles.tableHeader}>
        <AppText variant="caption" tone="faint" center style={{ width: SET_COLUMNS.set }}>Série</AppText>
        <AppText variant="caption" tone="faint" style={styles.prev}>Anterior</AppText>
        {vm.fields.map((f) => (
          <AppText key={f} variant="caption" tone="faint" center style={{ width: SET_COLUMNS.field }}>{fieldLabel(f, vm.trackingType, unit)}</AppText>
        ))}
        <AppText variant="caption" tone="faint" center style={{ width: SET_COLUMNS.rpe }}>RPE</AppText>
        <View style={[styles.checkHeader, { width: SET_COLUMNS.check }]}>
          <Ionicons name="checkmark" size={14} color={colors.textFaint} />
        </View>
      </View>

      {vm.rows.map((row) => (
        <SetRow
          key={row.set.id}
          row={row}
          exerciseName={vm.name}
          trackingType={vm.trackingType}
          fields={vm.fields}
          unit={unit}
          errors={errors[row.set.id]}
          onToggleComplete={(overrides) => onToggleComplete(row.set.id, overrides)}
          onUpdateField={(field, value) => onUpdateField(row.set.id, field, value)}
          onCycleType={() => onCycleType(row.set.id)}
          onRequestRemove={() => setRemovingSet(row.set.id)}
        />
      ))}

      <Button label="Adicionar série" icon="add" size="sm" variant="ghost" onPress={onAddSet} />

      <ConfirmDialog
        visible={removingSet !== null}
        title="Remover série?"
        confirmLabel="Remover"
        destructive
        onConfirm={() => {
          if (removingSet) onRemoveSet(removingSet);
          setRemovingSet(null);
        }}
        onCancel={() => setRemovingSet(null)}
      />
      <ConfirmDialog
        visible={confirmRemove}
        title={`Remover ${vm.name}?`}
        message="As séries deste exercício neste treino serão apagadas."
        confirmLabel="Remover"
        destructive
        onConfirm={() => {
          setConfirmRemove(false);
          setMenuOpen(false);
          onRemove();
        }}
        onCancel={() => setConfirmRemove(false)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: spacing.md, gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1, gap: 2 },
  menu: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tableHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: 4 },
  prev: { flex: 1, minWidth: 48 },
  checkHeader: { alignItems: 'center' },
  instruction: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  instructionText: { flex: 1 },
});
