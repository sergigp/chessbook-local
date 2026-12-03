import { expect, test, uniqueName } from '../helpers/fixtures';

test('should create a repertoire from home, rename it and set its own coverage depth', async ({ page, request }) => {
  const name = uniqueName('Scandinavian');
  const renamed = uniqueName('Scandi');
  await page.goto('/');

  await page.getByRole('button', { name: 'Add a repertoire' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a repertoire' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('radio', { name: 'Black' }).click();
  await dialog.getByRole('button', { name: 'Create and start building' }).click();
  await expect(page).toHaveURL(/\/build$/);

  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await page.getByRole('tab', { name: 'Settings' }).click();
  const field = page.getByRole('textbox', { name: 'Name' });
  await field.fill(renamed);
  await field.press('Enter');
  await expect(page.getByRole('heading', { name: renamed, level: 1 })).toBeVisible();

  const depth = page.getByRole('radiogroup', { name: 'Coverage depth' });
  await depth.getByRole('radio', { name: /Bulletproof/ }).click();
  await expect(depth.getByRole('radio', { name: /Bulletproof/ })).toBeChecked();

  await page.reload();
  await expect(
    page.getByRole('radiogroup', { name: 'Coverage depth' }).getByRole('radio', { checked: true }),
  ).toHaveText(/^Bulletproof/);
  const saved = (await (await request.get('/api/repertoires')).json()) as { name: string; side: string }[];
  expect(saved.filter((repertoire) => repertoire.name === renamed)).toEqual([
    expect.objectContaining({ name: renamed, side: 'black' }),
  ]);
});

test('should delete a repertoire', async ({ page, api }) => {
  const name = uniqueName('Doomed');
  await api.createRepertoire(name, 'white');
  await page.goto('/');

  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page
    .getByRole('dialog', { name: `Delete ${name}?` })
    .getByRole('button', { name: 'Delete repertoire' })
    .click();

  await expect(page.getByRole('heading', { name: 'Your repertoires' })).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(name) })).toHaveCount(0);
});

test('should autofill the gaps of a repertoire and remove the autofilled moves', async ({ page, api }) => {
  const name = uniqueName('Autofilled');
  const id = await api.createRepertoire(name, 'white');
  await api.importPgn(id, '1. e4 *');
  await page.goto('/');

  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('button', { name: 'Autofill remaining gaps' }).click();
  const dialog = page.getByRole('dialog', { name: 'Autofill remaining gaps' });
  await expect(dialog.getByText('All 6 points assigned')).toBeVisible();
  await dialog.getByRole('button', { name: 'Autofill' }).click();
  // the stubbed explorer has recorded answers only for the first moves: autofill stops once the lines become unknown
  await expect(page.getByRole('status').filter({ hasText: /Autofill added \d+ moves?/ })).toBeVisible({
    timeout: 30_000,
  });

  await page.getByRole('tab', { name: 'Settings' }).click();
  await expect(page.getByText(/\d+ moves? were added by autofill\./)).toBeVisible();
  await page.getByRole('button', { name: 'Remove autofilled' }).click();
  await page
    .getByRole('dialog', { name: 'Remove autofilled moves?' })
    .getByRole('button', { name: 'Remove moves' })
    .click();
  await expect(page.getByText('No autofilled moves.')).toBeVisible();
});
