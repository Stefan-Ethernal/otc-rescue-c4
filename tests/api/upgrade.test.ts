import pg from 'pg';
import { describe, expect, it } from 'vitest';
import type { CaseDto } from '../../shared/contract';
import { Caller, expectError, useServer } from '../support/client';
import { migrate, restoreDatabase, serve, testDatabaseUrl } from '../support/test-server';

/** What people entered, as it was before and after the upgrade. */
const before: Record<string, unknown[]> = {};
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

async function query(sql: string): Promise<unknown[]> {
  const client = new pg.Client({ connectionString: testDatabaseUrl('upgrade') });
  await client.connect();
  try {
    return (await client.query(sql)).rows as unknown[];
  } finally {
    await client.end();
  }
}

async function readTables(): Promise<Record<string, unknown[]>> {
  const tables: Record<string, unknown[]> = {};
  for (const [table, order] of Object.entries(TABLES)) {
    tables[table] = await query(`SELECT * FROM ${table} ORDER BY ${order}`);
  }
  return tables;
}

// The tests follow one another on one database, like the first day with the new version.
useServer('upgrade', 3105, async (purpose, port) => {
  const databaseUrl = await restoreDatabase(purpose, 'tests/fixtures/version-1.0.0.sql');
  Object.assign(before, await readTables());
  migrate(databaseUrl);
  return serve(databaseUrl, port);
});

const caseOf = async (caller: Caller, id: string) =>
  (await caller.get<CaseDto>(`/cases/${id}`)).body;

describe('the database of version 1.0.0', () => {
  it('keeps everything that people entered', async () => {
    const after = await readTables();
    for (const table of Object.keys(TABLES)) {
      expect(before[table]!.length).toBeGreaterThan(0);
      expect(after[table]).toHaveLength(before[table]!.length);
      expect(after[table]).toMatchObject(before[table]!);
    }
  });

  it('is not changed by a second run', async () => {
    const all = async () => [await readTables(), await query('SELECT * FROM _prisma_migrations')];
    const once = await all();
    migrate(testDatabaseUrl('upgrade'));
    expect(await all()).toEqual(once);
  });

  it('gives a settled case one settlement', async () => {
    const nora = await Caller.signIn('nora');
    const settled = await caseOf(nora, 'case-0005');
    expect(settled).toMatchObject({
      status: 'SETTLED',
      approvalsNeeded: 2,
      approvals: [{ by: { id: 'user-noah', name: 'Noah Vance' }, at: '2027-03-10T09:14:00.000Z' }],
      settledAmount: '3000000.00',
    });
    expect(settled.settlements).toEqual([
      {
        amount: '3000000.00',
        reference: `SWIFT 'ü' "4711"\nline 2`,
        at: '2027-03-10T09:15:00.000Z',
        by: { id: 'user-niels', name: 'Niels Aro' },
      },
    ]);
    expect(settled.events).toHaveLength(3);
    const adam = await Caller.signIn('adam');
    for (const c of (await adam.cases('pageSize=100')).items) {
      const isSettled = c.status === 'SETTLED';
      expect(c.settledAmount).toBe(isSettled ? c.amount : '0.00');
      expect(c.settlements).toHaveLength(isSettled ? 1 : 0);
    }
  });

  it('holds waiting cases to the new rule', async () => {
    const [nadia, noah] = [await Caller.signIn('nadia'), await Caller.signIn('noah')];
    const approve = async (caller: Caller, id: string) =>
      (await caller.post<CaseDto>(`/cases/${id}/approve`)).body.status;
    expect(await approve(nadia, 'case-0002')).toBe('PENDING');
    expect(await approve(noah, 'case-0002')).toBe('APPROVED');
    expect(await approve(nadia, 'case-0001')).toBe('APPROVED');
  });

  it('leaves approved cases approved, to be settled in parts', async () => {
    const nora = await Caller.signIn('nora');
    expect(await caseOf(nora, 'case-0003')).toMatchObject({
      status: 'APPROVED',
      approvalsNeeded: 2,
      approvals: [{ by: { name: 'Nadia Berg' } }],
    });
    const part = { amount: '2000000', reference: 'P' };
    const answer = await nora.post('/cases/case-0003/settle', part);
    expect(answer.body).toMatchObject({ status: 'PARTIALLY_SETTLED' });
    expectError(await nora.post('/cases/case-0003/settle', part), 422, 'SETTLEMENT_TOO_LARGE');
    const last = await nora.post('/cases/case-0003/settle', { reference: 'Q' });
    expect(last.body).toMatchObject({ status: 'SETTLED', settledAmount: '2000000.01' });
  });
});
