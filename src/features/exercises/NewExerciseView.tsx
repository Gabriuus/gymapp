import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import type { TrackingType } from '@/domain/types';
import { AppText, Button, Chip, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';
import { emptyExerciseForm, validateExerciseForm, type ExerciseFormErrors } from './exercise-form';
import { EQUIPMENT_LABELS, MUSCLE_FILTERS, muscleLabel, TRACKING_LABELS } from './labels';

export interface NewExerciseViewProps {
  onCreated: (exerciseId: string) => void;
  onCancel: () => void;
}

export function NewExerciseView({ onCreated, onCancel }: NewExerciseViewProps) {
  const { repos } = useData();
  const [form, setForm] = useState(emptyExerciseForm);
  const [errors, setErrors] = useState<ExerciseFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const toggleSecondary = (m: string) =>
    setForm((f) => ({ ...f, secondaryMuscles: f.secondaryMuscles.includes(m) ? f.secondaryMuscles.filter((x) => x !== m) : [...f.secondaryMuscles, m] }));

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const found = validateExerciseForm(form, await repos.exercises.list());
      setErrors(found);
      if (Object.keys(found).length > 0) return;
      const created = await repos.exercises.create({
        name: form.name.trim(),
        trackingType: form.trackingType as TrackingType,
        primaryMuscle: form.primaryMuscle as string,
        secondaryMuscles: form.secondaryMuscles.filter((m) => m !== form.primaryMuscle),
        equipment: form.equipment as string,
      });
      onCreated(created.id);
    } catch {
      setFailure('Não foi possível criar o exercício.');
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="close" accessibilityLabel="Cancelar" onPress={onCancel} />
      <AppText variant="heading">Novo exercício</AppText>
    </View>
  );

  return (
    <ScreenContainer header={header} footer={<View style={styles.footer}><Button label="Criar" onPress={() => void create()} loading={busy} fullWidth /></View>}>
      <TextField label="Nome" accessibilityLabel="Nome do exercício" value={form.name} onChangeText={(name) => setForm((f) => ({ ...f, name }))} error={errors.name} />

      <Section title="Tipo" error={errors.trackingType}>
        {(Object.keys(TRACKING_LABELS) as TrackingType[]).map((t) => (
          <Chip key={t} label={TRACKING_LABELS[t]} accessibilityLabel={`Tipo: ${TRACKING_LABELS[t]}`} selected={form.trackingType === t} onPress={() => setForm((f) => ({ ...f, trackingType: t }))} />
        ))}
      </Section>

      <Section title="Músculo principal" error={errors.primaryMuscle}>
        {MUSCLE_FILTERS.map((m) => (
          <Chip key={m} label={muscleLabel(m)} accessibilityLabel={`Músculo principal: ${muscleLabel(m)}`} selected={form.primaryMuscle === m} onPress={() => setForm((f) => ({ ...f, primaryMuscle: m }))} />
        ))}
      </Section>

      <Section title="Músculos secundários (opcional)">
        {MUSCLE_FILTERS.filter((m) => m !== form.primaryMuscle).map((m) => (
          <Chip key={m} label={muscleLabel(m)} accessibilityLabel={`Músculo secundário: ${muscleLabel(m)}`} selected={form.secondaryMuscles.includes(m)} onPress={() => toggleSecondary(m)} />
        ))}
      </Section>

      <Section title="Equipamento" error={errors.equipment}>
        {Object.entries(EQUIPMENT_LABELS).map(([key, label]) => (
          <Chip key={key} label={label} accessibilityLabel={`Equipamento: ${label}`} selected={form.equipment === key} onPress={() => setForm((f) => ({ ...f, equipment: key }))} />
        ))}
      </Section>

      {failure && <AppText tone="danger">{failure}</AppText>}
    </ScreenContainer>
  );
}

function Section({ title, error, children }: { title: string; error?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="caption" tone="muted">{title}</AppText>
      <View style={styles.chips}>{children}</View>
      {error && <AppText tone="danger">{error}</AppText>}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  footer: { padding: spacing.lg },
  section: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
