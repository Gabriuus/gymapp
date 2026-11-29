/** @jest-environment node */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_ONLY_TABLES, TABLES } from '@/data/sql/schema-def';

const MIGRATIONS = join(__dirname, '../../../../supabase/migrations');
const CONSTRAINT = /^(unique|foreign|check|primary|constraint|exclude)\b/i;

/** Colunas de cada `create table public.X (...)`, ignorando linhas de constraint e comentários. */
function serverColumns(sql: string): Map<string, Set<string>> {
  const tables = new Map<string, Set<string>>();
  const re = /create table public\.(\w+)\s*\(([\s\S]*?)\n\);/gi;
  for (const [, name, body] of sql.matchAll(re)) {
    const cols = new Set<string>();
    for (const raw of body.split('\n')) {
      const line = raw.replace(/--.*$/, '').trim();
      if (!line || CONSTRAINT.test(line)) continue;
      const m = /^"?(\w+)"?\s+\w/.exec(line);
      if (m) cols.add(m[1]);
    }
    tables.set(name, cols);
  }
  for (const [, name, col] of sql.matchAll(/alter table public\.(\w+) add column (?:if not exists )?"?(\w+)"?/gi)) {
    tables.get(name)?.add(col);
  }
  return tables;
}

describe('schema-def x migration do Supabase', () => {
  const sql = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort().map((f) => readFileSync(join(MIGRATIONS, f), 'utf8')).join('\n');
  const server = serverColumns(sql);

  it('o parser encontra as tabelas e ignora constraints', () => {
    expect(server.get('routines')).toEqual(new Set(['id', 'user_id', 'name', 'notes', 'position', 'created_at', 'updated_at', 'coach_id']));
  });

  it.each(Object.keys(TABLES))('toda coluna local de %s existe no servidor', (table) => {
    const cols = server.get(table);
    expect(cols).toBeDefined();
    const local = Object.keys(TABLES[table as keyof typeof TABLES]);
    expect(local.filter((c) => !cols!.has(c))).toEqual([]);
  });

  it('tabelas local-only não existem no servidor (nunca sincronizam)', () => {
    for (const table of Object.keys(LOCAL_ONLY_TABLES)) expect(server.has(table)).toBe(false);
  });
});
