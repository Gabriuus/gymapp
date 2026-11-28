import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActiveWorkoutView } from '@/features/workout/components/ActiveWorkoutView';
import { colors } from '@/ui/theme';

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <ActiveWorkoutView
        workoutId={id}
        onFinished={(workoutId) => router.replace({ pathname: '/summary/[id]', params: { id: workoutId } })}
        onDiscarded={() => router.replace('/')}
        onMinimize={leave}
      />
    </SafeAreaView>
  );
}
