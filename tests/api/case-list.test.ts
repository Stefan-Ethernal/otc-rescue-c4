import { beforeEach, describe, expect, it } from 'vitest';
import type { CaseDto } from '../../shared/contract';
import { Caller, expectError, NOW, reset, useServer } from '../support/client';

useServer('case_list', 3104);

let nora: Caller, sami: Caller, adam: Caller;
beforeEach(async () => {
  await reset();
  [nora, sami, adam] = (await Promise.all(
    ['nora', 'sami', 'adam'].map((name) => Caller.signIn(name)),
  )) as [Caller, Caller, Caller];
});

const ISO_NOW = new Date(NOW).toISOString();
const SMALL = { amount: '100000' };

describe('the list', () => {
  it('comes newest first, in pages', async () => {
    const times = [
      '2027-03-10T09:00:00Z',
      '2027-03-10T11:00:00Z',
      '2027-03-10T11:00:00Z',
      '2027-03-10T10:00:00Z',
    ];
    for (const at of times) await nora.create(SMALL, at);
    const page = await nora.cases('pageSize=3');
    expect(page).toMatchObject({ total: 4, page: 1, pageSize: 3 });
    expect(page.items.map((c) => c.id)).toEqual(['case-0003', 'case-0002', 'case-0004']);
    expect(page.items[0]).not.toHaveProperty('events');
    expect((await nora.cases('pageSize=3&page=2')).items.map((c) => c.id)).toEqual(['case-0001']);
    expect(await nora.cases('page=99999999999999999999')).toMatchObject({ items: [], total: 4 });
    expect(await nora.cases()).toMatchObject({ page: 1, pageSize: 20 });
  });

  it('is narrowed by status, desk and text', async () => {
    await adam.post(
      '/clients/import',
      'id,name,jurisdiction,consentExpiresOn,teamId\nx-1,100%_Österreich\\,DE,2030-01-01,team-north',
    );
    await nora.create();
    await nora.create(SMALL);
    await nora.create({ clientId: 'x-1', deskId: 'desk-tidewater' });
    await sami.create({ clientId: 'client-11', deskId: 'desk-ironwood' });
    const ids = async (query: string, caller = nora) =>
      (await caller.cases(query)).items.map((c) => c.id);

    expect(await ids('status=PENDING')).toEqual(['case-0003', 'case-0001']);
    expect(await ids('status=PENDING&deskId=desk-quarry')).toEqual(['case-0001']);
    expect(await ids('deskId=unknown')).toEqual([]);
    expect(await ids('status=&deskId=&q=&page=&pageSize=')).toHaveLength(3);
    expect(await ids('q=CASE-0002')).toEqual(['case-0002']);
    expect(await ids('q=copperFIELD')).toEqual(['case-0002', 'case-0001']);
    expect(await ids(`q=${encodeURIComponent('öSTER')}`)).toEqual(['case-0003']);
    for (const q of ['%', '_', '\\', '0%_']) {
      expect(await ids(`q=${encodeURIComponent(q)}`)).toEqual(['case-0003']);
    }
    expect(await ids('q=client-03')).toEqual([]);
    expect(await ids('q=kestrel')).toEqual([]);
    expect(await ids('', sami)).toEqual(['case-0004']);
    expect(await ids('', adam)).toHaveLength(4);
  });

  it('finds names without their accents, and with them', async () => {
    await adam.post(
      '/clients/import',
      'id,name,jurisdiction,consentExpiresOn,teamId\nx-1,Café Zoë Holding,DE,2030-01-01,team-north\nx-2,Müller & Söhne,DE,2030-01-01,team-north\nx-3,Straße Ørsted,DE,2030-01-01,team-north\nx-4,Müller South,DE,2030-01-01,team-south',
    );
    for (const clientId of ['x-1', 'x-2', 'x-3']) await nora.create({ ...SMALL, clientId });
    const found = async (text: string) => {
      const q = `q=${encodeURIComponent(text)}`;
      const ids = (await nora.cases(q)).items.map((c) => c.clientId);
      const file = (await nora.get<string>(`/cases/export?${q}`)).text;
      expect(file.trim().split('\r\n')).toHaveLength(ids.length + 1);
      return ids;
    };
    for (const text of ['cafe zoe', 'CAFÉ ZOË', 'Cafe\u0301 zoe']) {
      expect(await found(text)).toEqual(['x-1']);
    }
    for (const text of ['Muller', 'müller', 'sohne']) expect(await found(text)).toEqual(['x-2']);
    for (const text of ['STRASSE', 'straße', 'orsted']) expect(await found(text)).toEqual(['x-3']);
    for (const text of ['cafe  zoe', '\u0301', '%']) expect(await found(text)).toEqual([]);
  });

  it('shows approvals and settlements, and finds what is settled in part', async () => {
    const nadia = await Caller.signIn('nadia');
    const large = (await nora.create({ amount: '2000000' })).body.id;
    const small = (await nora.create(SMALL)).body.id;
    await nadia.post(`/cases/${large}/approve`);
    await nora.post(`/cases/${small}/settle`, { amount: '1', reference: 'A' });
    await nora.post(`/cases/${small}/settle`, { amount: '2.50', reference: 'B' });

    const { items } = await nora.cases();
    for (const item of items) {
      const { events, ...summary } = (await nora.get<CaseDto>(`/cases/${item.id}`)).body;
      expect(events).toHaveLength(item.id === large ? 2 : 3);
      expect(item).toEqual(summary);
    }
    expect(items[0]).toMatchObject({ id: small, settledAmount: '3.50', approvalsNeeded: 0 });
    expect(items[1]).toMatchObject({ approvals: [{ by: { name: 'Nadia Berg' } }] });

    const partial = 'status=PARTIALLY_SETTLED';
    expect((await nora.cases(partial)).items.map((c) => c.id)).toEqual([small]);
    const { text } = await nora.get<string>(`/cases/export?${partial}`);
    expect(text.split('\r\n')[1]).toBe(
      `${small},${ISO_NOW},PARTIALLY_SETTLED,Copperfield Assets,BUY,BTC,EUR,100000.00,Quarry Lane Markets,0.50,500.00,Nora Lind,B,3.50`,
    );
  });

  it('refuses a query that is not valid', async () => {
    for (const query of [
      'status=pending',
      'page=0',
      'page=x',
      'page=-1',
      'page=1.5',
      'pageSize=101',
      'pageSize=0',
      'q=%00',
      'status=PENDING&status=SETTLED',
    ]) {
      expectError(await nora.get(`/cases?${query}`), 400, 'VALIDATION_ERROR');
    }
    expectError(await nora.get('/cases/export?status=x'), 400, 'VALIDATION_ERROR');
  });
});

