import { beforeAll, describe, expect, it } from 'vitest';
import type { CasePage } from '../../shared/contract';
import { Caller, expectError, nobody, NOW, reset, signIn, useServer } from '../support/client';

useServer('session', 3101);
beforeAll(reset);

const at = (time: string) => `2027-03-10T${time}Z`;

describe('signing in', () => {
  it('answers with the user and a cookie that scripts cannot read', async () => {
    const answer = await signIn('Nora.LIND@otc.example', 'nora-demo');
    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      id: 'user-nora',
      name: 'Nora Lind',
      email: 'nora.lind@otc.example',
      role: 'TRADER',
      teamId: 'team-north',
    });
    expect(answer.headers.get('set-cookie')).toMatch(/HttpOnly.*SameSite=Lax/i);
    const admin = await (await Caller.signIn('adam')).get('/session');
    expect(admin.body).toMatchObject({ role: 'ADMIN', teamId: null });
  });

  it('gives the same answer for a wrong password and an unknown address', async () => {
    const wrong = await signIn('niels.aro@otc.example', 'nope');
    const unknown = await signIn('nobody@otc.example', 'nope');
    expectError(wrong, 401, 'WRONG_CREDENTIALS');
    expect(unknown.status).toBe(401);
    expect(unknown.body).toEqual(wrong.body);
  });

  it('refuses a body that is not valid', async () => {
    for (const body of [
      '',
      '{',
      '[]',
      '"x"',
      {},
      { email: 1, password: 'x' },
      { email: 'a\0', password: 'x' },
    ]) {
      expectError(await nobody.post('/session', body), 400, 'VALIDATION_ERROR');
    }
  });
});

describe('the lock after wrong passwords', () => {
  it.each(['selma.ruiz@otc.example', 'not.there@otc.example'])(
    'refuses %s for 15 minutes after 5 in a row',
    async (email) => {
      for (let i = 0; i < 5; i += 1) {
        expectError(
          await signIn(email.toUpperCase(), 'nope', at('10:00:00')),
          401,
          'WRONG_CREDENTIALS',
        );
      }
      expectError(await signIn(email, 'selma-demo', at('10:00:00')), 429, 'TOO_MANY_ATTEMPTS');
      expectError(await signIn(email, 'selma-demo', at('10:14:59')), 429, 'TOO_MANY_ATTEMPTS');
      const after = await signIn(email, 'selma-demo', at('10:15:00'));
      expect(after.status).toBe(email.startsWith('selma') ? 200 : 401);
    },
  );

  it('counts only wrong passwords in a row', async () => {
    const email = 'silas.thorn@otc.example';
    for (let round = 0; round < 2; round += 1) {
      for (let i = 0; i < 4; i += 1) expect((await signIn(email, 'nope')).status).toBe(401);
      expect((await signIn(email, 'silas-demo')).status).toBe(200);
    }
  });

  it('gives no more than five guesses to many attempts at once', async () => {
    const answers = await Promise.all(
      Array.from({ length: 15 }, () => signIn('sofia.marsh@otc.example', 'nope')),
    );
    expect(answers.filter((a) => a.status === 401)).toHaveLength(5);
    expect(answers.filter((a) => a.status === 429)).toHaveLength(10);
  });
});

describe('a session', () => {
  it('ends 8 hours after signing in, whatever order the times come in', async () => {
    const nora = await Caller.signIn('nora', '2027-03-10T09:00:00Z');
    expect((await nora.get('/session', '2027-03-10T16:59:59.999Z')).status).toBe(200);
    expectError(await nora.get('/session', '2027-03-10T17:00:00Z'), 401, 'NOT_SIGNED_IN');
    expect((await nora.get('/session', '2027-03-10T12:00:00Z')).status).toBe(200);
  });

  it('is of no use after signing out', async () => {
    const nora = await Caller.signIn('nora');
    const other = await Caller.signIn('nora');
    expect((await nora.send('DELETE', '/session')).status).toBe(204);
    expectError(await nora.get('/session'), 401, 'NOT_SIGNED_IN');
    expectError(await nora.send('DELETE', '/session'), 401, 'NOT_SIGNED_IN');
    expect((await other.get('/session')).status).toBe(200);
  });

  it('is needed everywhere, before anything else is checked', async () => {
    for (const path of [
      '/session',
      '/desks',
      '/clients',
      '/cases',
      '/cases/export',
      '/cases/case-0001',
    ]) {
      expectError(await nobody.get(`${path}?page=x`), 401, 'NOT_SIGNED_IN');
    }
    for (const path of [
      '/clients/import',
      '/eligibility',
      '/cases',
      '/cases/x/approve',
      '/cases/x/cancel',
    ]) {
      expectError(await nobody.post(path, '{'), 401, 'NOT_SIGNED_IN');
      expectError(await new Caller('otc_session=made-up').post(path, '{'), 401, 'NOT_SIGNED_IN');
    }
  });
});

describe('the test clock', () => {
  it('answers 400 to anything that is not a time', async () => {
    const nora = await Caller.signIn('nora');
    for (const time of ['yesterday', '2027-03-10', '2027-03-10T09:00:00', '2027-02-30T09:00:00Z']) {
      expectError(await nora.get('/cases', time), 400, 'VALIDATION_ERROR');
      expectError(
        await signIn('nora.lind@otc.example', 'nora-demo', time),
        400,
        'VALIDATION_ERROR',
      );
    }
  });

  it.each(['0002-01-01T00:00:00Z', '9999-12-31T23:59:59Z'])('works even at %s', async (time) => {
    const nora = await Caller.signIn('nora', time);
    expect((await nora.get<CasePage>('/cases', time)).status).toBe(200);
  });
});

it('answers unknown addresses in the same form', async () => {
  const nora = await Caller.signIn('nora', NOW);
  expectError(await nora.get('/nothing'), 404, 'NOT_FOUND');
  expectError(await nora.get('/cases/%00'), 404, 'NOT_FOUND');
  expectError(await nora.get('/cases/%E0%A4%A'), 400, 'VALIDATION_ERROR');
  expect((await nobody.get('/health')).body).toEqual({ status: 'ok' });
});
