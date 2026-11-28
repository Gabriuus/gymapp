import { randomUUID } from 'expo-crypto';
import { appNewId } from '@/services/ids';

describe('appNewId', () => {
  it('delega ao randomUUID do expo-crypto', () => {
    jest.mocked(randomUUID).mockReturnValueOnce('3b241101-e2bb-4255-8caf-4136c566a962');
    expect(appNewId()).toBe('3b241101-e2bb-4255-8caf-4136c566a962');
  });

  it('gera UUIDs v4 distintos', () => {
    const a = appNewId();
    const b = appNewId();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
