import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from './theme';

export function PlaceholderScreen({ title }: { title: string }) {
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  title: { color: colors.textMuted, fontSize: 16 },
});
