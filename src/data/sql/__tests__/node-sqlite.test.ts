/** @jest-environment node */
import { LOCAL_ONLY_TABLES, TABLES } from '@/data/sql/schema-def';
import { createNodeSqliteDb } from '@/data/sql/testing/node-sqlite';

const tick = () => new Promise((r) => setTimeout(r, 10));

describe('createNodeSqliteDb', () => {
  it('cria todas as tabelas do schema', async () => {
    const db = createNodeSqliteDb();
    const rows = await db.getAll<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    expect(rows.map((r) => r.name)).toEqual([...Object.keys(TABLES), ...Object.keys(LOCAL_ONLY_TABLES)].sort());
  });

  it('executa, consulta e devolve objetos simples', async () => {
    const db = createNodeSqliteDb();
    await db.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', ['r1', 'u', 'Push', '', 0]);
    expect(await db.getOptional('SELECT id, name FROM routines WHERE id = ?', ['r1'])).toEqual({ id: 'r1', name: 'Push' });
    expect(await db.getOptional('SELECT id FROM routines WHERE id = ?', ['x'])).toBeNull();
  });

  it('faz rollback quando a transação falha', async () => {
    const db = createNodeSqliteDb();
    await expect(
      db.writeTransaction(async (tx) => {
        await tx.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', ['r1', 'u', 'Push', '', 0]);
        throw new Error('falhou');
      }),
    ).rejects.toThrow('falhou');
    expect(await db.getAll('SELECT id FROM routines')).toEqual([]);
  });

  it('notifica depois de escritas e para após cancelar', async () => {
    const db = createNodeSqliteDb();
    let calls = 0;
    const off = db.onChange(() => calls++);
    await db.execute('INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)', ['r1', 'u', 'A', '', 0]);
    await tick();
    expect(calls).toBe(1);
    await db.writeTransaction(async (tx) => {
      await tx.execute('UPDATE routines SET name = ? WHERE id = ?', ['B', 'r1']);
      await tx.execute('UPDATE routines SET name = ? WHERE id = ?', ['C', 'r1']);
    });
    await tick();
    expect(calls).toBe(2);
    await db.getAll('SELECT * FROM routines');
    await tick();
    expect(calls).toBe(2);
    off();
    await db.execute('DELETE FROM routines');
    await tick();
    expect(calls).toBe(2);
  });

  describe('serializa escritas como o PowerSync', () => {
    const insert = 'INSERT INTO routines (id, user_id, name, notes, position) VALUES (?, ?, ?, ?, ?)';

    /** Abre uma transação que só termina quando `release` é chamada. */
    function pendingTransaction(db: ReturnType<typeof createNodeSqliteDb>, fail: boolean) {
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let started!: () => void;
      const inside = new Promise<void>((r) => (started = r));
      const done = db.writeTransaction(async (tx) => {
        await tx.execute(insert, ['tx', 'u', 'Tx', '', 0]);
        started();
        await gate;
        if (fail) throw new Error('rollback');
      });
      return { release, inside, done };
    }

    it('execute fora da transação espera a transação pendente e sobrevive ao rollback dela', async () => {
      const db = createNodeSqliteDb();
      const order: string[] = [];
      const t = pendingTransaction(db, true);
      await t.inside;
      const outside = db.execute(insert, ['fora', 'u', 'Fora', '', 1]).then(() => order.push('execute'));
      const settled = t.done.catch(() => order.push('transação'));
      await tick();
      expect(order).toEqual([]);
      t.release();
      await Promise.all([outside, settled]);
      expect(order).toEqual(['transação', 'execute']);
      expect(await db.getAll('SELECT id FROM routines')).toEqual([{ id: 'fora' }]);
    });

    it('leitura durante transação pendente não vê linhas não confirmadas', async () => {
      const db = createNodeSqliteDb();
      const t = pendingTransaction(db, true);
      await t.inside;
      const read = db.getAll('SELECT id FROM routines');
      t.release();
      await expect(t.done).rejects.toThrow('rollback');
      expect(await read).toEqual([]);
    });

    it('com logWrites registra só as escritas', async () => {
      const db = createNodeSqliteDb({ logWrites: true });
      await db.execute(insert, ['r1', 'u', 'A', '', 0]);
      await db.getAll('SELECT * FROM routines');
      await db.writeTransaction(async (tx) => {
        await tx.getOptional('SELECT id FROM routines WHERE id = ?', ['r1']);
        await tx.execute('UPDATE routines SET name = ? WHERE id = ?', ['B', 'r1']);
      });
      expect(db.writes).toEqual([insert, 'UPDATE routines SET name = ? WHERE id = ?']);
      expect(createNodeSqliteDb().writes).toEqual([]);
    });
  });
});
