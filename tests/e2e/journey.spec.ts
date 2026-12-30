import { expect, test } from '@playwright/test';
import { fillSignIn, fillTrade } from '../support/pages';

test('a trade is rescued: request, approval, settlement', async ({ page, browser }) => {
  await page.goto('/');
  await fillSignIn(page, 'nora');
  await expect(page.getByRole('heading', { name: 'Cases', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'New request' })
    .click();

  await fillTrade(page, {
    client: 'Copperfield Assets',
    side: 'Buy',
    asset: 'BTC',
    currency: 'EUR',
    amount: '600,000',
  });
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByRole('heading', { name: '2 desks can take this trade' })).toBeVisible();
  const desks = page.getByRole('listitem');
  await expect(desks.filter({ hasText: 'Quarry Lane Markets' })).toContainText('EUR 2,400.00');
  await expect(desks.filter({ hasText: 'Tidewater Exchange' })).toContainText('EUR 2,700.00');
  await expect(page.getByText('We have no agreement with the desk.')).toBeVisible();
  await expect(page.getByText('does not serve clients in FR')).toHaveCount(2);

  await page.getByRole('button', { name: 'Choose Quarry Lane Markets' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('EUR 600,000.00');
  await expect(dialog).toContainText('need an approval');
  await dialog.getByRole('button', { name: 'Create the case' }).click();
  await expect(page.getByText('The case was created.')).toBeVisible();
  await expect(page).toHaveURL(/\/cases\/case-\d{4}$/);
  const { pathname } = new URL(page.url());
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);

  // The approver opens the link and gets there after signing in.
  const other = await browser.newContext();
  const approver = await other.newPage();
  await approver.goto(pathname);
  await expect(approver).toHaveURL(/sign-in/);
  await fillSignIn(approver, 'nadia');
  await expect(approver).toHaveURL(new RegExp(`${pathname}$`));
  await approver.getByRole('button', { name: 'Approve' }).click();
  await approver.getByRole('dialog').getByRole('button', { name: 'Approve' }).click();
  await expect(approver.getByText('The case is approved.')).toBeVisible();
  await other.close();

  await page.reload();
  await page.getByRole('button', { name: 'Settle' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Settle' }).click();
  await expect(page.getByText('Please fill this in.')).toBeVisible();
  await page.getByLabel('Reference of the settlement').fill('SWIFT 4711');
  await page.getByRole('dialog').getByRole('button', { name: 'Settle' }).click();
  await expect(page.getByText('The case is settled.')).toBeVisible();

  const history = page.locator('.history').getByRole('listitem');
  await expect(history).toHaveCount(3);
  await expect(history.nth(0)).toContainText('10 Mar 2027, 09:00 UTC');
  await expect(history.nth(1)).toContainText('Nadia Berg');
  await expect(history.nth(2)).toContainText('SWIFT 4711');
  await expect(page.getByRole('button', { name: 'Cancel case' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.goto(pathname);
  await expect(page).toHaveURL(/sign-in/);
});
