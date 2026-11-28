import { moveItem, normalizeSupersets, toggleSupersetWithNext } from '@/features/supersets';

const items = (...groups: (number | null)[]) => groups.map((g, i) => ({ id: String.fromCharCode(97 + i), supersetGroup: g }));
const groupsOf = (list: { supersetGroup: number | null }[]) => list.map((x) => x.supersetGroup);

describe('normalizeSupersets', () => {
  it('mantém grupos contíguos e renumera na ordem', () => {
    expect(groupsOf(normalizeSupersets(items(5, 5, null, 3, 3)))).toEqual([1, 1, null, 2, 2]);
  });

  it('desfaz grupo com um membro só', () => {
    expect(groupsOf(normalizeSupersets(items(1, null, 2, 2)))).toEqual([null, null, 1, 1]);
  });

  it('o mesmo número separado por outro item vira grupos distintos', () => {
    expect(groupsOf(normalizeSupersets(items(1, 1, null, 1, 1)))).toEqual([1, 1, null, 2, 2]);
  });

  it('não altera a entrada', () => {
    const input = items(4, 4);
    normalizeSupersets(input);
    expect(groupsOf(input)).toEqual([4, 4]);
  });
});

describe('toggleSupersetWithNext', () => {
  it('liga dois itens soltos', () => {
    expect(groupsOf(toggleSupersetWithNext(items(null, null, null), 'a'))).toEqual([1, 1, null]);
  });

  it('o próximo entra no grupo do atual, e o grupo inteiro do próximo vem junto', () => {
    expect(groupsOf(toggleSupersetWithNext(items(1, 1, null), 'b'))).toEqual([1, 1, 1]);
    expect(groupsOf(toggleSupersetWithNext(items(null, 1, 1), 'a'))).toEqual([1, 1, 1]);
  });

  it('separa no ponto pedido', () => {
    expect(groupsOf(toggleSupersetWithNext(items(1, 1, 1), 'b'))).toEqual([1, 1, null]);
    expect(groupsOf(toggleSupersetWithNext(items(1, 1, 1), 'a'))).toEqual([null, 1, 1]);
  });

  it('último item ou id desconhecido não muda nada', () => {
    expect(groupsOf(toggleSupersetWithNext(items(null, null), 'b'))).toEqual([null, null]);
    expect(groupsOf(toggleSupersetWithNext(items(1, 1), 'x'))).toEqual([1, 1]);
  });
});

describe('moveItem', () => {
  it('troca com o vizinho e respeita os limites', () => {
    expect(moveItem(['a', 'b', 'c'], 2, -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 0, 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
  });
});
