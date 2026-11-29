import { useRouter } from 'expo-router';
import { ExerciseLibraryView } from '@/features/exercises/ExerciseLibraryView';

export default function ExercisesTab() {
  const router = useRouter();
  return (
    <ExerciseLibraryView
      onOpen={(id) => router.push({ pathname: '/exercise/[id]', params: { id } })}
      onCreate={() => router.push('/exercise/new')}
    />
  );
}
