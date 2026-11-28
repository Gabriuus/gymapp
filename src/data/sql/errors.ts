export function notFound(kind: string, id: string): Error {
  return new Error(`${kind} não encontrado: ${id}`);
}
