import { beforeEach, describe, expect, it } from 'vitest';
import type { CaseDto } from '../../shared/contract';
import { type Answer, Caller, expectError, NOW, reset, useServer } from '../support/client';

useServer('handover', 3106);

let nora: Caller, niels: Caller, nadia: Caller, noah: Caller, sami: Caller, adam: Caller;
beforeEach(async () => {
  await reset();
  [nora, niels, nadia, noah, sami, adam] = (await Promise.all(
    ['nora', 'niels', 'nadia', 'noah', 'sami', 'adam'].map((name) => Caller.signIn(name)),
  )) as [Caller, Caller, Caller, Caller, Caller, Caller];
});

const at = new Date(NOW).toISOString();
const NORA = { id: 'user-nora', name: 'Nora Lind' };
const NIELS = { id: 'user-niels', name: 'Niels Aro' };
const NADIA = { id: 'user-nadia', name: 'Nadia Berg' };
const NOAH = { id: 'user-noah', name: 'Noah Vance' };
const SMALL = { amount: '100000' };
const LARGE = { amount: '2000000' };

const create = async (caller: Caller, changes: object = {}) =>
  (await caller.create(changes)).body.id;
const act = (caller: Caller, id: string, action: string, body: object = {}) =>
  caller.post<CaseDto>(`/cases/${id}/${action}`, body);
const hand = (caller: Caller, id: string, to: { id: string }, note?: unknown) =>
  act(caller, id, 'handover', { userId: to.id, note });

describe('the own team', () => {
  it('is listed by name, for those who work on cases', async () => {
    const { status, body } = await nora.get('/team');
    expect(status).toBe(200);
    expect(body).toEqual([
      { ...NADIA, role: 'APPROVER' },
      { ...NIELS, role: 'TRADER' },
      { ...NOAH, role: 'APPROVER' },
      { ...NORA, role: 'TRADER' },
    ]);
    expect((await sami.get<{ id: string }[]>('/team')).body.map((p) => p.id)).toEqual([
      'user-sami',
      'user-selma',
      'user-silas',
      'user-sofia',
    ]);
    expectError(await adam.get('/team'), 403, 'FORBIDDEN');
    expectError(await new Caller().get('/team'), 401, 'NOT_SIGNED_IN');
  });
});

describe('handing a case over', () => {
  it('gives the case another owner and tells it in the history', async () => {
    const id = await create(nora);
    const first = await hand(nora, id, NIELS, 'On holiday until Monday');
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ id, status: 'PENDING', owner: NIELS, createdBy: NORA });
    expect(first.body.events).toEqual([
      { type: 'CREATED', at, by: NORA, note: null },
      { type: 'HANDED_OVER', at, by: NORA, note: 'On holiday until Monday' },
    ]);
    // An approver of the team may do it for the owner.
    const second = await hand(noah, id, NADIA);
    expect(second.body.handovers).toEqual([
      { from: NORA, to: NIELS, at, by: NORA, note: 'On holiday until Monday' },
      { from: NIELS, to: NADIA, at, by: NOAH, note: null },
    ]);
    const { events, ...summary } = second.body;
    expect(events).toHaveLength(3);
    expect((await adam.cases()).items).toEqual([summary]);
  });

  it('checks in the order of the contract', async () => {
    const id = await create(nora);
    expectError(await hand(adam, id, NIELS), 403, 'FORBIDDEN');
    for (const body of [
      {},
      { userId: 1 },
      { userId: '' },
      { userId: NIELS.id, note: '' },
      { userId: NIELS.id, note: '  ' },
      { userId: NIELS.id, note: 'x'.repeat(501) },
    ]) {
      expectError(await act(nora, id, 'handover', body), 400, 'VALIDATION_ERROR');
    }
    expectError(await hand(nora, 'case-9999', NIELS), 404, 'NOT_FOUND');
    expectError(await hand(sami, id, { id: 'user-selma' }), 404, 'NOT_FOUND');
    for (const other of ['unknown', 'user-adam', 'user-sami', 'USER-NIELS']) {
      expectError(await hand(niels, id, { id: other }), 404, 'NOT_FOUND');
    }
    expectError(await hand(niels, id, NORA), 403, 'FORBIDDEN');
    expectError(await hand(niels, id, NIELS), 403, 'FORBIDDEN');
    expectError(await hand(nora, id, NORA), 409, 'ALREADY_OWNER');
    await act(nora, id, 'cancel');
    expectError(await hand(niels, id, NORA), 403, 'FORBIDDEN');
    expectError(await hand(nora, id, NORA), 409, 'INVALID_STATE');
    expect((await hand(nora, await create(nora), NIELS, 'x'.repeat(500))).status).toBe(200);
  });

  it('is possible until the case is finished', async () => {
    const approved = await create(nora, SMALL);
    expect((await hand(nora, approved, NIELS)).body.status).toBe('APPROVED');
    await act(niels, approved, 'settle', { amount: '1', reference: 'A' });
    expect((await hand(niels, approved, NORA)).body).toMatchObject({
      status: 'PARTIALLY_SETTLED',
      settledAmount: '1.00',
      owner: NORA,
    });
    await act(nora, approved, 'settle', { reference: 'B' });
    expectError(await hand(nora, approved, NIELS), 409, 'INVALID_STATE');
    const rejected = await create(nora);
    await act(nadia, rejected, 'reject', { reason: 'No' });
    expectError(await hand(nadia, rejected, NIELS), 409, 'INVALID_STATE');
  });

  it('moves what the creator could do', async () => {
    const id = await create(nora);
    await hand(nora, id, NIELS);
    expectError(await act(nora, id, 'cancel'), 403, 'FORBIDDEN');
    expectError(await hand(nora, id, NORA), 403, 'FORBIDDEN');
    expect((await act(niels, id, 'cancel', { reason: 'Over' })).body.status).toBe('CANCELLED');
    // What everybody of the team may do stays with the old owner too.
    const other = await create(nora, SMALL);
    await hand(nora, other, NIELS);
    expect((await act(nora, other, 'settle', { reference: 'R' })).status).toBe(200);
  });

  it('answers a repeated request with the case, whoever owns it', async () => {
    const request = { requestId: '7a1f0f6e-0c53-4d0a-9d3e-0f6f5f1f3a11' };
    const id = await create(nora, request);
    await hand(nora, id, NIELS);
    const again = await nora.create(request);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ id, owner: NIELS });
  });
});

