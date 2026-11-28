import { appSchema } from '@/data/powersync/schema';
import { INDEXES, LOCAL_ONLY_TABLES, TABLES, type TableName } from '@/data/sql/schema-def';

const ALL: Record<string, Record<string, string>> = { ...TABLES, ...LOCAL_ONLY_TABLES };

describe('appSchema', () => {
  it('espelha schema-def (tabelas sincronizadas e local-only)', () => {
    const tables = appSchema.tables;
    expect(tables.map((t) => t.name).sort()).toEqual(Object.keys(ALL).sort());
    for (const table of tables) {
      const def = ALL[table.name];
      expect(table.columns.map((c) => c.name).sort()).toEqual(Object.keys(def).sort());
      for (const column of table.columns) {
        // Column.type é `ColumnType | undefined` ('TEXT' | 'INTEGER' | 'REAL').
        expect(column.type?.toLowerCase()).toBe(def[column.name]);
      }
      expect(table.localOnly).toBe(table.name in LOCAL_ONLY_TABLES);
      const expected = INDEXES[table.name as TableName] ?? {};
      expect(table.indexes.map((i) => i.name).sort()).toEqual(Object.keys(expected).sort());
      for (const index of table.indexes) {
        expect(index.columns.map((c) => c.name)).toEqual(expected[index.name]);
        expect(index.columns.every((c) => c.ascending)).toBe(true);
      }
    }
  });

  it('valida (nomes de tabela e coluna aceitos pelo PowerSync)', () => {
    expect(() => appSchema.validate()).not.toThrow();
  });
});
