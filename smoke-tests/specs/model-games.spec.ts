import { expect, test, uniqueName } from '../helpers/fixtures';

test('should open a master game from the builder and play through it', async ({ page, api }) => {
  const id = await api.createRepertoire(uniqueName('Model'), 'white');
  await page.goto(`/repertoires/${id}/build`);

  await page.getByRole('button', { name: 'Model games' }).click();
  const panel = page.getByRole('region', { name: 'Model games' });
  // the stubbed masters explorer and its recorded game (Nakamura - Carlsen, 2025)
  await panel.getByRole('button', { name: 'Nakamura, Hi 2816 Carlsen, M. 2839 Black won' }).click();
  await panel.getByRole('button', { name: 'Next move' }).click();
  await panel.getByRole('button', { name: 'Last move' }).click();

  await expect(panel.getByRole('button', { name: 'Next move' })).toBeDisabled();
  await expect(panel.getByText('Bxe3')).toBeVisible();
});
