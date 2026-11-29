import { Pressable, StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { historyDateLabel } from '@/features/history/history-data';
import { AppText, Button, Card, EmptyState, IconButton, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { loadStudentHome } from './student-home';
import { useStudent } from './StudentDataProvider';

export interface StudentViewProps {
  onClose: () => void;
  onOpenHistory: () => void;
  onOpenExercise: (exerciseId: string) => void;
  onEditRoutine: (routineId: string) => void;
  onNewRoutine: () => void;
}

export function StudentView({ onClose, onOpenHistory, onOpenExercise, onEditRoutine, onNewRoutine }: StudentViewProps) {
  const { name, coachId, reload } = useStudent();
  const home = useLiveQuery((r) => loadStudentHome(r, coachId), [coachId]).data;

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>{name}</AppText>
      <IconButton icon="refresh" accessibilityLabel="Atualizar" onPress={reload} />
    </View>
  );

  return (
    <ScreenContainer header={header}>
      <View style={styles.sectionHeader}>
        <AppText variant="caption" tone="muted" style={styles.flex}>Rotinas</AppText>
        <Button label="Nova rotina" icon="add" variant="ghost" size="sm" onPress={onNewRoutine} />
      </View>
      {home && home.routines.length === 0 ? <EmptyState icon="clipboard-outline" title="Nenhuma rotina" message="Crie uma rotina para o aluno usar." /> : null}
      {home?.routines.map((r) => (
        <Card key={r.id}>
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="heading">{r.name}</AppText>
              <AppText variant="label" tone="muted" numberOfLines={2}>{r.exerciseNames.length > 0 ? r.exerciseNames.join(', ') : 'Sem exercícios'}</AppText>
              <AppText variant="label" tone={r.mine ? 'primary' : 'faint'}>{r.mine ? 'Criada por você' : 'Do aluno'}</AppText>
            </View>
            {r.mine ? <IconButton icon="create-outline" accessibilityLabel={`Editar ${r.name}`} onPress={() => onEditRoutine(r.id)} color={colors.text} /> : null}
          </View>
        </Card>
      ))}

      <AppText variant="caption" tone="muted">Treinos</AppText>
      <Card>
        <AppText variant="heading">{home ? `${home.workoutCount} treinos finalizados` : ' '}</AppText>
        {home?.lastWorkoutAt ? <AppText tone="muted">{`Último: ${historyDateLabel(home.lastWorkoutAt)}`}</AppText> : null}
        <Button label="Ver histórico" variant="secondary" icon="time-outline" onPress={onOpenHistory} />
      </Card>

      <AppText variant="caption" tone="muted">Exercícios treinados</AppText>
      {home && home.trained.length === 0 ? <AppText tone="muted">Nenhuma série concluída ainda.</AppText> : null}
      {home?.trained.map((e) => (
        <Pressable key={e.id} accessibilityRole="button" accessibilityLabel={`Abrir ${e.name}`} onPress={() => onOpenExercise(e.id)}>
          <Card>
            <AppText variant="heading">{e.name}</AppText>
            <AppText tone="muted">{`${e.sessions} ${e.sessions === 1 ? 'sessão' : 'sessões'} · último ${historyDateLabel(e.lastAt)}`}</AppText>
          </Card>
        </Pressable>
      ))}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1, gap: 2 },
});
