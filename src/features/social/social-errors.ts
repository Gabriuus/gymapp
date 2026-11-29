import { onlineErrorMessage } from '@/services/online-api';

export function followErrorMessage(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code === 'P0002') return 'Usuário não encontrado.';
  if (code === '23505') return 'Você já segue ou já pediu para seguir essa pessoa.';
  if (code === '22023') return 'Você não pode seguir a si mesmo.';
  return onlineErrorMessage(e);
}
