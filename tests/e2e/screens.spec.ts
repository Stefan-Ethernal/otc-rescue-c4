import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { createCase, fillTrade, type Name, signIn } from '../support/pages';

/** Every screen: nothing wider than the window, and no mistake that the accessibility checker knows. */
async function check(page: Page, name: string): Promise<void> {
  await expect(page.locator('.loading')).toHaveCount(0);
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return { scrollWidth, clientWidth };
  });
  expect(scrollWidth, name).toBeLessThanOrEqual(clientWidth);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' ')}`),
    name,
  ).toEqual([]);
  await page.screenshot({
    path: `test-results/screens/${test.info().project.name}-${name}.png`,
    fullPage: true,
  });
}

test('signing in', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await check(page, 'sign-in');
});

for (const [name, paths] of Object.entries({
  nora: ['cases', 'cases/new', 'clients'],
  noah: ['approvals'],
  adam: ['cases', 'clients', 'import'],
} satisfies Partial<Record<Name, string[]>>)) {
  test(`the pages of ${name}`, async ({ page }) => {
    await signIn(page, 'nora');
    await createCase(page, { currency: 'CHF', amount: '1000000' });
    await signIn(page, name as Name);
    for (const path of paths) {
      await page.goto(`/${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await check(page, `${name}-${path.replace('/', '-')}`);
    }
  });
}

test('a request and its confirmation', async ({ page }) => {
  await signIn(page, 'nora');
  await page.goto('/cases/new');
  await fillTrade(page, {
    client: 'Alder Quay Group',
    side: 'Buy',
    asset: 'USDC',
    currency: 'EUR',
    amount: '750000',
  });
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByRole('button', { name: /^Choose/ })).toHaveCount(4);
  await check(page, 'desks');
  await page.getByRole('button', { name: 'Choose Saltmarsh Brokerage' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check(page, 'confirmation');
});

test('a case', async ({ page }) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page);
  await signIn(page, 'noah');
  await page.goto(`/cases/${id}`);
  await expect(page.getByRole('button', { name: 'Approve' })).toBeVisible();
  await check(page, 'case');
  await page.request.post(`/api/cases/${id}/reject`, {
    data: { reason: `${'long'.repeat(100)}\nsecond line` },
  });
  await page.reload();
  await expect(page.getByText('second line')).toBeVisible();
  await check(page, 'case-rejected');
});

test('a case with two approvals, settled in part', async ({ page }) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page, { amount: '2500000' });
  await signIn(page, 'nadia');
  await page.request.post(`/api/cases/${id}/approve`);
  await page.goto(`/cases/${id}`);
  await expect(page.getByText('One approval is missing')).toBeVisible();
  await check(page, 'case-one-of-two');
  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: 'Approved by you' })).toBeVisible();
  await check(page, 'approvals-one-of-two');

  await signIn(page, 'noah');
  await page.request.post(`/api/cases/${id}/approve`);
  await page.request.post(`/api/cases/${id}/settle`, {
    data: { amount: '1000000.5', reference: 'SET-1' },
  });
  await page.goto(`/cases/${id}`);
  await expect(page.getByText('Partially settled')).toBeVisible();
  await check(page, 'case-partially-settled');
  await page.getByRole('button', { name: 'Settle' }).click();
  await check(page, 'settle');
  await signIn(page, 'adam');
  await page.goto('/cases');
  await expect(page.getByText('1,499,999.50 left').first()).toBeVisible();
  await check(page, 'cases-partially-settled');
});

test('a case that is handed over', async ({ page }) => {
  await signIn(page, 'nora');
  const { id } = await createCase(page, { amount: '2500000' });
  await signIn(page, 'nadia');
  await page.request.post(`/api/cases/${id}/approve`);
  await signIn(page, 'nora');
  await page.goto(`/cases/${id}`);
  await page.getByRole('button', { name: 'Hand over' }).click();
  await page.getByLabel('New owner').selectOption({ label: 'Noah Vance, approver' });
  await check(page, 'handover');
  await page.getByLabel('Note (optional)').fill('On holiday until Monday');
  await page.getByRole('dialog').getByRole('button', { name: 'Hand over' }).click();
  await expect(page.getByText('Noah Vance owns it now.')).toBeVisible();
  await check(page, 'case-handed-over');
  await page.goto('/cases');
  await expect(page.getByText('now with Noah Vance').first()).toBeVisible();
  await check(page, 'cases-handed-over');
});
