import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HistoryDetailView } from '@/features/history/HistoryDetailView';
import { colors } from '@/ui/theme';

export default function StudentWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const close = () => router.back();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <HistoryDetailView workoutId={id} onClose={close} onDeleted={close} onRoutineCreated={() => undefined} />
    </SafeAreaView>
  );
}
