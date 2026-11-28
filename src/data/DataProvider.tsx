import type { AbstractPowerSyncDatabase } from '@powersync/common';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { signOut } from '@/services/auth';
import { env } from '@/services/env';
import { supabase } from '@/services/supabase';
import { colors, spacing } from '@/ui/theme';
import { SupabaseConnector } from './powersync/connector';
import { openDatabase } from './powersync/open-database';
import { powerSyncSqlDb } from './powersync/powersync-sql-db';
import { appSchema } from './powersync/schema';
import { syncLabel, type SyncLabel } from './powersync/sync-label';
import type { Repos } from './repositories/types';
import { createSqlRepos } from './sql';

interface DataState {
  repos: Repos;
  syncLabel: SyncLabel;
  /** Desconecta, apaga os dados locais e encerra a sessão. Se o signOut falhar, reconecta e lança. */
  signOutAndClear: () => Promise<void>;
}

interface Opened {
  db: AbstractPowerSyncDatabase;
  repos: Repos;
  connector: SupabaseConnector;
}

const DataContext = createContext<DataState | null>(null);

const center = { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: spacing.xl } as const;

export function DataProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [opened, setOpened] = useState<Opened | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState<SyncLabel>('offline');

  useEffect(() => {
    let cancelled = false;
    setOpened(null);
    setError(null);
    const database = openDatabase(appSchema);
    const connector = new SupabaseConnector(supabase, env.powersyncUrl);
    (async () => {
      try {
        await database.init();
      } catch (e) {
        console.warn('[data] falha ao abrir o banco local', e);
        if (!cancelled) setError('Não foi possível abrir os dados locais. Recarregue o app.');
        return;
      }
      if (cancelled) return;
      // Offline-first: os repos ficam disponíveis assim que o banco local abre; a conexão segue em paralelo.
      setOpened({ db: database, repos: createSqlRepos({ db: powerSyncSqlDb(database), userId }), connector });
      database.connect(connector).catch((e) => console.warn('[data] falha ao conectar o sync', e));
    })();
    return () => {
      cancelled = true;
      void database.close().catch(() => undefined);
    };
  }, [userId]);

  const db = opened?.db;
  useEffect(() => {
    if (!db) return;
    let active = true;
    const refresh = async () => {
      try {
        const stats = await db.getUploadQueueStats();
        if (!active) return;
        const status = db.currentStatus;
        setLabel(syncLabel({ connected: status.connected, uploading: status.dataFlowStatus?.uploading ?? false }, stats.count));
      } catch {
        // Banco fechando (logout/troca de usuário): ignora.
      }
    };
    void refresh();
    const offStatus = db.registerListener({ statusChanged: () => void refresh() });
    const offData = powerSyncSqlDb(db).onChange(() => void refresh());
    return () => {
      active = false;
      offStatus();
      offData();
    };
  }, [db]);

  const signOutAndClear = useCallback(async () => {
    if (!opened) return;
    await opened.db.disconnectAndClear();
    const result = await signOut();
    // Sessão nula: o guarda desmonta as abas e o efeito acima fecha o banco.
    if (!result.ok) {
      void opened.db.connect(opened.connector).catch(() => undefined);
      throw new Error(result.message);
    }
  }, [opened]);

  const value = useMemo<DataState | null>(
    () => (opened ? { repos: opened.repos, syncLabel: label, signOutAndClear } : null),
    [opened, label, signOutAndClear],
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
