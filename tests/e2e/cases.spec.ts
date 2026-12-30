import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { createCase, fillSignIn, signIn } from '../support/pages';

test('signing in refuses wrong passwords and leads nowhere else', async ({ page }) => {
  await page.goto('/sign-in?next=//evil.example');
  await fillSignIn(page, 'silas', 'wrong');
  await expect(page.getByRole('alert')).toContainText(
    'The e-mail address or the password is wrong.',
  );
  await fillSignIn(page, 'silas');
  await expect(page).toHaveURL(/localhost:\d+\/cases$/);
});

test('an approver rejects with a reason, but not an own case', async ({ page }) => {
  await signIn(page, 'niels');
  const { id } = await createCase(page);
  await signIn(page, 'noah');
  const own = await createCase(page, { clientId: 'client-04' });

  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: 'Created or owned by you' })).toBeVisible();
  await page.goto(`/cases/${own.id}`);
  await expect(page.getByText('another approver of your team has to decide')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reject' })).toHaveCount(0);

  await page.goto(`/cases/${id}`);
  await page.getByRole('button', { name: 'Reject' }).click();
  await page.getByLabel('Reason').fill('Too late in the week');
  await page.getByRole('dialog').getByRole('button', { name: 'Reject' }).click();
  await expect(page.getByText('The case is rejected.')).toBeVisible();
  await expect(page.getByText('Too late in the week')).toBeVisible();
});

test('an approval that the desk no longer allows says why', async ({ page }) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page);
  await signIn(page, 'nadia');
  await page.goto(`/cases/${id}`);
  await page.setExtraHTTPHeaders({ 'X-As-Of': '2027-03-10T16:30:00Z' });
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByRole('alert')).toContainText('stays pending');
  await expect(page.getByRole('alert')).toContainText('until 17:00, Berlin time');
});

test('acting on a case that someone else has just closed shows what happened', async ({
  page,
  browser,
}) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page);
  await page.goto(`/cases/${id}`);
  await page.getByRole('button', { name: 'Cancel case' }).click();

  const other = await browser.newContext();
  const noah = await other.newPage();
  await signIn(noah, 'noah');
  await noah.request.post(`/api/cases/${id}/reject`, { data: { reason: 'No' } });
  await other.close();

  await page.getByRole('button', { name: 'Cancel the case' }).click();
  await expect(page.getByRole('alert')).toContainText('the case is rejected');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByText('Rejected').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel case' })).toHaveCount(0);
});

test('a trader sees no way to cancel the case of a colleague', async ({ page }) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page, { amount: '100000' });
  await signIn(page, 'niels');
  await page.goto(`/cases/${id}`);
  await expect(page.getByRole('button', { name: 'Settle' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel case' })).toHaveCount(0);
});

test('the list is searched, filtered, paged and downloaded', async ({ page }) => {
  await signIn(page, 'sofia');
  // Hollis Park is used by no other test, so that these numbers hold.
  for (let i = 0; i < 22; i += 1) {
    await createCase(page, {
      clientId: 'client-08',
      deskId: 'desk-saltmarsh',
      currency: 'USD',
      amount: '250000',
    });
  }
  const last = await createCase(page, {
    clientId: 'client-08',
    deskId: 'desk-ironwood',
    currency: 'USD',
  });

  await page.goto('/cases');
  await page.getByRole('searchbox', { name: 'Search' }).fill('hollis PARK');
  await expect(page.getByText('1–20 of 23')).toBeVisible();
  await expect(page.getByRole('row').nth(1)).toContainText(last.id);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('21–23 of 23')).toBeVisible();
  await expect(page).toHaveURL(/q=hollis\+PARK&page=2/);

  await page.getByLabel('Status').selectOption('Approved');
  await page.getByLabel('Desk', { exact: true }).selectOption('Saltmarsh Brokerage');
  await expect(page.getByText('1–20 of 22')).toBeVisible();

  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const file = await (await downloading).path();
  const text = await readFile(file, 'utf8');
  expect(text.startsWith('\uFEFFid,createdAt,status')).toBe(true);
  expect(text.trim().split('\r\n')).toHaveLength(23);

  await page.getByRole('row').nth(1).click();
  await expect(page).toHaveURL(/case-\d+$/);
  await page.goBack();
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('hollis PARK');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
});

test('the case of another team does not exist', async ({ page }) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page);
  await signIn(page, 'sami');
  await page.goto(`/cases/${id}`);
  await expect(page.getByRole('heading', { name: 'Case not found' })).toBeVisible();
});
