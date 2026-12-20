import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

// The game canvas must cover the screen: no dark bands above/below (phone, landscape) or left/right (desktop).
const views = [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 844, height: 390 } },
];

for (const v of views) {
  test(`reindeer rush canvas fills the ${v.name} screen`, async ({ page }) => {
    await page.setViewportSize(v.viewport);
    await loginAsPlaywright(page);
    await page.route('**/api/scores/reindeer-rush', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { game: 'reindeer-rush', scores: [] } })
        : route.fulfill({ json: { success: true } }),
    );
    await page.goto('/reindeer-rush');
    await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
    await dismissGuide(page);
    const box = await page.locator('#reindeer-canvas canvas').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(v.viewport.height * 0.95);
    expect(box!.width).toBeGreaterThanOrEqual(v.viewport.width * 0.95);
  });
}
