import { dragMove } from '../helpers/board';
import { expect, test, uniqueName } from '../helpers/fixtures';

test('should build a line from explorer candidates and the board, then browse it', async ({ page }) => {
  const name = uniqueName('Italian');
  await page.goto('/');

  await page.getByRole('button', { name: 'Add a repertoire' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add a repertoire' });
  await dialog.getByLabel('Name').fill(name);
  await dialog.getByRole('radio', { name: 'White' }).click();
  await dialog.getByRole('button', { name: 'Create and start building' }).click();

  await expect(page).toHaveURL(/\/build$/);
  await expect(page.getByRole('heading', { name: 'Choose your first move' })).toBeVisible();
  const candidates = page.getByRole('list', { name: 'Candidate moves' });
  // stats come from the stubbed explorer (recorded Lichess answers)
  await expect(candidates.getByRole('button', { name: /^e4 King's Pawn Game/ })).toBeVisible();
  await candidates.getByRole('button', { name: /^e4 / }).click();
  await expect(page.getByRole('heading', { name: 'Choose a response to 1…e5' })).toBeVisible();
  await candidates.getByRole('button', { name: /^Nf3 / }).click();
  await expect(page.getByRole('heading', { name: 'Choose a response to 2…Nc6' })).toBeVisible();
  await dragMove(page, 'f1', 'c4');
  await expect(page).toHaveURL(/line=e2e4,e7e5,g1f3,b8c6,f1c4/);

  await page.getByRole('link', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
  await page.getByRole('tab', { name: 'Browse' }).click();

  const tree = page.getByRole('tree', { name: 'Repertoire tree' });
  await expect(tree.getByRole('button', { name: /1\.e4/ })).toBeVisible();
  await expect(tree.getByRole('button', { name: /2\.Nf3/ })).toBeVisible();
  await expect(tree.getByRole('button', { name: /3\.Bc4/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Due (3)' })).toBeVisible();
});
