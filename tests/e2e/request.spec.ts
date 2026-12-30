import { expect, test } from '@playwright/test';
import type { CasePage } from '../../shared/contract';
import { fillSignIn, fillTrade, signIn } from '../support/pages';

const trade = { client: 'Kestrel Maritime', side: 'Sell', asset: 'ETH', currency: 'USD' };

test('a lost answer and an impatient finger create one case, not two', async ({ page }) => {
  await signIn(page, 'selma');
  await page.goto('/cases/new');
  await fillTrade(page, { ...trade, amount: '251111.11' });
  await page.getByRole('button', { name: 'Find desks' }).click();
  await page.getByRole('button', { name: 'Choose Saltmarsh Brokerage' }).click();

  // The server creates the case, but its answer never arrives.
  await page.route('**/api/cases', async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.getByRole('button', { name: 'Create the case' }).dblclick();
  await expect(page.getByRole('alert')).toContainText('Trying again is safe');
  await page.unroute('**/api/cases');

  // Even after loading the page again, the confirmation is still the same one.
  await page.reload();
  await page.getByRole('button', { name: 'Choose Saltmarsh Brokerage' }).click();
  await page.getByRole('button', { name: 'Create the case' }).click();
  await expect(page.getByText('EUR 251,111.11').or(page.getByText('USD 251,111.11'))).toBeVisible();
  await expect(page).toHaveURL(/case-\d+$/);

  const answer = await page.request.get('/api/cases?q=kestrel&pageSize=100');
  const { items } = (await answer.json()) as CasePage;
  expect(items.filter((c) => c.amount === '251111.11')).toHaveLength(1);
});

test('the form says what is missing and does not guess amounts', async ({ page }) => {
  await signIn(page, 'selma');
  await page.goto('/cases/new');
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByText('Choose a client from the list.')).toBeVisible();
  await expect(page.getByText('Enter an amount.')).toBeVisible();
  await fillTrade(page, { ...trade, amount: '600,50' });
  await expect(page.getByText('Write the amount like 600,000.00')).toBeVisible();
});

test('results never stand next to a trade they are not about', async ({ page }) => {
  await signIn(page, 'selma');
  await page.goto('/cases/new');
  await fillTrade(page, { ...trade, amount: '300000' });
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByRole('button', { name: /^Choose/ })).toHaveCount(4);
  await page.getByLabel('Amount').fill('1');
  await expect(page.getByRole('button', { name: /^Choose/ })).toHaveCount(0);
  await expect(page.getByText('Find desks again')).toBeVisible();
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByText('No desk can take this trade now')).toBeVisible();
  await expect(page.getByText("below the desk's minimum of USD 250,000.00")).toBeVisible();
});

test('a client without a valid consent is shown with the reason', async ({ page }) => {
  await signIn(page, 'selma');
  await page.goto('/cases/new');
  const client = page.getByRole('combobox', { name: 'Client' });
  await client.fill('fox');
  await expect(page.getByRole('listbox')).toContainText('No valid consent');
  await client.press('Enter');
  await expect(page.getByText('Nothing can be requested for Foxglove Industries.')).toBeVisible();
  await expect(page.getByText('30 Jun 2026')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Find desks' })).toHaveCount(0);
});

test('when the session ends, the trade is still there after signing in again', async ({ page }) => {
  await signIn(page, 'selma');
  await page.goto('/cases/new');
  await fillTrade(page, { ...trade, amount: '300000' });
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByRole('button', { name: /^Choose/ })).toHaveCount(4);
  await page.context().clearCookies();
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await fillSignIn(page, 'selma');
  await expect(page.getByRole('button', { name: /^Choose/ })).toHaveCount(4);
  await expect(page.getByLabel('Amount')).toHaveValue('300000.00');
});
