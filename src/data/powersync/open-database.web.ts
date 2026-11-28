import { PowerSyncDatabase, WASQLiteOpenFactory } from '@powersync/web';
import type { Schema } from '@powersync/common';

export function openDatabase(schema: Schema, dbFilename = 'treinos.db') {
  return new PowerSyncDatabase({
    schema,
    database: new WASQLiteOpenFactory({
      dbFilename,
      worker: '/@powersync/worker/WASQLiteDB.umd.js',
    }),
    sync: { worker: '/@powersync/worker/SharedSyncImplementation.umd.js' },
  });
}
