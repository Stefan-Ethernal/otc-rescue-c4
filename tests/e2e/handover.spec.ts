import { expect, type Page, test } from '@playwright/test';
import { createCase, fillTrade, signIn } from '../support/pages';

const dialog = (page: Page) => page.getByRole('dialog');
const button = (page: Page, name: string) => page.getByRole('main').getByRole('button', { name });

async function handOver(page: Page, to: string, note = ''): Promise<void> {
  await button(page, 'Hand over').click();
  await page.getByLabel('New owner').selectOption({ label: to });
  await page.getByLabel('Note (optional)').fill(note);
  await dialog(page).getByRole('button', { name: 'Hand over' }).click();
}

test('a trader hands a case over, and the new owner takes it from there', async ({ page }) => {
  await signIn(page, 'selma');
  const { id } = await createCase(page, { clientId: 'client-11', deskId: 'desk-ironwood' });
  await page.goto(`/cases/${id}`);
  await button(page, 'Hand over').click();
  await dialog(page).getByRole('button', { name: 'Hand over' }).click();
  await expect(page.getByText('Choose a person.')).toBeVisible();
  const people = page.getByLabel('New owner').getByRole('option');
  await expect(people).toHaveText(['Choose', /Sami/, /Silas/, /Sofia/]);
  await page.getByLabel('New owner').selectOption({ label: 'Silas Thorn, approver' });
  await expect(page.getByText('can never approve or reject it')).toBeVisible();
  await dialog(page).getByRole('button', { name: 'Back' }).click();

  await handOver(page, 'Sami Okoye, trader', 'On holiday until Monday');
  await expect(page.getByText('The case is handed over. Sami Okoye owns it now.')).toBeVisible();
  await expect(page.getByText('Handed over from Selma Ruiz to Sami Okoye')).toBeVisible();
  await expect(page.getByText('Note: On holiday until Monday')).toBeVisible();
  await expect(button(page, 'Hand over')).toHaveCount(0);
  await expect(button(page, 'Cancel case')).toHaveCount(0);

  await signIn(page, 'sami');
  await page.goto('/cases');
  await page.getByLabel('Owner').selectOption('Only me');
  await expect(page).toHaveURL(/mine=true/);
  await expect(page.getByRole('row').filter({ hasText: id })).toContainText('now with you');
  await page.goto(`/cases/${id}`);
  await expect(button(page, 'Hand over')).toBeVisible();
  await expect(button(page, 'Cancel case')).toBeVisible();
});

test('an approver who owned a case cannot decide on it any more', async ({ page }) => {
  await signIn(page, 'selma');
  const { id } = await createCase(page, { clientId: 'client-11', deskId: 'desk-ironwood' });
  await signIn(page, 'sofia');
  await page.goto(`/cases/${id}`);
  await handOver(page, 'Sofia Marsh (you), approver');
  await expect(page.getByText('You own this case, so another approver')).toBeVisible();
  await handOver(page, 'Selma Ruiz, trader');
  await expect(page.getByText('You have owned this case, so another approver')).toBeVisible();
  await expect(button(page, 'Approve')).toHaveCount(0);
  await expect(button(page, 'Reject')).toHaveCount(0);
  await page.goto('/approvals');
  const owned = page.locator('section').filter({ hasText: 'Created or owned by you' });
  await expect(owned.getByRole('row').filter({ hasText: id })).toBeVisible();
});

test('a handover whose answer got lost is found by trying again', async ({ page }) => {
  await signIn(page, 'selma');
  const { id } = await createCase(page, { clientId: 'client-11', deskId: 'desk-ironwood' });
  await page.goto(`/cases/${id}`);
  await page.route('**/handover', async (route) => {
    await route.fetch();
    await route.abort();
  });
  const refreshed = page.waitForResponse(`**/api/cases/${id}`);
  await handOver(page, 'Sami Okoye, trader');
  await expect(page.getByRole('alert')).toBeVisible();
  await refreshed;
  await page.unroute('**/handover');
  await dialog(page).getByRole('button', { name: 'Hand over' }).click();
  await expect(page.getByText('Sami Okoye owns it now.')).toBeVisible();
});

test('clients are found without their accents, wherever one searches', async ({ page }) => {
  await signIn(page, 'adam');
  await page.goto('/import');
  await page.getByLabel('CSV file').setInputFiles({
    name: 'zurich.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      '\uFEFFid;name;jurisdiction;consentExpiresOn;teamId\r\ncafe-1;"Café Zoë; Holding";DE;2030-01-01;team-south\r\n',
    ),
  });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByText('The file was imported.')).toBeVisible();

  await signIn(page, 'sami');
  const { id } = await createCase(page, { clientId: 'cafe-1', deskId: 'desk-ironwood' });
  await page.goto('/cases');
  await page.getByRole('searchbox').fill('cafe zoe');
  await expect(page.getByRole('row').nth(1)).toContainText(id);
  await page.goto('/clients');
  await page.getByRole('searchbox').fill('cafe zoe');
  await expect(page.getByRole('row').nth(1)).toContainText('Café Zoë; Holding');
  await page.goto('/cases/new');
  await page.getByRole('combobox', { name: 'Client' }).fill('cafe zoe');
  await expect(page.getByRole('listbox').getByRole('option')).toHaveText([/Café Zoë; Holding/]);
});

test('a full desk says that both teams count', async ({ page }) => {
  await signIn(page, 'sami');
  const full = {
    clientId: 'client-05',
    deskId: 'desk-tidewater',
    currency: 'GBP',
    amount: '1000000',
  };
  for (let i = 0; i < 3; i += 1) await createCase(page, full);
  await signIn(page, 'nora');
  await page.goto('/cases/new');
  await fillTrade(page, {
    client: 'Larch & Lowe',
    side: 'Buy',
    asset: 'BTC',
    currency: 'GBP',
    amount: '50000',
  });
  await page.getByRole('button', { name: 'Find desks' }).click();
  await expect(page.getByText('of GBP 3,000,000.00. The open cases of both teams')).toBeVisible();
});
