import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { colors } from '@/ui/theme';

export default function StudentExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <ExerciseDetailView exerciseId={id} onClose={() => router.back()} />
    </SafeAreaView>
  );
}
