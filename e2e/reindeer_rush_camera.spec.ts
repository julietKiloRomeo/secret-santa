import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

// The vertical camera keeps a held + double jump on a landscape phone below the "← Spil" button.
test.use({ viewport: { width: 844, height: 390 } });

const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot());

test('held and double jump stay below the back button', async ({ page }) => {
  await loginAsPlaywright(page);
  await page.route('**/api/scores/reindeer-rush', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { game: 'reindeer-rush', scores: [] } })
      : route.fulfill({ json: { success: true } }),
  );
  await page.goto('/reindeer-rush');
  await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
  await dismissGuide(page);
  const canvas = page.locator('#reindeer-canvas canvas');
  const box = (await canvas.boundingBox())!;
  const designH = await canvas.evaluate((c: HTMLCanvasElement) => c.height);
  const k = box.height / designH; // CSS px per design px
  const back = (await page.locator('.game-back').boundingBox())!;

  await page.keyboard.press('Space'); // start the run
  await page.waitForTimeout(300);
  await page.keyboard.down('Space');
  await page.waitForTimeout(250);
  await page.keyboard.up('Space');
  await page.keyboard.down('Space'); // double jump near the top
  await page.waitForTimeout(250);
  await page.keyboard.up('Space');

  let minCam = 0;
  let minTop = Infinity;
  let maxFoot = -Infinity;
  for (let i = 0; i < 40; i += 1) {
    const s = await snap(page);
    if (s.state === 'dead') break;
    if (!s.grounded) {
      minCam = Math.min(minCam, s.camY);
      const foot = box.y + (s.y - s.camY) * k;
      minTop = Math.min(minTop, foot - 48 * 1.8 * k); // drawn height = standing hitbox * 1.8
      maxFoot = Math.max(maxFoot, foot);
    }
    await page.waitForTimeout(25);
  }
  expect(minCam).toBeLessThan(0);
  expect(minTop).toBeGreaterThan(back.y + back.height);
  expect(maxFoot).toBeLessThanOrEqual(box.y + box.height);
});
