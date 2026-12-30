import { expect, type Page, test } from '@playwright/test';
import type { CaseDto } from '../../shared/contract';
import { createCase, signIn } from '../support/pages';

const approvals = (page: Page) => page.getByRole('region', { name: 'Approvals' });
const settlement = (page: Page) => page.getByRole('region', { name: 'Settlement' });
const dialog = (page: Page) => page.getByRole('dialog');

async function approve(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Approve' }).click();
  await dialog(page).getByRole('button', { name: 'Approve' }).click();
}

test('two approvers approve one of the largest trades', async ({ page }) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page, { amount: '2000000' });
  await page.goto(`/cases/${id}`);
  await expect(approvals(page)).toContainText('0 of 2');
  await expect(approvals(page)).toContainText('Two approvals are missing');

  await signIn(page, 'nadia');
  await page.goto(`/cases/${id}`);
  await approve(page);
  await expect(page.getByText('Your approval is recorded.')).toBeVisible();
  await expect(approvals(page)).toContainText('1 of 2');
  await expect(approvals(page)).toContainText('other than Nora Lind and Nadia Berg');
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Reject' })).toBeVisible();

  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: 'Approved by you' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: id })).toContainText(
    '1 of 2 approvals: you',
  );

  await signIn(page, 'noah');
  await page.goto(`/cases/${id}`);
  await approve(page);
  await expect(page.getByText('The case is approved.')).toBeVisible();
  await expect(approvals(page)).toContainText('2 of 2');
  await expect(settlement(page)).toContainText('EUR 2,000,000.00');
});

test('a case is settled in parts', async ({ page }) => {
  await signIn(page, 'niels');
  const { id } = await createCase(page, { amount: '400000' });
  await page.goto(`/cases/${id}`);
  await page.getByRole('button', { name: 'Settle' }).click();
  const amount = page.getByLabel('Amount in EUR');
  await expect(amount).toHaveValue('400,000.00');
  await amount.fill('400,000.01');
  await page.getByLabel('Reference of the settlement').fill('PART-1');
  await dialog(page).getByRole('button', { name: 'Settle' }).click();
  await expect(page.getByText('Only EUR 400,000.00 is left.')).toBeVisible();
  await amount.fill('150,000.25');
  await dialog(page).getByRole('button', { name: 'Settle' }).click();
  await expect(page.getByText('The settlement is recorded. EUR 249,999.75 is left.')).toBeVisible();
  await expect(settlement(page)).toContainText('SettledEUR 150,000.25');
  await expect(settlement(page)).toContainText('LeftEUR 249,999.75');
  await expect(page.getByRole('button', { name: 'Cancel case' })).toHaveCount(0);

  await page.goto('/cases?status=PARTIALLY_SETTLED');
  const row = page.getByRole('row').filter({ hasText: id });
  await expect(row).toContainText('Partially settled');
  await expect(row).toContainText('249,999.75 left');
  await row.click();

  await page.getByRole('button', { name: 'Settle' }).click();
  await expect(amount).toHaveValue('249,999.75');
  await page.getByLabel('Reference of the settlement').fill('PART-2');
  await dialog(page).getByRole('button', { name: 'Settle' }).click();
  await expect(page.getByText('The case is settled.')).toBeVisible();
  await expect(page.getByText('Settled: EUR 249,999.75')).toBeVisible();
});

test('a settlement whose answer got lost is not made twice', async ({ page }) => {
  await signIn(page, 'niels');
  for (const typed of ['100,000.00', '400,000.00']) {
    const { id } = await createCase(page, { amount: '400000' });
    await page.goto(`/cases/${id}`);
    await page.getByRole('button', { name: 'Settle' }).click();
    await page.getByLabel('Amount in EUR').fill(typed);
    await page.getByLabel('Reference of the settlement').fill('ONCE');
    // The server settles, but its answer never arrives.
    await page.route('**/settle', async (route) => {
      await route.fetch();
      await route.abort();
    });
    const refreshed = page.waitForResponse(`**/api/cases/${id}`);
    await dialog(page).getByRole('button', { name: 'Settle' }).click();
    await expect(page.getByRole('alert')).toContainText('cannot settle the same twice');
    await refreshed;
    await page.unroute('**/settle');
    await dialog(page).getByRole('button', { name: 'Settle' }).click();
    await expect(dialog(page)).toHaveCount(0);
    const answer = await page.request.get(`/api/cases/${id}`);
    const { settlements } = (await answer.json()) as CaseDto;
    expect(settlements).toHaveLength(1);
  }
});

test('a settlement that never reached the server is made by trying again', async ({ page }) => {
  await signIn(page, 'niels');
  const { id } = await createCase(page, { amount: '400000' });
  await page.goto(`/cases/${id}`);
  await page.getByRole('button', { name: 'Settle' }).click();
  await page.getByLabel('Amount in EUR').fill('1000');
  await page.getByLabel('Reference of the settlement').fill('LATER');
  await page.route('**/settle', (route) => route.abort());
  await dialog(page).getByRole('button', { name: 'Settle' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.unroute('**/settle');
  await dialog(page).getByRole('button', { name: 'Settle' }).click();
  await expect(page.getByText('EUR 399,000.00 is left.')).toBeVisible();
});
