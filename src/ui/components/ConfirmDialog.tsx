import { Modal, StyleSheet, View } from 'react-native';
import { colors, radii, spacing } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  cancelLabel?: string;
  destructive?: boolean;
  /** Terceira opção (ex.: "Descartar e iniciar novo"). */
  secondaryLabel?: string;
  onSecondary?: () => void;
}

/** Confirmação multiplataforma. `Alert.alert` com botões não funciona no react-native-web. */
export function ConfirmDialog({
  visible, title, message, confirmLabel, onConfirm, onCancel, cancelLabel = 'Cancelar', destructive = false, secondaryLabel, onSecondary,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} accessibilityRole="alert" accessibilityViewIsModal>
          <AppText variant="title">{title}</AppText>
          {message ? <AppText tone="muted">{message}</AppText> : null}
          <View style={styles.actions}>
            <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} onPress={onConfirm} fullWidth />
            {secondaryLabel && onSecondary ? <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} fullWidth /> : null}
            <Button label={cancelLabel} variant="ghost" onPress={onCancel} fullWidth />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.xl, gap: spacing.md },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
