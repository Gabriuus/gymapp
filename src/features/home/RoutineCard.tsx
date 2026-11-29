import { StyleSheet, View } from 'react-native';
import { AppText, Button, Card, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

export interface RoutineSummary {
  id: string;
  name: string;
  exerciseNames: string[];
  /** Rotina vinculada: o treinador edita; o aluno só usa. */
  coached: boolean;
}

export function RoutineCard({ routine, onStart, onEdit, disabled }: { routine: RoutineSummary; onStart: () => void; onEdit: () => void; disabled: boolean }) {
  return (
    <Card>
      <View style={styles.header}>
        <View style={styles.text}>
          <AppText variant="heading">{routine.name}</AppText>
          <AppText variant="label" tone="muted" numberOfLines={2}>
            {routine.exerciseNames.length > 0 ? routine.exerciseNames.join(', ') : 'Sem exercícios'}
          </AppText>
        </View>
        {routine.coached ? (
          <AppText variant="label" tone="primary">Do treinador</AppText>
        ) : (
          <IconButton icon="create-outline" accessibilityLabel={`Editar ${routine.name}`} onPress={onEdit} color={colors.text} />
        )}
      </View>
      <Button label="Iniciar rotina" icon="play" accessibilityLabel={`Iniciar ${routine.name}`} onPress={onStart} disabled={disabled} fullWidth />
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1, gap: spacing.xs },
});
