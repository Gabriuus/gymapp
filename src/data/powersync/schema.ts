import { column, Schema, Table } from '@powersync/common';
import { INDEXES, TABLES, type ColumnType, type TableDef, type TableName } from '../sql/schema-def';

const toColumn = (type: ColumnType) => (type === 'text' ? column.text : type === 'integer' ? column.integer : column.real);

/** Tabela no formato "V2" do PowerSync: colunas por nome e índices como `{ nome: [colunas] }`. */
function toTable(name: TableName, def: TableDef): Table {
  const columns = Object.fromEntries(Object.entries(def).map(([col, type]) => [col, toColumn(type)]));
  return new Table(columns, { indexes: INDEXES[name] ?? {} });
}

/** Schema do PowerSync gerado de `schema-def` (o nome de cada tabela vem da chave do objeto). */
export const appSchema = new Schema(
  Object.fromEntries((Object.keys(TABLES) as TableName[]).map((name) => [name, toTable(name, TABLES[name])])),
);
