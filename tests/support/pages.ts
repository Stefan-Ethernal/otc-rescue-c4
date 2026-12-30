import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import type { CaseDto } from '../../shared/contract';

const EMAILS = {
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
export type Name = keyof typeof EMAILS;

/** Signs in on the page that is open, by the form. */
export async function fillSignIn(page: Page, name: Name, password = `${name}-demo`): Promise<void> {
  await page.getByLabel('E-mail address').fill(EMAILS[name]);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** Signs in without the form, for tests about something else. */
export async function signIn(page: Page, name: Name): Promise<void> {
  const answer = await page.request.post('/api/session', {
    data: { email: EMAILS[name], password: `${name}-demo` },
  });
  expect(answer.status()).toBe(200);
}

/** Creates a case for whoever is signed in on the page. */
export async function createCase(page: Page, changes: object = {}): Promise<CaseDto> {
  const answer = await page.request.post('/api/cases', {
    data: {
      clientId: 'client-03',
      side: 'BUY',
      asset: 'BTC',
      currency: 'EUR',
      amount: '600000',
      deskId: 'desk-quarry',
      requestId: randomUUID(),
      ...changes,
    },
  });
  expect(answer.status()).toBe(201);
  return (await answer.json()) as CaseDto;
}

export async function fillTrade(
  page: Page,
  trade: { client: string; side: string; asset: string; currency: string; amount: string },
): Promise<void> {
  await page.getByRole('combobox', { name: 'Client' }).fill(trade.client);
  await page.getByRole('option', { name: trade.client }).click();
  await page.getByRole('radio', { name: trade.side }).check();
  await page.getByRole('radio', { name: trade.asset }).check();
  await page.getByLabel('Currency').selectOption(trade.currency);
  await page.getByLabel('Amount').fill(trade.amount);
}
