import { syncLabel } from '@/data/powersync/sync-label';

describe('syncLabel', () => {
  it('offline sem conexão', () => {
    expect(syncLabel({ connected: false, uploading: false }, 0)).toBe('offline');
    expect(syncLabel({ connected: false, uploading: false }, 3)).toBe('offline');
  });
  it('pendente com fila ou upload', () => {
    expect(syncLabel({ connected: true, uploading: false }, 2)).toBe('pendente');
    expect(syncLabel({ connected: true, uploading: true }, 0)).toBe('pendente');
  });
  it('sincronizado sem pendências', () => {
    expect(syncLabel({ connected: true, uploading: false }, 0)).toBe('sincronizado');
  });
});
