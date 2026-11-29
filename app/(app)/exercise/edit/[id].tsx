import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLiveQuery } from '@/data/useLiveQuery';
import { NewExerciseView } from '@/features/exercises/NewExerciseView';
import { EmptyState } from '@/ui/components';
import { colors } from '@/ui/theme';

export default function EditExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const exercise = useLiveQuery((r) => r.exercises.get(id), [id]);
  const role = useLiveQuery((r) => r.profile.role(), []).data;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/exercises'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      {exercise.data === undefined || role === undefined ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : exercise.data === null || (exercise.data.userId === null && role !== 'admin') ? (
        <EmptyState icon="alert-circle-outline" title="Exercício não editável" actionLabel="Voltar" onAction={close} />
      ) : (
        <NewExerciseView key={exercise.data.id} initial={exercise.data} onCancel={close} onCreated={close} />
      )}
    </SafeAreaView>
  );
}
