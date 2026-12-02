import { dragMove } from '../helpers/board';
import { expect, test, uniqueName } from '../helpers/fixtures';
import type { Page } from '@playwright/test';

/** Waits until the session asks for White's move number `moveNumber` (the opponent's reply has been played). */
async function expectTurn(page: Page, moveNumber: number): Promise<void> {
  const moves = page.getByRole('list', { name: 'Moves' }).getByRole('listitem');
  await expect(moves.last()).toHaveText(new RegExp(`^${moveNumber}\\.\\s*＿$`));
}

test('should practice a due line with a right and a wrong move and show the summary', async ({ page, api }) => {
  const name = uniqueName('Practice');
  const id = await api.createRepertoire(name, 'white');
  await api.importPgn(id, '1. e4 e5 2. Nf3 Nc6 3. Bc4 *');
  await page.goto('/');

  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('link', { name: 'Continue learning (3 due)' }).click();

  await expect(page.getByRole('heading', { name: 'Practicing moves' })).toBeVisible();
  await expect(page.getByText('Play your first move on the board.')).toBeVisible();
  await expectTurn(page, 1);
  await dragMove(page, 'e2', 'e4');
  await expect(page.getByLabel('1 correct')).toBeVisible();

  await expectTurn(page, 2);
  await dragMove(page, 'd2', 'd4');
  await expect(page.getByText('That’s not your repertoire move. Try again.')).toBeVisible();
  await expect(page.getByLabel('1 wrong')).toBeVisible();
  // the wrong move stays on the board for a moment before it is taken back; until then the board takes no move
  await expect(async () => {
    await dragMove(page, 'g1', 'f3');
    await expect(page.getByLabel('2 correct')).toBeVisible({ timeout: 1_000 });
  }).toPass();

  await expectTurn(page, 3);
  await dragMove(page, 'f1', 'c4');
  await expect(page.getByLabel('3 correct')).toBeVisible();
  // the missed move is asked again at the end
  await expect(page.getByTitle('Moves still due in this session')).toHaveText(/1\s*Due/);
  await expectTurn(page, 2);
  await dragMove(page, 'g1', 'f3');

  await expect(page.getByRole('heading', { name: 'Practice complete!' })).toBeVisible();
  await expect(page.getByText('You practiced 3 moves.')).toBeVisible();
  await expect(page.getByText('You got 2 moves right on the first try (67%).')).toBeVisible();
});
