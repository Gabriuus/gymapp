import { StyleSheet, View } from 'react-native';
import { useLiveQuery } from '@/data/useLiveQuery';
import { AppText, Button, Card } from '@/ui/components';
import { spacing } from '@/ui/theme';

export function AdminCard({ onInvites, onSuggestions }: { onInvites: () => void; onSuggestions: () => void }) {
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  if (role !== 'admin') return null;
  return (
    <Card>
      <AppText variant="caption" tone="muted">Admin</AppText>
      <View style={styles.row}>
        <Button label="Convites" variant="secondary" icon="mail-outline" onPress={onInvites} />
        <Button label="Sugestões" variant="secondary" icon="bulb-outline" onPress={onSuggestions} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
