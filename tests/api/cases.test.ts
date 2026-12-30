import { beforeEach, describe, expect, it } from 'vitest';
import type { CaseDto } from '../../shared/contract';
import {
  type Answer,
  Caller,
  caseRequest,
  expectError,
  NOW,
  reset,
  useServer,
} from '../support/client';

useServer('cases', 3103);

let nora: Caller,
  niels: Caller,
  nadia: Caller,
  noah: Caller,
  sami: Caller,
  sofia: Caller,
  adam: Caller;
beforeEach(async () => {
  await reset();
  [nora, niels, nadia, noah, sami, sofia, adam] = (await Promise.all(
    ['nora', 'niels', 'nadia', 'noah', 'sami', 'sofia', 'adam'].map((name) => Caller.signIn(name)),
  )) as [Caller, Caller, Caller, Caller, Caller, Caller, Caller];
});

const ISO_NOW = new Date(NOW).toISOString();
const NORA = { id: 'user-nora', name: 'Nora Lind' };
const NADIA = { id: 'user-nadia', name: 'Nadia Berg' };
const statuses = (answers: Answer[]) => answers.map((a) => a.status).sort();
const SMALL = { amount: '100000' };

describe('creating a case', () => {
  it('answers as in the specification', async () => {
    const answer = await nora.create();
    expect(answer.status).toBe(201);
    expect(answer.body).toEqual({
      id: 'case-0001',
      status: 'PENDING',
      teamId: 'team-north',
      clientId: 'client-03',
      clientName: 'Copperfield Assets',
      side: 'BUY',
      asset: 'BTC',
      currency: 'EUR',
      amount: '600000.00',
      deskId: 'desk-quarry',
      deskName: 'Quarry Lane Markets',
      feePct: '0.40',
      feeAmount: '2400.00',
      createdAt: ISO_NOW,
      createdBy: NORA,
      events: [{ type: 'CREATED', at: ISO_NOW, by: NORA, note: null }],
    });
    expect((await niels.get('/cases/case-0001')).body).toEqual(answer.body);
  });

  it('needs an approval only above 500,000.00', async () => {
    expect((await nora.create({ amount: '500000.00' })).body.status).toBe('APPROVED');
    expect((await nora.create({ amount: '500000.01' })).body.status).toBe('PENDING');
  });

  it('checks everything again, in the order of the specification', async () => {
    expectError(await adam.create({ amount: 'x' }), 403, 'FORBIDDEN');
    expectError(
      await nora.create({ clientId: 'unknown', requestId: 'x' }),
      400,
      'VALIDATION_ERROR',
    );
    expectError(await nora.create({ clientId: 'client-06' }), 404, 'NOT_FOUND');
    expectError(await sami.create({ clientId: 'client-06', deskId: 'unknown' }), 404, 'NOT_FOUND');
    expectError(await sami.create({ clientId: 'client-06', amount: '1' }), 422, 'CONSENT_EXPIRED');
    const { details } = expectError(
      await nora.create({ amount: '1', currency: 'GBP' }),
      422,
      'DESK_INELIGIBLE',
    );
    expect(details).toEqual({ reasons: ['AMOUNT_BELOW_MIN', 'CURRENCY_NOT_SUPPORTED'] });
    expect((await nora.cases()).total).toBe(0);
  });

  it('creates nothing when the same person sends it again', async () => {
    const request = caseRequest();
    const first = await nora.post<CaseDto>('/cases', request);
    const again = await nora.post('/cases', {
      ...request,
      requestId: request.requestId.toUpperCase(),
    });
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    // Also when the rules would no longer allow it: the answer is about the case that exists.
    await nora.post(`/cases/${first.body.id}/cancel`);
    const weekend = await Caller.signIn('nora', '2027-03-13T12:00:00Z');
    const late = await weekend.post('/cases', request, '2027-03-13T12:00:00Z');
    expect(late.status).toBe(200);
    expect(late.body).toMatchObject({ id: first.body.id, status: 'CANCELLED' });
    // The same id from someone else is another request.
    expect((await niels.post('/cases', request)).status).toBe(201);
    expect((await nora.cases()).total).toBe(2);
  });

  it('creates one case out of many copies at once', async () => {
    const request = caseRequest();
    const answers = await Promise.all(
      Array.from({ length: 12 }, () => nora.post('/cases', request)),
    );
    expect(statuses(answers)).toEqual([...Array<number>(11).fill(200), 201]);
    expect((await nora.cases()).total).toBe(1);
  });
});

