import { useRouter } from 'expo-router';
import { HistoryListView } from '@/features/history/HistoryListView';

export default function HistoryTab() {
  const router = useRouter();
  return <HistoryListView onOpen={(id) => router.push({ pathname: '/history/[id]', params: { id } })} />;
}
