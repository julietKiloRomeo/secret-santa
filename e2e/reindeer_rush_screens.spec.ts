import { test } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { rrBot, dismissGuide } from './helpers/rr_bot';

// Visual check only: saves desktop and phone screenshots of Reindeer Rush, at the start and mid-run.
const views = [
  { name: 'desktop', viewport: { width: 1280, height: 800 } },
  { name: 'phone', viewport: { width: 844, height: 390 } },
];

async function open(page, viewport) {
  await page.setViewportSize(viewport);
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

for (const v of views) {
  test(`reindeer rush screenshot ${v.name}`, async ({ page }) => {
    await open(page, v.viewport);
    // Start the run and jump once early, then capture before the first obstacle arrives.
    await page.keyboard.press('Space');
    await page.waitForTimeout(700);
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await page.screenshot({ path: `out/reindeer_rush_${v.name}.png`, fullPage: false });
  });

  test(`reindeer rush double-jump screenshot ${v.name}`, async ({ page }) => {
    await open(page, v.viewport);
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    await page.keyboard.down('Space');
    await page.waitForTimeout(250);
    await page.keyboard.up('Space');
    await page.keyboard.down('Space');
    await page.waitForTimeout(300); // near the top of the double jump, camera scrolled up
    await page.screenshot({ path: `out/reindeer_rush_${v.name}_jump.png`, fullPage: false });
    await page.keyboard.up('Space');
  });

  test(`reindeer rush mid-run screenshot ${v.name}`, async ({ page }) => {
    test.setTimeout(150000);
    await open(page, v.viewport);
    // Capture once a snowman or icicle is well on screen. Retries because the bot is not perfect.
    const inView = (x) => x > 260 && x < 520;
    const shown = (s) => s.snowmanX.some(inView) || s.icicles.some((c) => inView(c.x));
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await page.keyboard.press('Space');
      if (shown(await rrBot(page, { stop: shown }))) {
        await page.screenshot({ path: `out/reindeer_rush_${v.name}_mid.png`, fullPage: false });
        return;
      }
      await page.reload();
      await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
      await dismissGuide(page);
    }
    throw new Error('no obstacle came into view');
  });
}
