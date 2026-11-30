import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, View } from 'react-native';
import { byPosition, type Exercise, type RoutineExercise, type UnitSystem } from '@/domain/types';
import { formatDuration } from '@/domain/units';
import { visibleFields, type SetField } from '@/domain/validation';
import { FieldCell } from '@/features/workout/components/FieldCell';
import { SetBadge } from '@/features/workout/components/SetBadge';
import { FIELD_NAMES, fieldLabel, setBadges } from '@/features/workout/set-fields';
import { AppText, Button, Card, IconButton, TextField } from '@/ui/components';
import { colors, spacing, supersetColor } from '@/ui/theme';
import { RepsRangeCell } from './RepsRangeCell';
import { nextRestOption, type DraftAction, type TargetField } from './routine-draft';

type TargetableField = Exclude<SetField, 'rpe'>;

const TARGET_OF: Record<TargetableField, TargetField> = {
  weightKg: 'targetWeightKg',
  reps: 'targetReps',
  durationS: 'targetDurationS',
  distanceM: 'targetDistanceM',
};

export interface RoutineExerciseCardProps {
  routineExercise: RoutineExercise;
  exercise: Exercise | null;
  unit: UnitSystem;
  isFirst: boolean;
  isLast: boolean;
  linkedWithNext: boolean;
  dispatch: (action: DraftAction) => void;
  newId: () => string;
}

export function RoutineExerciseCard({ routineExercise: re, exercise, unit, isFirst, isLast, linkedWithNext, dispatch, newId }: RoutineExerciseCardProps) {
  const name = exercise?.name ?? 'Exercício';
  const trackingType = exercise?.trackingType ?? 'weight_reps';
  const fields = visibleFields(trackingType).filter((f): f is TargetableField => f !== 'rpe');
  const sets = [...re.sets].sort(byPosition);
  const badges = setBadges(sets.map((s) => s.setType));
  const accent = re.supersetGroup !== null ? supersetColor(re.supersetGroup) : undefined;

  return (
    <Card accentColor={accent}>
      <View style={styles.header}>
        <View style={styles.title}>
          {re.supersetGroup !== null ? <AppText variant="caption" style={{ color: accent }}>Supersérie</AppText> : null}
          <AppText variant="heading" tone="primary" numberOfLines={2}>{name}</AppText>
        </View>
        <IconButton icon="arrow-up" accessibilityLabel={`Mover ${name} para cima`} disabled={isFirst} onPress={() => dispatch({ type: 'moveExercise', routineExerciseId: re.id, direction: -1 })} />
        <IconButton icon="arrow-down" accessibilityLabel={`Mover ${name} para baixo`} disabled={isLast} onPress={() => dispatch({ type: 'moveExercise', routineExerciseId: re.id, direction: 1 })} />
        <IconButton
          icon={linkedWithNext ? 'unlink-outline' : 'link-outline'}
          accessibilityLabel={linkedWithNext ? `Separar ${name} do próximo` : `Agrupar ${name} com o próximo`}
          disabled={isLast}
          onPress={() => dispatch({ type: 'toggleSupersetWithNext', routineExerciseId: re.id })}
        />
        <IconButton icon="trash-outline" accessibilityLabel={`Remover ${name}`} color={colors.danger} onPress={() => dispatch({ type: 'removeExercise', routineExerciseId: re.id })} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Descanso de ${name}`}
        onPress={() => dispatch({ type: 'setRest', routineExerciseId: re.id, restSeconds: nextRestOption(re.restSeconds) })}
        style={styles.rest}
      >
        <Ionicons name="timer-outline" size={16} color={colors.primary} />
        <AppText variant="label" tone="primary">Descanso: {re.restSeconds === null ? 'padrão do perfil' : formatDuration(re.restSeconds)}</AppText>
      </Pressable>

      <View style={styles.row}>
        <AppText variant="caption" tone="faint" style={styles.colSet}>Série</AppText>
        {fields.map((f) => (
          <AppText key={f} variant="caption" tone="faint" center style={styles.colField}>{fieldLabel(f, trackingType, unit)}</AppText>
        ))}
        <View style={styles.colAction} />
      </View>

      {sets.map((s, i) => (
        <View key={s.id} style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Tipo da série ${i + 1} de ${name}`}
            onPress={() => dispatch({ type: 'cycleSetType', routineExerciseId: re.id, setId: s.id })}
            style={styles.colSet}
          >
            <SetBadge label={badges[i]} setType={s.setType} />
          </Pressable>
          {fields.map((f) => (
            <View key={f} style={styles.colField}>
              {f === 'reps' ? (
                <RepsRangeCell
                  min={s.targetReps}
                  max={s.targetRepsMax}
                  accessibilityLabel={`Alvo ${FIELD_NAMES[f]}, série ${i + 1}, ${name}`}
                  onCommit={(min, max) => dispatch({ type: 'setRepsRange', routineExerciseId: re.id, setId: s.id, min, max })}
                />
              ) : (
                <FieldCell
                  field={f}
                  value={s[TARGET_OF[f]]}
                  unit={unit}
                  placeholder="—"
                  accessibilityLabel={`Alvo ${FIELD_NAMES[f]}, série ${i + 1}, ${name}`}
                  onCommit={(value) => dispatch({ type: 'setTarget', routineExerciseId: re.id, setId: s.id, field: TARGET_OF[f], value })}
                />
              )}
            </View>
          ))}
          <View style={styles.colAction}>
            <IconButton icon="close" accessibilityLabel={`Remover série ${i + 1} de ${name}`} onPress={() => dispatch({ type: 'removeSet', routineExerciseId: re.id, setId: s.id })} />
          </View>
        </View>
      ))}

      <TextField
        label="Instrução"
        placeholder="Ex.: descer em 3 s, banco no 3"
        accessibilityLabel={`Instrução de ${name}`}
        value={re.notes}
        onChangeText={(notes) => dispatch({ type: 'setNotes', routineExerciseId: re.id, notes })}
        multiline
      />
      <Button label="Adicionar série" icon="add" variant="ghost" size="sm" onPress={() => dispatch({ type: 'addSet', routineExerciseId: re.id, setId: newId() })} />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  title: { flex: 1, gap: 2 },
  rest: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  colSet: { width: 44 },
  colField: { flex: 1 },
  colAction: { width: 36, alignItems: 'center' },
});
