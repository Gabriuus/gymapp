/**
 * UUID estável derivado de uma chave (hash cyrb128, não criptográfico). Serve para linhas que
 * precisam do mesmo id em qualquer aparelho, como a nota fixa por (usuário, exercício): o upload
 * do PowerSync faz upsert por id, então dois aparelhos escrevem a mesma linha em vez de colidir
 * na restrição única do servidor.
 */
export function deterministicUuid(key: string): string {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < key.length; i++) {
    const k = key.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  const words = [h1 ^ h2 ^ h3 ^ h4, h2 ^ h1, h3 ^ h1, h4 ^ h1];
  const hex = words.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
  // Versão 8 (UUID "personalizado") e variante RFC 4122: formato aceito pelo Postgres e pelo PowerSync.
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
