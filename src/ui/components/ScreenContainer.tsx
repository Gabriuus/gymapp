import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, spacing } from '../theme';

export interface ScreenContainerProps {
  children: ReactNode;
  /** Fica acima do conteúdo, fora da rolagem (ex.: barra de ações). */
  header?: ReactNode;
  /** Fica abaixo do conteúdo, fora da rolagem (ex.: botão principal). */
  footer?: ReactNode;
  scroll?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

/** Fundo escuro em tela cheia e uma coluna centralizada de no máximo 720px (web larga). */
export function ScreenContainer({ children, header, footer, scroll = true, contentStyle }: ScreenContainerProps) {
  return (
    <View style={styles.root}>
      <View style={styles.column}>
        {header}
        {scroll ? (
          <ScrollView style={styles.flex} contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.content, contentStyle]}>{children}</View>
        )}
        {footer}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center' },
  column: { flex: 1, width: '100%', maxWidth: 720 },
  flex: { flex: 1 },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl * 3 },
});
