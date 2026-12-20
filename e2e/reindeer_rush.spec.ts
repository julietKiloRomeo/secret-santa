import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { rrBot, dismissGuide } from './helpers/rr_bot';

type Snap = { state: string; score: number; y: number; snowmen: number } | null;
const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot() as Snap);

test('the page opens with the guide card and the run waits for Start', async ({ page }) => {
  await loginAsPlaywright(page);
  await page.goto('/reindeer-rush');
  await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
  const guide = page.getByRole('dialog');
  await expect(guide.getByRole('heading')).toHaveText('Noget venter i mørket', { timeout: 15000 });
  await expect(guide.getByText('Sådan spiller du')).toBeVisible();
  const text = (await guide.textContent())!;
  expect(text).toContain('Noget venter på Rudolph i mørket');
  expect(text.toLowerCase()).not.toMatch(/mareridt|nightmare|achievement|badge/); // the nightmares stay a surprise
  await page.waitForTimeout(400); // the card ignores input for its first 250 ms
  await page.keyboard.press('Space'); // closes the card, like Pac-Santa, but does not also jump
  await expect(guide).toHaveCount(0);
  expect((await snap(page))?.state).toBe('ready');
  await page.keyboard.press('Space');
  await expect.poll(async () => (await snap(page))?.state).toBe('running');
});

test.describe('Reindeer Rush', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPlaywright(page);
    await page.route('**/api/scores/reindeer-rush', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { game: 'reindeer-rush', scores: [] } })
        : route.fulfill({ json: { success: true } }),
    );
    await page.goto('/reindeer-rush');
    await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
    await dismissGuide(page);
  });

  test('space starts the run and the score climbs', async ({ page }) => {
    await page.keyboard.press('Space');
    await expect.poll(async () => (await snap(page))?.state).toBe('running');
    await expect.poll(async () => (await snap(page))!.score, { timeout: 5000 }).toBeGreaterThan(0);
  });

  test('a jump lifts the reindeer off the ground', async ({ page }) => {
    await page.keyboard.press('Space');
    await expect.poll(async () => (await snap(page))?.state).toBe('running');
    await page.waitForTimeout(150);
    const before = (await snap(page))!.y;
    await page.keyboard.press('Space');
    await expect.poll(async () => (await snap(page))!.y).toBeLessThan(before - 20);
  });

  test('running into a snowman without dashing ends the run and shows the score screen', async ({ page }) => {
    // The bot clears pits and icicles but not snowmen. Another death (a missed pit) restarts the run.
    test.setTimeout(120000);
    let last;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      await page.keyboard.press('Space');
      last = await rrBot(page, { jumpSnowmen: false });
      if (last.deathReason === 'snowman') break;
      await page.reload();
      await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
      await dismissGuide(page);
    }
    expect(last.state).toBe('dead');
    expect(last.deathReason).toBe('snowman');
    await expect(page.locator('input.arcade-input')).toBeVisible({ timeout: 8000 });
  });
});
