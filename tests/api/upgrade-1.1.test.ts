import { describe, expect, it } from 'vitest';
import type { CaseDto } from '../../shared/contract';
import { Caller, expectError, useServer } from '../support/client';
import { readTables, type Tables } from '../support/tables';
import { migrate, restoreDatabase, serve } from '../support/test-server';

const before: Tables = {};

useServer('upgrade_1_1', 3107, async (purpose, port) => {
  const databaseUrl = await restoreDatabase(purpose, 'tests/fixtures/version-1.1.0.sql');
  Object.assign(before, await readTables(purpose));
  migrate(databaseUrl);
  return serve(databaseUrl, port);
});

describe('the database of version 1.1.0', () => {
  it('keeps everything that people entered', async () => {
    const after = await readTables('upgrade_1_1');
    for (const table of Object.keys(before)) {
      expect(before[table]!.length).toBeGreaterThan(0);
      expect(after[table]).toHaveLength(before[table]!.length);
      expect(after[table]).toMatchObject(before[table]!);
    }
  });

  it('gives every case to the person who created it', async () => {
    const adam = await Caller.signIn('adam');
    const { items } = await adam.cases('pageSize=100');
    expect(items).toHaveLength(14);
    for (const c of items) {
      expect(c.owner).toEqual(c.createdBy);
      expect(c).not.toHaveProperty('handovers');
    }
    const nora = await Caller.signIn('nora');
    const mine = (await nora.cases('mine=true')).items.map((c) => c.id);
    expect(mine).toEqual(['case-0014', 'case-0006', 'case-0004', 'case-0002', 'case-0001']);
  });

  it('lets old cases be handed over, with the approvals they have', async () => {
    const nora = await Caller.signIn('nora');
    const hand = (id: string, userId: string) =>
      nora.post<CaseDto>(`/cases/${id}/handover`, { userId });
    // Nadia approved it in the old version.
    expectError(await hand('case-0002', 'user-nadia'), 422, 'HAS_APPROVED');
    expectError(await hand('case-0003', 'user-noah'), 403, 'FORBIDDEN');
    expectError(await hand('case-0006', 'user-niels'), 409, 'INVALID_STATE');
    expect((await hand('case-0002', 'user-niels')).body.owner.name).toBe('Niels Aro');
    const niels = await Caller.signIn('niels');
    const partial = await niels.post<CaseDto>('/cases/case-0003/handover', { userId: 'user-nora' });
    expect(partial.body).toMatchObject({ status: 'PARTIALLY_SETTLED', settledAmount: '750000.25' });
  });

  it('finds the clients of old cases without accents', async () => {
    const sami = await Caller.signIn('sami');
    expect((await sami.cases('q=cafe%20zoe')).total).toBe(1);
    expect((await sami.cases('q=Muller')).total).toBe(1);
  });
});
