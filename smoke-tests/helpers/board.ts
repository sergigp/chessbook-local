import type { Page } from '@playwright/test';

/**
 * Plays `from`→`to` (e.g. `'e2', 'e4'`) by dragging the piece with the mouse, as a user does. The board
 * (chessground) has no accessible squares, so the squares are found from the board's box inside the "Board"
 * region; White is assumed at the bottom.
 */
export async function dragMove(page: Page, from: string, to: string): Promise<void> {
  const board = page.getByRole('region', { name: 'Board' }).locator('cg-board');
  const box = await board.boundingBox();
  if (!box) throw new Error('the board is not visible');
  const square = (name: string) => {
    const file = name.charCodeAt(0) - 'a'.charCodeAt(0);
    const rank = Number(name[1]) - 1;
    const size = box.width / 8;
    return { x: box.x + size * (file + 0.5), y: box.y + size * (7 - rank + 0.5) };
  };
  const start = square(from);
  const end = square(to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
}
