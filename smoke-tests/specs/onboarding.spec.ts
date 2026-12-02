import { expect, test } from '../helpers/fixtures';

test.use({ onboarded: false });

test('should onboard a first-time user and land on home with the moves they added', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByRole('heading', { name: 'What’s your rating?' })).toBeVisible();
  await page.getByRole('radio', { name: 'Rapid' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('heading', { name: 'Let’s add your first move' })).toBeVisible();
  const candidates = page.getByRole('list', { name: 'Candidate moves' });
  await candidates.getByRole('button', { name: /^e4 / }).click();
  await expect(page.getByLabel('1 of 4 moves added')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Choose a response to 1…e5' })).toBeVisible();
  await candidates.getByRole('button', { name: /^Nf3 / }).click();
  await expect(page.getByLabel('2 of 4 moves added')).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: '2 moves to practice' })).toBeVisible();
  await expect(page.getByRole('link', { name: /White openings 2 moves saved/ })).toBeVisible();

  await page.reload();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Your repertoires' })).toBeVisible();
});