describe('the open limit of a desk', () => {
  // Tidewater takes 3,000,000.00 of open cases in one currency.
  const tidewater = { deskId: 'desk-tidewater', amount: '1000000' };
  const south = { ...tidewater, clientId: 'client-05', currency: 'EUR' };

  it('holds for both teams together and per currency', async () => {
    const [first] = await Promise.all([nora.create(tidewater), nora.create(tidewater)]);
    expect((await sami.create(south)).status).toBe(201);
    const { details } = expectError(
      await nora.create({ ...tidewater, amount: '50000' }),
      422,
      'DESK_INELIGIBLE',
    );
    expect(details).toEqual({ reasons: ['OPEN_LIMIT_REACHED'] });
    expect((await nora.create({ ...tidewater, currency: 'USD' })).status).toBe(201);
    // A pending case counts already, so exactly at the limit it can still be approved.
    expect((await nadia.post(`/cases/${first.body.id}/approve`)).status).toBe(200);
    expect((await nora.post(`/cases/${first.body.id}/settle`, { reference: 'R' })).status).toBe(
      200,
    );
    expect((await nora.create(tidewater)).status).toBe(201);
  });

  it('holds when many ask at the same moment', async () => {
    const answers = await Promise.all(
      Array.from({ length: 30 }, (_, i) => (i % 2 ? nora.create(tidewater) : sami.create(south))),
    );
    expect(statuses(answers)).toEqual([201, 201, 201, ...Array<number>(27).fill(422)]);
  });
});

