import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

// Phones play Reindeer Rush in landscape: portrait shows a rotate overlay and the run cannot start.
const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot());

async function open(page) {
  await loginAsPlaywright(page);
  await page.route('**/api/scores/reindeer-rush', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { game: 'reindeer-rush', scores: [] } })
      : route.fulfill({ json: { success: true } }),
  );
  await page.goto('/reindeer-rush');
  await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
  await dismissGuide(page);
}

test.describe('portrait phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('shows the rotate overlay and does not start the run', async ({ page }) => {
    await open(page);
    await expect(page.getByText('Drej telefonen')).toBeVisible();
    await page.touchscreen.tap(195, 422);
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    expect((await snap(page)).state).toBe('ready');
  });

  test('rotating to landscape hides the overlay and rebuilds a full-screen world', async ({ page }) => {
    await open(page);
    const rebuilt = page.waitForEvent('framenavigated'); // the rotation reloads the page to rebuild the world
    await page.setViewportSize({ width: 844, height: 390 });
    await rebuilt;
    await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
    await dismissGuide(page);
    await expect(page.getByText('Drej telefonen')).toBeHidden();
    await expect
      .poll(async () => (await page.locator('#reindeer-canvas canvas').boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(390 * 0.95);
    await expect(page.locator('#reindeer-canvas canvas')).toHaveCount(1);
    await page.touchscreen.tap(422, 195);
    await expect.poll(async () => (await snap(page)).state).toBe('running');
  });
});

test.describe('landscape phone', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });

  test('hides the overlay and the canvas fills the screen', async ({ page }) => {
    await open(page);
    await expect(page.getByText('Drej telefonen')).toBeHidden();
    const box = await page.locator('#reindeer-canvas canvas').boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(844 * 0.95);
    expect(box!.height).toBeGreaterThanOrEqual(390 * 0.95);
  });
});

test('desktop has no rotate overlay', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  await expect(page.getByText('Drej telefonen')).toBeHidden();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await snap(page)).state).toBe('running');
});

test.describe('iPhone Safari', () => {
  test.use({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });

  test('shows the add-to-home-screen hint once', async ({ page }) => {
    await open(page);
    await expect(page.locator('#status')).toHaveText(/Føj til hjemmeskærm/);
    await page.touchscreen.tap(422, 195);
    await expect(page.locator('#status')).toHaveText('');
    await page.reload();
    await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
    await expect(page.locator('#status')).toHaveText('');
  });
});

test('non-iPhone browsers do not show the iPhone hint', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await open(page);
  await expect(page.locator('#status')).toHaveText('');
});
