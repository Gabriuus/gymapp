import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { colors, spacing } from '@/ui/theme';
import { openSyncedData, type SignOutResult, type SyncedData, type SyncLabel } from './powersync/synced-data';
import type { Repos } from './repositories/types';

interface DataState {
  repos: Repos;
  syncLabel: SyncLabel;
  /** Última mensagem de erro do sync (download/upload), ou null. */
  syncError: string | null;
  /** Ver `SyncedData.signOutAndClear`: sem `force`, devolve `pending` se há alterações não enviadas. */
  signOutAndClear: (opts?: { force?: boolean }) => Promise<SignOutResult>;
}

const DataContext = createContext<DataState | null>(null);

const center = { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.xl } as const;

/** Use com `key={userId}`: cada usuário tem o próprio banco, e trocar de usuário remonta tudo. */
export function DataProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [data, setData] = useState<SyncedData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState<SyncLabel>('offline');
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let opened: SyncedData | null = null;
    openSyncedData(userId).then(
      (d) => {
        if (cancelled) {
          void d.close().catch(() => undefined);
          return;
        }
        opened = d;
        setData(d);
      },
      (e) => {
        console.warn('[data] falha ao abrir o banco local', e);
        if (!cancelled) setError('Não foi possível abrir os dados locais. Recarregue o app.');
      },
    );
    return () => {
      cancelled = true;
      if (opened) void opened.close().catch(() => undefined);
    };
  }, [userId]);

  useEffect(() => data?.subscribeLabel(setLabel), [data]);
  useEffect(() => data?.subscribeSyncError(setSyncError), [data]);

  const value = useMemo<DataState | null>(
    () => (data ? { repos: data.repos, syncLabel: label, syncError, signOutAndClear: data.signOutAndClear } : null),
    [data, label, syncError],
  );

  if (error) {
    return (
      <View style={center}>
        <Text style={{ color: colors.danger, textAlign: 'center' }}>{error}</Text>
      </View>
    );
  }
  if (!value) {
    return (
      <View style={center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataState {
  const value = useContext(DataContext);
  if (!value) throw new Error('useData fora de DataProvider');
  return value;
}
