// Carregado antes de cada arquivo de teste (package.json → jest.setupFiles).
// expo-crypto depende de módulo nativo; nos testes, os ids vêm do gerador do domínio.
jest.mock('expo-crypto', () => {
  const { newId } = jest.requireActual('@/domain/id') as typeof import('@/domain/id');
  return { randomUUID: jest.fn(() => newId()) };
});
