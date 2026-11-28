/**
 * Sair apaga o banco local. Com alterações ainda não enviadas, só prossegue com confirmação
 * explícita (`force`); senão pede confirmação.
 */
export function planSignOut(pendingCount: number, force: boolean): 'proceed' | 'confirm' {
  return force || pendingCount <= 0 ? 'proceed' : 'confirm';
}
