import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HistoryListView } from '@/features/history/HistoryListView';
import { useStudent } from '@/features/trainer/StudentDataProvider';
import { AppText, IconButton } from '@/ui/components';
import { colors, spacing } from '@/ui/theme';

export default function StudentHistoryScreen() {
  const router = useRouter();
  const { studentId, name } = useStudent();
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: '/student/[studentId]', params: { studentId } }));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
        <IconButton icon="chevron-back" accessibilityLabel="Voltar" onPress={close} />
        <AppText variant="heading">{`Histórico de ${name}`}</AppText>
      </View>
      <View style={{ flex: 1 }}>
        <HistoryListView onOpen={(id) => router.push({ pathname: '/student/[studentId]/workout/[id]', params: { studentId, id } })} />
      </View>
    </SafeAreaView>
  );
}
