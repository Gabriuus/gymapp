import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WorkoutSummaryView } from '@/features/workout/components/WorkoutSummaryView';
import { colors } from '@/ui/theme';

export default function SummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <WorkoutSummaryView workoutId={id} onDone={() => router.replace('/')} />
    </SafeAreaView>
  );
}
