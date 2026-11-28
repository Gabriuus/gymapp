import { StyleSheet, Text, type TextProps } from 'react-native';
import { colors, tabular as tabularStyle, typography } from '../theme';

export type TextVariant = keyof typeof typography;
export type TextTone = 'default' | 'muted' | 'faint' | 'primary' | 'danger' | 'success' | 'warmup';

const TONES: Record<TextTone, string> = {
  default: colors.text,
  muted: colors.textMuted,
  faint: colors.textFaint,
  primary: colors.primary,
  danger: colors.danger,
  success: colors.success,
  warmup: colors.warmup,
};

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  tone?: TextTone;
  /** Números tabulares (timer, tabelas). */
  tabular?: boolean;
  center?: boolean;
}

export function AppText({ variant = 'body', tone = 'default', tabular = false, center = false, style, ...rest }: AppTextProps) {
  return <Text {...rest} style={[typography[variant], { color: TONES[tone] }, tabular && tabularStyle, center && styles.center, style]} />;
}

const styles = StyleSheet.create({ center: { textAlign: 'center' } });
