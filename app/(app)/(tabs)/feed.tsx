import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FeedView } from '@/features/social/FeedView';

export default function FeedTab() {
  const router = useRouter();
  const [token, setToken] = useState(0);
  useFocusEffect(useCallback(() => setToken((t) => t + 1), []));
  return (
    <FeedView
      refreshToken={token}
      onOpenWorkout={(id, author) => router.push({ pathname: '/social/workout/[id]', params: { id, author } })}
      onOpenPeople={() => router.push('/social/people')}
      onOpenPerson={(id) => router.push({ pathname: '/social/person/[id]', params: { id } })}
    />
  );
}
