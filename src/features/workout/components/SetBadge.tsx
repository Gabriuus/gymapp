import { StyleSheet, View } from 'react-native';
import type { SetType } from '@/domain/types';
import { AppText } from '@/ui/components';
import { colors, radii } from '@/ui/theme';

const COLORS: Record<SetType, string> = { normal: colors.text, warmup: colors.warmup, drop: '#A78BFA', failure: colors.danger };

/** Número da série (normais) ou A/D/F, na cor do tipo. */
export function SetBadge({ label, setType }: { label: string; setType: SetType }) {
  return (
    <View style={[styles.badge, setType !== 'normal' && styles.special]}>
      <AppText variant="heading" tabular style={{ color: COLORS[setType] }}>{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { minWidth: 28, height: 28, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  special: { backgroundColor: colors.surfaceAlt },
});
