import { useRouter } from 'expo-router';
import { WorkoutHome } from '@/features/home/WorkoutHome';

export default function WorkoutTab() {
  const router = useRouter();
  return (
    <WorkoutHome
      onOpenWorkout={(id) => router.push({ pathname: '/workout/[id]', params: { id } })}
      onNewRoutine={() => router.push('/routine/new')}
      onEditRoutine={(id) => router.push({ pathname: '/routine/[id]', params: { id } })}
    />
  );
}
