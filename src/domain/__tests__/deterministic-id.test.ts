import { deterministicUuid } from '@/domain/deterministic-id';

describe('deterministicUuid', () => {
  it('é estável, tem formato de UUID e muda com a chave', () => {
    const a = deterministicUuid('exercise-note:u1:e1');
    expect(a).toBe(deterministicUuid('exercise-note:u1:e1'));
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(deterministicUuid('exercise-note:u1:e2')).not.toBe(a);
    expect(deterministicUuid('exercise-note:u2:e1')).not.toBe(a);
  });

  it('não repete em muitas chaves parecidas', () => {
    const ids = new Set(Array.from({ length: 5000 }, (_, i) => deterministicUuid(`exercise-note:user:${i}`)));
    expect(ids.size).toBe(5000);
  });
});
