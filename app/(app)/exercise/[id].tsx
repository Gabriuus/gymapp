import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExerciseDetailView } from '@/features/exercises/ExerciseDetailView';
import { colors } from '@/ui/theme';

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const close = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <ExerciseDetailView exerciseId={id} onClose={close} onEdit={(exerciseId) => router.push({ pathname: '/exercise/edit/[id]', params: { id: exerciseId } })} />
    </SafeAreaView>
  );
}
