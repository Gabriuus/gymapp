import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useData } from '@/data/DataContext';
import { useLiveQuery } from '@/data/useLiveQuery';
import type { Exercise, TrackingType } from '@/domain/types';
import { AppText, Button, Chip, IconButton, ScreenContainer, TextField } from '@/ui/components';
import { spacing } from '@/ui/theme';
import { emptyExerciseForm, formFromExercise, validateExerciseForm, type ExerciseFormErrors } from './exercise-form';
import { EQUIPMENT_LABELS, MUSCLE_FILTERS, muscleLabel, TRACKING_LABELS } from './labels';

export interface NewExerciseViewProps {
  onCreated: (exerciseId: string) => void;
  onCancel: () => void;
  /** Com um exercício: modo edição (grava com `exercises.update`). */
  initial?: Exercise;
}

export function NewExerciseView({ onCreated, onCancel, initial }: NewExerciseViewProps) {
  const { repos } = useData();
  const [form, setForm] = useState(() => (initial ? formFromExercise(initial) : emptyExerciseForm()));
  // Com séries registradas, mudar o tipo corromperia o histórico.
  const locked = useLiveQuery(async (r) => (initial ? (await r.stats.completedSets(initial.id)).length > 0 : false), [initial?.id]).data === true;
  const [errors, setErrors] = useState<ExerciseFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  const [catalog, setCatalog] = useState(false);

  const toggleSecondary = (m: string) =>
    setForm((f) => ({ ...f, secondaryMuscles: f.secondaryMuscles.includes(m) ? f.secondaryMuscles.filter((x) => x !== m) : [...f.secondaryMuscles, m] }));

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const found = validateExerciseForm(form, await repos.exercises.list(), { ignoreId: initial?.id });
      setErrors(found);
      if (Object.keys(found).length > 0) return;
      const fields = {
        name: form.name.trim(),
        trackingType: form.trackingType as TrackingType,
        primaryMuscle: form.primaryMuscle as string,
        secondaryMuscles: form.secondaryMuscles.filter((m) => m !== form.primaryMuscle),
        equipment: form.equipment as string,
      };
      if (initial) {
        await repos.exercises.update(initial.id, locked ? { ...fields, trackingType: undefined } : fields);
        onCreated(initial.id);
      } else {
        onCreated((await repos.exercises.create(fields, { catalog })).id);
      }
    } catch {
      setFailure(initial ? 'Não foi possível salvar o exercício.' : 'Não foi possível criar o exercício.');
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <View style={styles.header}>
      <IconButton icon="close" accessibilityLabel="Cancelar" onPress={onCancel} />
      <AppText variant="heading">{initial ? 'Editar exercício' : 'Novo exercício'}</AppText>
    </View>
  );

  return (
    <ScreenContainer header={header} footer={<View style={styles.footer}><Button label={initial ? 'Salvar' : 'Criar'} onPress={() => void create()} loading={busy} fullWidth /></View>}>
      <TextField label="Nome" accessibilityLabel="Nome do exercício" value={form.name} onChangeText={(name) => setForm((f) => ({ ...f, name }))} error={errors.name} />
      {!initial && role === 'admin' ? (
        <Chip label="No catálogo (para todos)" accessibilityLabel="No catálogo (para todos)" selected={catalog} onPress={() => setCatalog((c) => !c)} />
      ) : null}

      <Section title="Tipo" error={errors.trackingType}>
        {(Object.keys(TRACKING_LABELS) as TrackingType[]).map((t) => (
          <Chip key={t} label={TRACKING_LABELS[t]} accessibilityLabel={`Tipo: ${TRACKING_LABELS[t]}`} selected={form.trackingType === t} onPress={() => !locked && setForm((f) => ({ ...f, trackingType: t }))} />
        ))}
        {locked ? <AppText tone="faint">O tipo não pode mudar porque já há séries registradas</AppText> : null}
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