describe('deciding on a case', () => {
  it('approves, settles and keeps the history', async () => {
    const { id } = (await nora.create()).body;
    expect(
      (await nadia.post(`/cases/${id}/approve`, undefined, '2027-03-10T10:00:00Z')).body,
    ).toMatchObject({
      status: 'APPROVED',
    });
    const settled = await niels.post<CaseDto>(
      `/cases/${id}/settle`,
      { reference: ' REF 1 ' },
      '2027-03-10T11:00:00Z',
    );
    expect(settled.status).toBe(200);
    expect(settled.body.status).toBe('SETTLED');
    expect(settled.body.events).toEqual([
      { type: 'CREATED', at: ISO_NOW, by: NORA, note: null },
      { type: 'APPROVED', at: '2027-03-10T10:00:00.000Z', by: NADIA, note: null },
      {
        type: 'SETTLED',
        at: '2027-03-10T11:00:00.000Z',
        by: { id: 'user-niels', name: 'Niels Aro' },
        note: ' REF 1 ',
      },
    ]);
  });

  it('rejects with a reason', async () => {
    const { id } = (await nora.create()).body;
    for (const body of [
      undefined,
      {},
      { reason: '' },
      { reason: ' \n ' },
      { reason: 'x'.repeat(501) },
      { reason: 'a\0' },
    ]) {
      expectError(await nadia.post(`/cases/${id}/reject`, body), 400, 'VALIDATION_ERROR');
    }
    const answer = await nadia.post<CaseDto>(`/cases/${id}/reject`, { reason: '😀'.repeat(500) });
    expect(answer.body.status).toBe('REJECTED');
    expect(answer.body.events.at(-1)).toMatchObject({ type: 'REJECTED', by: NADIA });
  });

  it('lets nobody decide on their own case, in any state', async () => {
    const { id } = (await nadia.create()).body;
    expectError(await nadia.post(`/cases/${id}/approve`), 403, 'OWN_CASE');
    expectError(await nadia.post(`/cases/${id}/reject`, { reason: 'x' }), 403, 'OWN_CASE');
    expect((await noah.post(`/cases/${id}/approve`)).status).toBe(200);
    expectError(await nadia.post(`/cases/${id}/approve`), 403, 'OWN_CASE');
  });

  it('keeps roles and teams apart', async () => {
    const { id } = (await nora.create()).body;
    expectError(await niels.post('/cases/unknown/approve'), 403, 'FORBIDDEN');
    expectError(await niels.post(`/cases/${id}/reject`, { reason: 'x' }), 403, 'FORBIDDEN');
    for (const action of ['approve', 'reject', 'settle', 'cancel']) {
      expectError(await adam.post(`/cases/${id}/${action}`), 403, 'FORBIDDEN');
      expectError(
        await sofia.post(`/cases/${id}/${action}`, { reason: 'x', reference: 'x' }),
        404,
        'NOT_FOUND',
      );
    }
    expectError(await sami.get(`/cases/${id}`), 404, 'NOT_FOUND');
    expect((await adam.get(`/cases/${id}`)).status).toBe(200);
  });

  it('approves only what could still be done, and leaves the case pending otherwise', async () => {
    const ironwood = { clientId: 'client-02', deskId: 'desk-ironwood' };
    const { id } = (await nora.create(ironwood)).body;
    const late = expectError(
      await nadia.post(`/cases/${id}/approve`, undefined, '2027-03-10T10:00:00Z'),
      422,
      'DESK_INELIGIBLE',
    );
    expect(late.details).toEqual({ reasons: ['PAST_CUTOFF'] });
    const nextDay = await Caller.signIn('nadia', '2027-03-11T01:00:00Z');
    expectError(
      await nextDay.post(`/cases/${id}/approve`, undefined, '2027-03-11T01:00:00Z'),
      422,
      'CONSENT_EXPIRED',
    );
    const found = (await nora.get<CaseDto>(`/cases/${id}`)).body;
    expect(found.status).toBe('PENDING');
    expect(found.events).toHaveLength(1);
  });

  it('lets a trader cancel own cases and an approver any of the team', async () => {
    const first = (await nora.create()).body.id;
    const second = (await nora.create(SMALL)).body.id;
    expectError(await niels.post(`/cases/${first}/cancel`), 403, 'FORBIDDEN');
    expectError(
      await nora.post(`/cases/${first}/cancel`, { reason: ' ' }),
      400,
      'VALIDATION_ERROR',
    );
    expect((await nora.post<CaseDto>(`/cases/${first}/cancel`)).body.events.at(-1)).toMatchObject({
      type: 'CANCELLED',
      note: null,
    });
    const cancelled = await nadia.post<CaseDto>(`/cases/${second}/cancel`, { reason: 'Gone' });
    expect(cancelled.body.events.at(-1)?.note).toBe('Gone');
    expectError(await niels.post(`/cases/${first}/cancel`), 403, 'FORBIDDEN');
  });

  it('knows which step follows which', async () => {
    const attempt = (id: string) =>
      Promise.all([
        nadia.post(`/cases/${id}/approve`),
        nadia.post(`/cases/${id}/reject`, { reason: 'x' }),
        nora.post(`/cases/${id}/settle`, { reference: 'x' }),
        nora.post(`/cases/${id}/cancel`),
      ]);
    const pending = (await nora.create()).body.id;
    expectError(
      await nora.post(`/cases/${pending}/settle`, { reference: 'x' }),
      409,
      'INVALID_STATE',
    );
    const approved = (await nora.create(SMALL)).body.id;
    expectError(await nadia.post(`/cases/${approved}/approve`), 409, 'INVALID_STATE');
    expectError(
      await nadia.post(`/cases/${approved}/reject`, { reason: 'x' }),
      409,
      'INVALID_STATE',
    );

    await nadia.post(`/cases/${pending}/reject`, { reason: 'x' });
    await nora.post(`/cases/${approved}/settle`, { reference: 'x' });
    const cancelled = (await nora.create(SMALL)).body.id;
    await nora.post(`/cases/${cancelled}/cancel`);
    for (const id of [pending, approved, cancelled]) {
      expect(statuses(await attempt(id))).toEqual([409, 409, 409, 409]);
    }
  });

  it('lets only one of two people succeed at the same moment', async () => {
    for (let round = 0; round < 5; round += 1) {
      const { id } = (await nora.create()).body;
      const answers = await Promise.all([
        nadia.post(`/cases/${id}/approve`),
        noah.post(`/cases/${id}/reject`, { reason: 'x' }),
      ]);
      expect(statuses(answers)).toEqual([200, 409]);
      expect((await nora.get<CaseDto>(`/cases/${id}`)).body.events).toHaveLength(2);
    }
  });
});
