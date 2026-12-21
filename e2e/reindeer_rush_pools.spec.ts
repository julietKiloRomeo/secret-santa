import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

// Creating sprites mid-run causes frame hitches, so the view builds its pools up front and reuses them.
const poolSizes = (page) =>
  page.evaluate(() => {
    const s = (window as any).__rrDebug__.scene;
    return {
      platforms: s.platformParts.length,
      caves: s.caveImgs.length,
      signs: s.signTexts.length,
      snowmen: s.snowmanImgs.length,
      icicles: s.icicleImgs.length,
      presents: s.presentImgs.length,
    };
  });

test('reindeer rush builds its sprite pools at start and does not grow them during a fast run', async ({
  page,
}) => {
  test.setTimeout(60000);
  await loginAsPlaywright(page);
  await page.route('**/api/scores/reindeer-rush', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { game: 'reindeer-rush', scores: [] } })
      : route.fulfill({ json: { success: true } }),
  );
  await page.goto('/reindeer-rush');
  await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
  await dismissGuide(page);
  const before = await poolSizes(page);
  for (const n of Object.values(before)) expect(n).toBeGreaterThan(1);

  await page.keyboard.press('Space');
  await page.evaluate(() => {
    const r = (window as any).__rrDebug__.scene.run;
    r.safe = 1e9; // no deaths: just scroll through lots of level
    r.nightmareQueue.length = 0;
    r.distance = 2000;
  });
  await page.waitForTimeout(8000);
  expect(await poolSizes(page)).toEqual(before);
});