describe('owners and approvals', () => {
  it('nobody decides on a case that they ever owned', async () => {
    const id = await create(noah, LARGE);
    await hand(noah, id, NADIA);
    await hand(nadia, id, NIELS);
    for (const caller of [noah, nadia]) {
      expectError(await act(caller, id, 'approve'), 403, 'OWN_CASE');
      expectError(await act(caller, id, 'reject', { reason: 'No' }), 403, 'OWN_CASE');
    }
    await act(niels, id, 'cancel');
    expectError(await act(nadia, id, 'approve'), 403, 'OWN_CASE');
  });

  it('whoever has approved a case cannot become its owner, also later', async () => {
    const id = await create(nora, LARGE);
    await act(nadia, id, 'approve');
    expectError(await hand(nora, id, NADIA), 422, 'HAS_APPROVED');
    expectError(await hand(nadia, id, NADIA), 422, 'HAS_APPROVED');
    expect((await hand(nadia, id, NIELS)).body.approvals).toHaveLength(1);
    expect((await act(noah, id, 'approve')).body.status).toBe('APPROVED');
    expectError(await hand(niels, id, NOAH), 422, 'HAS_APPROVED');
  });

  it('hold when both happen at the same moment', async () => {
    for (let round = 0; round < 6; round += 1) {
      const id = await create(nora);
      const answers: Answer[] = await Promise.all([
        act(nadia, id, 'approve'),
        hand(nora, id, NADIA),
      ]);
      expect(answers.filter((a) => a.status === 200)).toHaveLength(1);
      const { owner, approvals } = (await nora.get<CaseDto>(`/cases/${id}`)).body;
      expect(owner.id === NADIA.id).toBe(approvals.length === 0);
    }
  });

  it('two handovers by the owner at the same moment do not both count', async () => {
    const id = await create(nora);
    const answers = await Promise.all([hand(nora, id, NIELS), hand(nora, id, NOAH)]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 403]);
  });
});

describe('the own cases', () => {
  it('are what the list and the file are narrowed to', async () => {
    const kept = await create(nora, SMALL);
    const given = await create(nora);
    const got = await create(niels, SMALL);
    await hand(nora, given, NIELS, '=note');
    await hand(niels, got, NORA);
    const mine = async (caller: Caller, query = 'mine=true') =>
      (await caller.cases(query)).items.map((c) => c.id);
    expect(await mine(nora)).toEqual([got, kept]);
    expect(await mine(niels)).toEqual([given]);
    expect(await mine(nora, `mine=true&q=${kept}`)).toEqual([kept]);
    expect(await mine(nora, 'mine=false')).toHaveLength(3);
    expect(await mine(nora, 'mine=')).toHaveLength(3);
    expect(await mine(adam)).toEqual([]);
    expectError(await nora.get('/cases?mine=1'), 400, 'VALIDATION_ERROR');

    const { text } = await niels.get<string>('/cases/export?mine=true');
    const lines = text.trim().split('\r\n');
    expect(lines).toHaveLength(2);
    // `createdBy` stays who created it; the note is that of the last event, as ever.
    expect(lines[1]).toMatch(new RegExp(`^${given},.*,Nora Lind,'=note,0.00$`));
  });
});
