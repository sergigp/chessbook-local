import { expect, test } from '../helpers/fixtures';

test('should sync games from Lichess and Chess.com and review an opening mistake', async ({ page, api }) => {
  // the stub knows any "hero-…" player (see stubs/external-services.ts): a name of its own keeps this test's games
  // apart from an earlier run on the same server
  const username = `hero-${Math.random().toString(36).slice(2, 8)}`;
  await api.importPgn(await api.repertoireId('White openings'), '1. e4 e5 2. Nf3 Nc6 3. Bc4 *');
  await page.goto('/settings');
  for (const account of ['Chess.com username', 'Lichess username']) {
    await page.getByRole('textbox', { name: account }).fill(username);
    await page.getByRole('textbox', { name: account }).press('Enter');
  }

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My games' }).click();
  await expect(page.getByText(`${username} on Lichess, ${username} on Chess.com`)).toBeVisible();
  await page.getByRole('button', { name: 'Sync games' }).first().click();

  // 3 Chess.com + 3 Lichess games; two leave the White repertoire (1.d4 instead of 1.e4, 3.Bb5 instead of 3.Bc4)
  await expect(page.getByRole('status').filter({ hasText: /6 new games: 2 mistakes/ })).toBeVisible();
  const mistakes = page.getByRole('list', { name: 'Mistakes' });
  await expect(
    mistakes.getByRole('button', { name: /vs villain2 .*You played d4, your repertoire says e4/ }),
  ).toBeVisible();
  await mistakes.getByRole('button', { name: /vs rival1 .*You played Bb5, your repertoire says Bc4/ }).click();

  const board = page.getByRole('region', { name: 'Board' });
  await expect(board.getByText(/You played Bb5\s*Your repertoire: Bc4/)).toBeVisible();
  await expect(board.getByRole('link', { name: 'Open the game on Lichess' })).toHaveAttribute(
    'href',
    'https://lichess.org/hero0001',
  );

  await page.getByRole('tab', { name: 'Performance' }).click();
  await expect(page.getByRole('list', { name: 'Performance by opening' })).toBeVisible();
});
