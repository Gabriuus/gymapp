import { PowerSyncDatabase, WASQLiteOpenFactory } from '@powersync/web';
import type { Schema } from '@powersync/common';
import { withBase } from '@/services/base-url';

export function openDatabase(schema: Schema, dbFilename = 'treinos.db') {
  // Os workers ficam em public/@powersync; num subcaminho (GitHub Pages), o caminho leva o prefixo.
  return new PowerSyncDatabase({
    schema,
    database: new WASQLiteOpenFactory({
      dbFilename,
      worker: withBase('/@powersync/worker/WASQLiteDB.umd.js'),
    }),
    sync: { worker: withBase('/@powersync/worker/SharedSyncImplementation.umd.js') },
  });
}
