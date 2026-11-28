import { column, Schema, Table } from '@powersync/common';
import {
  INDEXES, LOCAL_ONLY_TABLES, TABLES,
  type ColumnType, type LocalTableName, type TableDef, type TableName,
} from '../sql/schema-def';

const toColumn = (type: ColumnType) => (type === 'text' ? column.text : type === 'integer' ? column.integer : column.real);

const columnsOf = (def: TableDef) => Object.fromEntries(Object.entries(def).map(([col, type]) => [col, toColumn(type)]));

/** Tabela no formato "V2" do PowerSync: colunas por nome e índices como `{ nome: [colunas] }`. */
function toTable(name: TableName, def: TableDef): Table {
  return new Table(columnsOf(def), { indexes: INDEXES[name] ?? {} });
}

/** Tabela só local: o PowerSync não a envia nem a recebe. */
function toLocalTable(def: TableDef): Table {
  return new Table(columnsOf(def), { localOnly: true });
}

/** Schema do PowerSync gerado de `schema-def` (o nome de cada tabela vem da chave do objeto). */
export const appSchema = new Schema({
  ...Object.fromEntries((Object.keys(TABLES) as TableName[]).map((name) => [name, toTable(name, TABLES[name])])),
  ...Object.fromEntries(
    (Object.keys(LOCAL_ONLY_TABLES) as LocalTableName[]).map((name) => [name, toLocalTable(LOCAL_ONLY_TABLES[name])]),
  ),
});
