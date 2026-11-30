import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SetValues, TrackingType, UnitSystem } from '@/domain/types';
import type { SetErrors, SetField } from '@/domain/validation';
import { useRestNotifier } from '@/services/rest-notifier/RestNotifierContext';
import { AppText } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { overridesFromDrafts, type SetOverrides, type SetRowVM } from '../active-logic';
import { FIELD_NAMES, formatFieldValue, formatSetValues } from '../set-fields';
import { FieldCell } from './FieldCell';
import { SetBadge } from './SetBadge';

export interface SetRowProps {
  row: SetRowVM;
  exerciseName: string;
  trackingType: TrackingType;
  fields: SetField[];
  unit: UnitSystem;
  errors?: SetErrors;
  onToggleComplete: (overrides: SetOverrides) => void;
  onUpdateField: (field: SetField, value: number | null) => void;
  onCycleType: () => void;
  onRequestRemove: () => void;
}

const placeholderValue = (p: SetValues | null, field: SetField): number | null => (field === 'rpe' || !p ? null : p[field]);

/** Colunas: Série | Anterior | campos do tracking_type | RPE | ✓ (spec §6.2). */
export function SetRow({ row, exerciseName, trackingType, fields, unit, errors, onToggleComplete, onUpdateField, onCycleType, onRequestRemove }: SetRowProps) {
  // Texto digitado e ainda não gravado, e o último valor gravado por campo: o ✓ usa os dois, para
  // não perder o que foi digitado quando o toque no ✓ chega antes do blur (ou antes da re-leitura).
  const drafts = useRef<Partial<Record<SetField, string>>>({});
  const committed = useRef<SetOverrides>({});
  const [draftError, setDraftError] = useState<string | null>(null);
  const notifier = useRestNotifier();
  const where = `série ${row.index + 1}, ${exerciseName}`;

  const commit = (field: SetField, value: number | null) => {
    committed.current[field] = value;
    onUpdateField(field, value);
  };

  const trackDraft = (field: SetField) => (text: string | undefined) => {
    if (text === undefined) delete drafts.current[field];
    else drafts.current[field] = text;
  };

  const pressCheck = () => {
    // Ainda dentro do toque: na web, destrava o som e pede a permissão de notificação.
    notifier.prepare();
    if (row.completed) {
      onToggleComplete({});
      return;
    }
    // Gravados ao sair do campo mas ainda não relidos do banco (o valor da linha ainda é o antigo).
    const pending: SetOverrides = {};
    for (const [field, value] of Object.entries(committed.current) as [SetField, number | null][]) {
      if (row.set[field] !== value) pending[field] = value;
    }
    committed.current = pending;
    // Rascunhos: só entra o campo cujo texto mudou de fato (sem deriva kg↔lb de texto intocado).
    const visible = [...fields, 'rpe'] as SetField[];
    const typed: Partial<Record<SetField, string>> = {};
    for (const field of visible) {
      const text = drafts.current[field];
      if (text !== undefined) typed[field] = text;
    }
    const result = overridesFromDrafts(row.set, typed, unit);
    if (!result.ok) {
      setDraftError(
        Object.entries(result.errors)
          .map(([field, message]) => `${FIELD_NAMES[field as SetField]}: ${message}`)
          .join(' · '),
      );
      return;
    }
    setDraftError(null);
    onToggleComplete({ ...pending, ...result.overrides });
  };

  const messages = [
    ...(draftError ? [draftError] : []),
    ...Object.entries(errors ?? {}).map(([field, message]) => `${FIELD_NAMES[field as SetField]}: ${message}`),
  ];

  return (
    <View>
      <View style={[styles.row, row.completed && styles.completed]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tipo da ${where}`}
          accessibilityHint="Toque para alternar o tipo; segure para remover a série"
          onPress={onCycleType}
          onLongPress={onRequestRemove}
          style={styles.colSet}
        >
          <SetBadge label={row.badge} setType={row.set.setType} />
        </Pressable>
        <AppText variant="label" tone="faint" tabular numberOfLines={1} style={styles.colPrev}>
          {formatSetValues(trackingType, row.previous, unit)}
        </AppText>
        {fields.map((field) => (
          <View key={field} style={styles.colField}>
            <FieldCell
              field={field}
              value={row.set[field]}
              unit={unit}
              placeholder={field === 'reps' && row.repsHint ? row.repsHint : formatFieldValue(field, placeholderValue(row.placeholder, field), unit)}
              accessibilityLabel={`${FIELD_NAMES[field]}, ${where}`}
              error={!!errors?.[field]}
              completed={row.completed}
              onCommit={(value) => commit(field, value)}
              onDraftChange={trackDraft(field)}
            />
          </View>
        ))}
        <View style={styles.colRpe}>
          <FieldCell
            field="rpe"
            value={row.set.rpe}
            unit={unit}
            accessibilityLabel={`RPE, ${where}`}
            error={!!errors?.rpe}
            completed={row.completed}
            onCommit={(value) => commit('rpe', value)}
            onDraftChange={trackDraft('rpe')}
          />
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: row.completed }}
          accessibilityLabel={`Concluir ${where}`}
          onPress={pressCheck}
          hitSlop={4}
          style={[styles.check, row.completed && styles.checkDone]}
        >
          <Ionicons name="checkmark" size={18} color={row.completed ? '#FFFFFF' : colors.textMuted} />
        </Pressable>
      </View>
      {messages.length > 0 ? <AppText variant="label" tone="danger" style={styles.error}>{messages.join(' · ')}</AppText> : null}
    </View>
  );
}

export const SET_COLUMNS = { set: 32, field: 58, rpe: 40, check: 36 } as const;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: 4, paddingHorizontal: 4, borderRadius: radii.control },
  completed: { backgroundColor: colors.primarySoft },
  colSet: { width: SET_COLUMNS.set, alignItems: 'center' },
  colPrev: { flex: 1, minWidth: 48 },
  colField: { width: SET_COLUMNS.field },
  colRpe: { width: SET_COLUMNS.rpe },
  check: { width: SET_COLUMNS.check, height: 32, borderRadius: radii.control, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: colors.primary },
  error: { paddingHorizontal: spacing.sm, paddingTop: 2 },
});
