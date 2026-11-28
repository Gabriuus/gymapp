import { randomUUID } from 'expo-crypto';

/** UUID v4 com gerador criptográfico (nativo no mobile, `crypto.randomUUID` na web). */
export function appNewId(): string {
  return randomUUID();
}
