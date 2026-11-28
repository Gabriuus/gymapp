export type SyncLabel = 'offline' | 'pendente' | 'sincronizado';

/** Recorte do `SyncStatus` do PowerSync: `connected` e `dataFlowStatus.uploading`. */
export interface SyncSnapshot {
  connected: boolean;
  uploading: boolean;
}

export function syncLabel(status: SyncSnapshot, pendingUploads: number): SyncLabel {
  if (!status.connected) return 'offline';
  if (status.uploading || pendingUploads > 0) return 'pendente';
  return 'sincronizado';
}
