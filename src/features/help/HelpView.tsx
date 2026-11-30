import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Card, IconButton, ScreenContainer } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';
import { HELP_SECTIONS } from './help-content';

/** Spec §16.3: guia do app, com seções que abrem e fecham. */
export function HelpView({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const header = (
    <View style={styles.header}>
      <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={onClose} />
      <AppText variant="heading" style={styles.flex}>Ajuda</AppText>
    </View>
  );

  return (
    <ScreenContainer header={header}>
      {HELP_SECTIONS.map((section) => {
        const expanded = open.has(section.id);
        return (
          <Card key={section.id}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => toggle(section.id)}
              style={styles.titleRow}
            >
              <AppText variant="heading" style={styles.flex}>{section.title}</AppText>
              <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
            </Pressable>
            {expanded ? section.items.map((item) => <AppText key={item} tone="muted">{`• ${item}`}</AppText>) : null}
          </Card>
        );
      })}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
