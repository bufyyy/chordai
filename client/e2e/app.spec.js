import { test, expect } from '@playwright/test';

const shareLink = (data) => `/?p=${encodeURIComponent(Buffer.from(JSON.stringify(data)).toString('base64'))}`;

test.beforeEach(async ({ page }) => {
  // Skip the first-visit walkthrough.
  await page.addInitScript(() => localStorage.setItem('chordai_onboarding_completed', 'true'));
});

test('generates a progression with the requested number of chords', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Model Ready')).toBeVisible({ timeout: 60_000 });

  await page.getByLabel('Chords').fill('5');
  await page.getByRole('button', { name: 'Generate progression' }).click();

  await expect(page.getByTestId('notation')).toHaveText(/^\|( \S+ \|){5}$/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Generate progression' })).toBeEnabled();
});

test('opens a share link, transposes it and keeps it across a reload', async ({ page }) => {
  await page.goto(shareLink({ c: ['A', 'D', 'E', 'F#m'], d: [2, 4, 4, 8], o: 3 }));
  const notation = page.getByTestId('notation');

  await expect(notation).toHaveText('| A | D | E | F#m |', { timeout: 60_000 });
  await expect(page).not.toHaveURL(/\?p=/);

  await page.getByRole('button', { name: 'Transpose down one semitone' }).click();
  await expect(notation).toHaveText('| Ab | C# | Eb | Fm |');

  await page.reload();
  await expect(notation).toHaveText('| Ab | C# | Eb | Fm |', { timeout: 60_000 });
});

test('continues a progression with the model, then undoes and redoes it', async ({ page }) => {
  await page.goto(shareLink({ c: ['C', 'G', 'Am', 'F'] }));
  const notation = page.getByTestId('notation');
  await expect(notation).toHaveText('| C | G | Am | F |', { timeout: 60_000 });

  await page.getByTestId('continue-2').click();
  await expect(notation).toHaveText(/^\| C \| G \| Am \| F( \| \S+){2} \|$/);
  const continued = await notation.textContent();

  await page.keyboard.press('Control+z');
  await expect(notation).toHaveText('| C | G | Am | F |');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(notation).toHaveText(continued);
});

test('rejects an unknown start chord without losing the progression', async ({ page }) => {
  await page.goto(shareLink({ c: ['C', 'G', 'Am', 'F'] }));
  const notation = page.getByTestId('notation');
  await expect(notation).toHaveText('| C | G | Am | F |', { timeout: 60_000 });

  await page.getByLabel(/Start chord/).fill('C9');
  await page.getByRole('button', { name: 'Generate progression' }).click();

  await expect(page.getByText(/isn't in the model's vocabulary/)).toBeVisible();
  await expect(notation).toHaveText('| C | G | Am | F |');
});

test('a broken share link shows an error instead of crashing', async ({ page }) => {
  await page.goto(shareLink({ c: [5, null] }));
  await expect(page.getByText('This share link is broken or contains unknown chords.')).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.getByRole('heading', { name: 'No progression yet' })).toBeVisible();
});

test('a modal locks the page behind it and Escape hands focus back', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Model Ready')).toBeVisible({ timeout: 60_000 });
  const settingsButton = page.getByRole('button', { name: 'Settings' });

  await settingsButton.click();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeFocused();
  await expect(page.locator('[inert]')).toHaveCount(1);
  await page.keyboard.press('l'); // library shortcut is paused behind a modal
  await expect(page.getByRole('dialog')).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('[inert]')).toHaveCount(0);
  await expect(settingsButton).toBeFocused();
});
