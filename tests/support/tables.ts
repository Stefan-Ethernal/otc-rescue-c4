import pg from 'pg';
import { testDatabaseUrl } from './test-server';

export type Tables = Record<string, unknown[]>;

const TABLES = {
  team: 'id',
  app_user: 'id',
  session: 'token_hash',
  desk: 'id',
  desk_fee_tier: 'desk_id, up_to',
  client: 'id',
  trade_case: 'number',
  case_event: 'id',
};

export async function query(purpose: string, sql: string): Promise<unknown[]> {
  const client = new pg.Client({ connectionString: testDatabaseUrl(purpose) });
  await client.connect();
  try {
    return (await client.query(sql)).rows as unknown[];
  } finally {
    await client.end();
  }
}

/** Everything that people entered into the test database of this purpose. */
export async function readTables(purpose: string): Promise<Tables> {
  const tables: Tables = {};
  for (const [table, order] of Object.entries(TABLES)) {
    tables[table] = await query(purpose, `SELECT * FROM ${table} ORDER BY ${order}`);
  }
  return tables;
}
