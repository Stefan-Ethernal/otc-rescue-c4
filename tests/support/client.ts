import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect } from 'vitest';
import type { CaseDto, CasePage, ErrorBody } from '../../shared/contract';
import { resetData } from '../../prisma/seed-data';
import { startTestServer, testDatabaseUrl } from './test-server';

let server: { purpose: string; port: number };

/**
 * Gives a test file its own server and database, so that the files can run side by side. `purpose` and `port` must be
 * used by no other file. `start` can prepare another database than the fresh one of the seed.
 */
export function useServer(purpose: string, port: number, start = startTestServer): void {
  server = { purpose, port };
  let stop: (() => void) | undefined;
  beforeAll(async () => {
    stop = await start(purpose, port);
  });
  afterAll(() => stop?.());
}

/** A Wednesday morning at which every desk is open. */
export const NOW = '2027-03-10T09:00:00Z';

export const reset = () => resetData(testDatabaseUrl(server.purpose));

export interface Answer<T = unknown> {
  status: number;
  body: T;
  text: string;
  headers: Headers;
}

/** Calls the API as one person, or as nobody. */
export class Caller {
  constructor(private readonly cookie?: string) {}

  static async signIn(name: string, at = NOW): Promise<Caller> {
    const answer = await signIn(EMAILS[name]!, `${name}-demo`, at);
    expect(answer.status).toBe(200);
    return new Caller(answer.headers.get('set-cookie')!.split(';')[0]);
  }

  async send<T = unknown>(
    method: string,
    path: string,
    { body, at = NOW }: { body?: unknown; at?: string } = {},
  ): Promise<Answer<T>> {
    const response = await fetch(`http://localhost:${server.port}/api${path}`, {
      method,
      headers: { 'X-As-Of': at, ...(this.cookie ? { Cookie: this.cookie } : {}) },
      ...(body === undefined
        ? {}
        : {
            body:
              typeof body === 'string' || body instanceof Uint8Array
                ? (body as BodyInit)
                : JSON.stringify(body),
          }),
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.startsWith('application/json');
    return {
      status: response.status,
      text,
      headers: response.headers,
      body: (isJson ? JSON.parse(text) : text) as T,
    };
  }

  get<T = unknown>(path: string, at?: string): Promise<Answer<T>> {
    return this.send<T>('GET', path, at ? { at } : {});
  }

  post<T = unknown>(path: string, body?: unknown, at?: string): Promise<Answer<T>> {
    return this.send<T>('POST', path, { body, ...(at ? { at } : {}) });
  }

  /** Creates a case that the rules allow, unless `changes` say otherwise. */
  create(changes: object = {}, at?: string): Promise<Answer<CaseDto>> {
    return this.post<CaseDto>('/cases', { ...caseRequest(), ...changes }, at);
  }

  async cases(query = ''): Promise<CasePage> {
    return (await this.get<CasePage>(`/cases?${query}`)).body;
  }
}

const EMAILS: Record<string, string> = {
  nora: 'nora.lind@otc.example',
  niels: 'niels.aro@otc.example',
  nadia: 'nadia.berg@otc.example',
  noah: 'noah.vance@otc.example',
  sami: 'sami.okoye@otc.example',
  selma: 'selma.ruiz@otc.example',
  sofia: 'sofia.marsh@otc.example',
  silas: 'silas.thorn@otc.example',
  adam: 'adam.frost@otc.example',
};

export const nobody = new Caller();

export const signIn = (email: string, password: string, at = NOW) =>
  nobody.post('/session', { email, password }, at);

export const trade = {
  clientId: 'client-03',
  side: 'BUY',
  asset: 'BTC',
  currency: 'EUR',
  amount: '600000',
};

export const caseRequest = () => ({ ...trade, deskId: 'desk-quarry', requestId: randomUUID() });

export function expectError(answer: Answer, status: number, code: string): ErrorBody {
  expect(answer.body).toMatchObject({ code });
  expect(answer.status).toBe(status);
  const body = answer.body as ErrorBody;
  expect(body.message).toBeTruthy();
  return body;
}
