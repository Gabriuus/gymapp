import { PowerSyncDatabase } from '@powersync/react-native';
import { OPSqliteOpenFactory } from '@powersync/op-sqlite';
import type { Schema } from '@powersync/common';

export function openDatabase(schema: Schema, dbFilename = 'treinos.db') {
  return new PowerSyncDatabase({
    schema,
    database: new OPSqliteOpenFactory({ dbFilename }),
  });
}
