import { expect, type Page, test } from '@playwright/test';
import { createCase, signIn } from '../support/pages';

const HEADER = 'id,name,jurisdiction,consentExpiresOn,teamId';
const upload = async (page: Page, ...lines: string[]) => {
  await page.getByLabel('CSV file').setInputFiles({
    name: 'clients.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from([HEADER, ...lines].join('\n')),
  });
  await page.getByRole('button', { name: 'Import', exact: true }).click();
};

test('the administrator repairs a file and imports it', async ({ page }) => {
  await signIn(page, 'adam');
  await page.goto('/import');
  await upload(
    page,
    'new-1,Good,DE,2030-01-01,team-north',
    'new-2,,DE,2030-01-01,team-north',
    'client-01,X,DE,2030-02-30,team-north',
  );
  await expect(page.getByRole('alert')).toContainText('2 lines are wrong. Nothing was imported.');
  await expect(page.getByRole('row').nth(1)).toContainText('3The name is missing.');
  await expect(page.getByRole('row').nth(2)).toContainText('2030-02-30');

  await upload(
    page,
    'new-1,"Marlow, Reed & Co",DE,2030-01-01,team-north',
    'client-10,Jessamine Energy,JP,2028-12-31,team-north',
  );
  await expect(page.getByText('1 added, 1 updated.')).toBeVisible();
  await page.getByRole('link', { name: 'See the clients' }).click();
  await page.getByRole('searchbox', { name: 'Search' }).fill('marlow');
  await expect(page.getByRole('row').nth(1)).toContainText('North');
});

test('the administrator sees the cases of both teams and changes none', async ({ page }) => {
  await signIn(page, 'nora');
  const north = await createCase(page);
  await signIn(page, 'sami');
  const south = await createCase(page, { clientId: 'client-11', deskId: 'desk-ironwood' });
  await signIn(page, 'adam');
  for (const { id } of [north, south]) {
    await page.goto(`/cases/${id}`);
    await expect(page.getByRole('heading', { name: id })).toBeVisible();
    await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
  }
  await page.goto('/cases');
  await expect(page.getByRole('link', { name: 'New request' })).toHaveCount(0);
  await page.goto('/cases/new');
  await expect(page.getByRole('heading', { name: 'Not for your role' })).toBeVisible();
});
