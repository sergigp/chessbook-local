import { dragMove } from '../helpers/board';
import { expect, test, uniqueName } from '../helpers/fixtures';

test('should trim a branch from the tree and rebuild it', async ({ page, api }) => {
  const name = uniqueName('Italian');
  const id = await api.createRepertoire(name, 'white');
  await api.importPgn(id, '1. e4 e5 2. Nf3 (2. Nc3) *');
  await page.goto('/');

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tree' }).click();
  await page.getByRole('combobox', { name: 'Repertoire' }).selectOption({ label: name });
  const tree = page.getByRole('tree', { name: 'Repertoire tree' });
  await tree.getByRole('button', { name: /2\.Nc3/ }).click();
  await page.getByRole('button', { name: 'Trim branch…' }).click();
  await page.getByRole('dialog', { name: 'Trim 2.Nc3?' }).getByRole('button', { name: 'Trim and rebuild' }).click();

  await expect(page).toHaveURL(/\/build\?line=e2e4,e7e5$/);
  // 2.Nf3 is still saved here: once the builder shows it, it asks whether 2.Bc4 replaces it or joins it
  await expect(page.getByText('Your move', { exact: true })).toBeVisible();
  await dragMove(page, 'f1', 'c4');
  await page.getByRole('button', { name: 'Keep both (add alternative)' }).click();
  await expect(page).toHaveURL(/line=e2e4,e7e5,f1c4/);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Tree' }).click();
  await page.getByRole('combobox', { name: 'Repertoire' }).selectOption({ label: name });
  await expect(tree.getByRole('button', { name: /2\.Nf3/ })).toBeVisible();
  await expect(tree.getByRole('button', { name: /2\.Bc4/ })).toBeVisible();
  await expect(tree.getByRole('button', { name: /2\.Nc3/ })).toHaveCount(0);
});
