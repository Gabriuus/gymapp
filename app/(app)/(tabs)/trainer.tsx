import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { TrainerView } from '@/features/trainer/TrainerView';

export default function TrainerTab() {
  const router = useRouter();
  const [token, setToken] = useState(0);
  useFocusEffect(useCallback(() => setToken((t) => t + 1), []));
  return (
    <TrainerView
      refreshToken={token}
      onOpenStudent={(studentId, name) => router.push({ pathname: '/student/[studentId]', params: { studentId, name } })}
    />
  );
}
