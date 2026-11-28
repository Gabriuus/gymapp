import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, radii, spacing } from '../theme';
import { AppText } from './AppText';
import type { IconName } from './icon';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
}

const BG: Record<ButtonVariant, string> = {
  primary: colors.primary,
  secondary: colors.surfaceAlt,
  danger: colors.dangerSoft,
  ghost: 'transparent',
};

const FG: Record<ButtonVariant, string> = {
  primary: '#FFFFFF',
  secondary: colors.text,
  danger: colors.danger,
  ghost: colors.primary,
};

export function Button({
  label, onPress, variant = 'primary', size = 'md', icon, disabled = false, loading = false, fullWidth = false, accessibilityLabel,
}: ButtonProps) {
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      // `sm` tem 34pt de altura: estende o toque até ~44pt.
      hitSlop={size === 'sm' ? 6 : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' ? styles.sm : styles.md,
        { backgroundColor: BG[variant] },
        fullWidth && styles.full,
        pressed && !inactive && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={FG[variant]} />
      ) : (
        <View style={styles.content}>
          {icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={FG[variant]} /> : null}
          <AppText variant="label" style={[styles.text, size === 'md' && styles.textMd, { color: FG[variant] }]}>{label}</AppText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
  md: { minHeight: 48, paddingHorizontal: spacing.lg },
  sm: { minHeight: 34, paddingHorizontal: spacing.md },
  full: { alignSelf: 'stretch' },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  text: { fontFamily: fonts.semibold },
  textMd: { fontSize: 15 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.45 },
});
