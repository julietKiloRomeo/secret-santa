import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

type Snap = { state: string; y: number; grounded: boolean; ducking: boolean };
const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot() as Snap);

// Drives Phaser's pointer handlers through the DOM, like a finger on the canvas.
async function swipe(page, dx: number, dy: number) {
  const box = (await page.locator('#reindeer-canvas canvas').boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(x + (dx * i) / 5, y + (dy * i) / 5);
  return async () => page.mouse.up();
}

test.describe('Reindeer Rush touch swipes', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await loginAsPlaywright(page);
    await page.route('**/api/scores/reindeer-rush', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { game: 'reindeer-rush', scores: [] } })
        : route.fulfill({ json: { success: true } }),
    );
    await page.goto('/reindeer-rush');
    await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
    await dismissGuide(page);
    await page.keyboard.press('Space'); // start the run
    await expect.poll(async () => (await snap(page)).grounded, { timeout: 3000 }).toBe(true);
  });

  test('swipe down slides without jumping', async ({ page }) => {
    const y0 = (await snap(page)).y;
    const up = await swipe(page, 0, 80);
    const s = await snap(page);
    expect(s.ducking).toBe(true);
    expect(s.grounded).toBe(true);
    expect(s.y).toBeCloseTo(y0, 0);
    await up();
  });

  test('swipe right dashes without jumping', async ({ page }) => {
    const up = await swipe(page, 80, 0);
    await page.waitForTimeout(50);
    expect((await snap(page)).grounded).toBe(true);
    await up();
  });

  test('swipe up jumps, and a tap jumps on release', async ({ page }) => {
    const y0 = (await snap(page)).y;
    const up = await swipe(page, 0, -80);
    await expect.poll(async () => (await snap(page)).y).toBeLessThan(y0 - 20);
    await up();
    await expect.poll(async () => (await snap(page)).grounded, { timeout: 3000 }).toBe(true);
    const box = (await page.locator('#reindeer-canvas canvas').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect.poll(async () => (await snap(page)).grounded).toBe(false);
  });
});
