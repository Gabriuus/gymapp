import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button } from '@/ui/components';
import { colors, radii, spacing } from '@/ui/theme';
import { SET_TYPE_HELP } from '../set-type-help';
import { SetBadge } from './SetBadge';

export function SetTypeLegendButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="O que significam A, D e F?"
        onPress={() => setOpen(true)}
        hitSlop={8}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <AppText variant="label" tone="primary">O que significam A, D e F?</AppText>
      </Pressable>
      {open ? (
        <Modal transparent animationType="fade" visible onRequestClose={() => setOpen(false)}>
          <View style={styles.backdrop}>
            <View style={styles.sheet} accessibilityViewIsModal>
              <AppText variant="title">Tipos de série</AppText>
              {SET_TYPE_HELP.map((h) => (
                <View key={h.type} style={styles.row}>
                  <SetBadge label={h.badge} setType={h.type} />
                  <View style={styles.text}>
                    <AppText variant="heading">{h.title}</AppText>
                    <AppText tone="muted">{h.description}</AppText>
                  </View>
                </View>
              ))}
              <AppText tone="faint">Toque no número da série para trocar o tipo; segure para remover.</AppText>
              <Button label="Entendi" onPress={() => setOpen(false)} fullWidth />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'center', paddingVertical: spacing.xs },
  pressed: { opacity: 0.7 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  sheet: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.xl, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  text: { flex: 1, gap: 2 },
});