describe('the export', () => {
  const HEADER =
    'id,createdAt,status,client,side,asset,currency,amount,desk,feePct,feeAmount,createdBy,note,settledAmount';

  it('holds the whole list as it is narrowed', async () => {
    for (let i = 0; i < 25; i += 1) await nora.create(SMALL);
    await sami.create({ clientId: 'client-11', deskId: 'desk-ironwood' });
    const all = await nora.get<string>('/cases/export');
    expect(all.headers.get('content-type')).toMatch(/^text\/csv/);
    const lines = all.text.split('\r\n');
    expect(lines).toHaveLength(27);
    expect(lines[0]).toBe(HEADER);
    expect(lines[1]).toBe(
      `case-0025,${ISO_NOW},APPROVED,Copperfield Assets,BUY,BTC,EUR,100000.00,Quarry Lane Markets,0.50,500.00,Nora Lind,,0.00`,
    );
    expect((await nora.get<string>('/cases/export?q=case-0007')).text.split('\r\n')).toHaveLength(
      3,
    );
    expect((await nora.get<string>('/cases/export?status=PENDING')).text).toBe(`${HEADER}\r\n`);
    expect((await adam.get<string>('/cases/export')).text).toContain('Kestrel Maritime');
  });

  it('never lets typed text become a formula', async () => {
    await adam.post(
      '/clients/import',
      'id,name,jurisdiction,consentExpiresOn,teamId\nx-1,"=HYPERLINK(""x"")",DE,2030-01-01,team-north',
    );
    const { id } = (await nora.create({ ...SMALL, clientId: 'x-1' })).body;
    await nora.post(`/cases/${id}/settle`, { reference: '+1,2' });
    const { text } = await nora.get<string>('/cases/export');
    expect(text).toContain(`,"'=HYPERLINK(""x"")",`);
    expect(text).toContain(`,"'+1,2",100000.00\r\n`);
  });
});
