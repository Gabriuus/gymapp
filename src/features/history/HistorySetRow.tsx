import { Pressable, StyleSheet, View } from 'react-native';
import type { SetField } from '@/domain/validation';
import { visibleFields } from '@/domain/validation';
import type { TrackingType, UnitSystem, WorkoutSet } from '@/domain/types';
import { FieldCell } from '@/features/workout/components/FieldCell';
import { SetBadge } from '@/features/workout/components/SetBadge';
import { fieldLabel, formatSetValues } from '@/features/workout/set-fields';
import { AppText, IconButton } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';

export interface HistorySetRowProps {
  set: WorkoutSet;
  badge: string;
  index: number;
  exerciseName: string;
  trackingType: TrackingType;
  unit: UnitSystem;
  editing: boolean;
  onCycleType: () => void;
  onToggleComplete: () => void;
  onCommit: (field: SetField, value: number | null) => void;
}

export function HistorySetRow(props: HistorySetRowProps) {
  const { set, badge, index, exerciseName, trackingType, unit, editing } = props;
  const done = set.completedAt !== null;
  return (
    <View style={[styles.row, !done && styles.faded]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Tipo da série ${index + 1} de ${exerciseName}`}
        disabled={!editing}
        onPress={props.onCycleType}
      >
        <SetBadge label={badge} setType={set.setType} />
      </Pressable>
      {editing ? (
        <View style={styles.fields}>
          {visibleFields(trackingType).map((field) => (
            <View key={field} style={styles.field}>
              <FieldCell
                field={field}
                value={set[field]}
                unit={unit}
                accessibilityLabel={`${fieldLabel(field, trackingType, unit)} da série ${index + 1} de ${exerciseName}`}
                completed={done}
                onCommit={(value) => props.onCommit(field, value)}
              />
            </View>
          ))}
          <IconButton
            icon={done ? 'checkmark-circle' : 'ellipse-outline'}
            color={done ? colors.primary : colors.textFaint}
            accessibilityLabel={`${done ? 'Desmarcar' : 'Concluir'} série ${index + 1} de ${exerciseName}`}
            onPress={props.onToggleComplete}
          />
        </View>
      ) : (
        <AppText tabular style={styles.values}>{formatSetValues(trackingType, set, unit)}</AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 4, borderRadius: radii.control },
  faded: { opacity: 0.45 },
  fields: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  field: { flex: 1 },
  values: { flex: 1 },
});
