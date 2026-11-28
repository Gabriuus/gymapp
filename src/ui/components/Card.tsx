import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radii, spacing } from '../theme';

export interface CardProps {
  children: ReactNode;
  /** Barra colorida à esquerda (ex.: supersérie). */
  accentColor?: string;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, accentColor, style }: CardProps) {
  return <View style={[styles.card, accentColor ? { borderLeftWidth: 3, borderLeftColor: accentColor } : null, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: spacing.lg, gap: spacing.md, overflow: 'hidden' },
});
