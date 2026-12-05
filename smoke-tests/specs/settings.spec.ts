import { readFileSync } from 'node:fs';
import { expect, test, uniqueName } from '../helpers/fixtures';

test('should keep settings across a reload', async ({ page, request }) => {
  await page.goto('/settings');

  await page.getByRole('radiogroup', { name: 'Rating platform' }).getByRole('radio', { name: 'Chess.com' }).click();
  await page.getByRole('radiogroup', { name: 'Time control' }).getByRole('radio', { name: 'Rapid' }).click();
  await page.getByRole('radiogroup', { name: 'Piece animation' }).getByRole('radio', { name: 'Fast' }).click();
  await page.getByRole('radiogroup', { name: 'Winning threshold' }).getByRole('radio', { name: '+2.0' }).click();
  await page.getByRole('button', { name: 'Increase value' }).click();
  await page.getByRole('button', { name: 'Increase value' }).click();
  await page.getByRole('textbox', { name: 'Lichess username' }).fill('hero');
  await page.getByRole('textbox', { name: 'Lichess username' }).press('Enter');
  // each change saves on its own: wait until the last one landed before reloading
  await expect
    .poll(async () => (await (await request.get('/api/settings')).json()) as Record<string, unknown>)
    .toMatchObject({
      ratingSystem: 'chesscom',
      timeControl: 'rapid',
      animation: 'fast',
      winningThreshold: 2,
      dailyGoal: 12,
      lichessUsername: 'hero',
    });

  await page.reload();

  await expect(
    page.getByRole('radiogroup', { name: 'Rating platform' }).getByRole('radio', { name: 'Chess.com' }),
  ).toBeChecked();
  await expect(
    page.getByRole('radiogroup', { name: 'Time control' }).getByRole('radio', { name: 'Rapid' }),
  ).toBeChecked();
  await expect(
    page.getByRole('radiogroup', { name: 'Piece animation' }).getByRole('radio', { name: 'Fast' }),
  ).toBeChecked();
  await expect(
    page.getByRole('radiogroup', { name: 'Winning threshold' }).getByRole('radio', { name: '+2.0' }),
  ).toBeChecked();
  await expect(page.getByRole('status').filter({ hasText: /^12$/ })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Lichess username' })).toHaveValue('hero');
});

test('should keep the theme chosen in the top bar across a reload', async ({ page, request }) => {
  await page.goto('/settings');

  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  await expect
    .poll(async () => ((await (await request.get('/api/settings')).json()) as Record<string, unknown>).theme)
    .toBe('light');

  await page.reload();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Switch to dark theme' })).toBeVisible();
});

test('should export a repertoire as a PGN download', async ({ page, api }) => {
  const name = uniqueName('Exported');
  await api.importPgn(await api.createRepertoire(name, 'white'), '1. e4 e5 2. Nf3 Nc6 3. Bc4 *');
  await page.goto('/');

  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('tab', { name: 'Settings' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Download PGN' }).click(),
  ]);

  expect(download.suggestedFilename()).toBe(`${name}.pgn`);
  const pgn = readFileSync(await download.path(), 'utf8');
  expect(pgn).toContain('1. e4 e5 2. Nf3 Nc6 3. Bc4');
});
