import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClientDto, DeskDto, ImportLineError } from '../../shared/contract';
import { Caller, expectError, NOW, reset, useServer } from '../support/client';

useServer('clients', 3102);

let nora: Caller, sami: Caller, nadia: Caller, adam: Caller;
beforeEach(async () => {
  await reset();
  [nora, sami, nadia, adam] = (await Promise.all(
    ['nora', 'sami', 'nadia', 'adam'].map((name) => Caller.signIn(name)),
  )) as [Caller, Caller, Caller, Caller];
});

const seed = JSON.parse(readFileSync('spec/seed.json', 'utf8')) as {
  desks: DeskDto[];
  clients: ClientDto[];
};
const HEADER = 'id,name,jurisdiction,consentExpiresOn,teamId\n';

it('lists the desks as in the seed, by name', async () => {
  const { body } = await nora.get('/desks');
  expect(body).toEqual(seed.desks.toSorted((a, b) => (a.name < b.name ? -1 : 1)));
});

it('lists the clients that the person may see, by name', async () => {
  const names = async (caller: Caller) =>
    (await caller.get<ClientDto[]>('/clients')).body.map((c) => c.id);
  const of = (team: string) => seed.clients.filter((c) => c.teamId === team).map((c) => c.id);
  expect(await names(nora)).toEqual(of('team-north'));
  expect(await names(sami)).toEqual(of('team-south'));
  expect(await names(adam)).toEqual(seed.clients.map((c) => c.id));
});

it('tells whether the consent is valid at the time of the request', async () => {
  const bramble = async (at: string) =>
    (await nora.get<ClientDto[]>('/clients', at)).body.find((c) => c.id === 'client-02');
  expect(await bramble('2027-03-10T10:00:00Z')).toEqual({ ...seed.clients[1], consentValid: true });
  const late = await Caller.signIn('nora', '2027-03-11T00:00:00Z');
  const clients = (await late.get<ClientDto[]>('/clients', '2027-03-11T00:00:00Z')).body;
  expect(clients.find((c) => c.id === 'client-02')?.consentValid).toBe(false);
});

it('names the teams for the user interface', async () => {
  expect((await nora.get('/teams')).body).toEqual([{ id: 'team-north', name: 'North' }]);
  expect((await adam.get('/teams')).body).toHaveLength(2);
});

describe('the import', () => {
  it('is for administrators only, whatever is sent', async () => {
    for (const caller of [nora, nadia]) {
      expectError(await caller.post('/clients/import', 'nonsense'), 403, 'FORBIDDEN');
    }
  });

  it('adds and updates', async () => {
    const file = `${HEADER}client-01,"Alder, Quay",FR,2030-01-01,team-north\nclient-99,Zürich & Söhne,CH,2030-01-01,team-south\n`;
    const answer = await adam.post('/clients/import', file);
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({ created: 1, updated: 1 });
    const { body } = await adam.get<ClientDto[]>('/clients');
    expect(body.find((c) => c.id === 'client-01')).toMatchObject({
      name: 'Alder, Quay',
      jurisdiction: 'FR',
      consentExpiresOn: '2030-01-01',
    });
    expect(body.at(-1)).toMatchObject({ id: 'client-99', name: 'Zürich & Söhne' });
    expect(body).toHaveLength(13);
  });

  it('takes the file of an Excel that separates by semicolons', async () => {
    const file =
      'id;name;jurisdiction;consentExpiresOn;teamId\r\nclient-41;"Zürich Partner; Söhne AG";CH;2028-12-31;team-south\r\n';
    expect((await adam.post('/clients/import', file)).body).toEqual({ created: 1, updated: 0 });
    const { body } = await sami.get<ClientDto[]>('/clients');
    expect(body.at(-1)).toMatchObject({ id: 'client-41', name: 'Zürich Partner; Söhne AG' });
  });

  it('imports nothing when any line is wrong, and names every wrong line', async () => {
    const file = `${HEADER}client-50,Good,DE,2030-01-01,team-north\nclient-01,Moved,DE,2030-01-01,team-south\nclient-51,,DE,2030-01-01,team-north\n`;
    const { details } = expectError(
      await adam.post('/clients/import', file),
      422,
      'IMPORT_INVALID',
    );
    expect((details as { errors: ImportLineError[] }).errors).toEqual([
      { line: 3, message: expect.stringContaining('cannot change teams') as string },
      { line: 4, message: expect.stringContaining('name') as string },
    ]);
    expect((await adam.get<ClientDto[]>('/clients')).body).toHaveLength(12);
  });

  it('notices a file that is not UTF-8', async () => {
    const file = Buffer.from(`${HEADER}client-50,Söhne,DE,2030-01-01,team-north`, 'latin1');
    expectError(await adam.post('/clients/import', file), 422, 'IMPORT_INVALID');
  });

  it('takes 1,000 clients, also twice at once', async () => {
    const lines = Array.from(
      { length: 1000 },
      (_, i) => `new-${i},Client ${i},DE,2030-01-01,team-north`,
    );
    const file = HEADER + lines.join('\r\n');
    const answers = await Promise.all([1, 2].map(() => adam.post('/clients/import', file)));
    expect(answers.map((a) => a.body)).toEqual(
      expect.arrayContaining([
        { created: 1000, updated: 0 },
        { created: 0, updated: 1000 },
      ]),
    );
  });

  it('refuses a file without end', async () => {
    const answer = await adam.post('/clients/import', 'x'.repeat(6 * 1024 * 1024));
    expectError(answer, 400, 'VALIDATION_ERROR');
  });
});

describe('finding a desk', () => {
  const request = {
    clientId: 'client-03',
    side: 'BUY',
    asset: 'BTC',
    currency: 'EUR',
    amount: '600000',
  };

  it('answers as in the specification', async () => {
    const answer = await nora.post('/eligibility', { ...request, unknown: 1 });
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      asOf: new Date(NOW).toISOString(),
      eligible: [
        {
          deskId: 'desk-quarry',
          deskName: 'Quarry Lane Markets',
          feePct: '0.40',
          feeAmount: '2400.00',
        },
        {
          deskId: 'desk-tidewater',
          deskName: 'Tidewater Exchange',
          feePct: '0.45',
          feeAmount: '2700.00',
        },
      ],
      ineligible: [
        {
          deskId: 'desk-ironwood',
          deskName: 'Ironwood Settlement',
          reasons: ['JURISDICTION_OUTSIDE_PERIMETER'],
        },
        { deskId: 'desk-larkspur', deskName: 'Larkspur Trading House', reasons: ['NO_AGREEMENT'] },
        {
          deskId: 'desk-saltmarsh',
          deskName: 'Saltmarsh Brokerage',
          reasons: ['JURISDICTION_OUTSIDE_PERIMETER'],
        },
      ],
    });
  });

  it('checks role, body, client and consent in this order', async () => {
    expectError(await adam.post('/eligibility', '{'), 403, 'FORBIDDEN');
    for (const wrong of [
      { amount: 600000 },
      { amount: '0' },
      { currency: 'eur' },
      { side: 'buy' },
      { asset: 'DOGE' },
      { clientId: undefined },
    ]) {
      const body = { ...request, clientId: 'unknown', ...wrong };
      expectError(await nora.post('/eligibility', body), 400, 'VALIDATION_ERROR');
    }
    for (const clientId of ['unknown', 'client-05']) {
      expectError(await nora.post('/eligibility', { ...request, clientId }), 404, 'NOT_FOUND');
    }
    expectError(
      await sami.post('/eligibility', { ...request, clientId: 'client-06' }),
      422,
      'CONSENT_EXPIRED',
    );
  });
});
