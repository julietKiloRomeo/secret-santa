import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

type Snap = { state: string; escapes: number };
const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot() as Snap);

test('Pac nightmare: escaping returns to the run and posts the first nightmare tier', async ({ page }) => {
  const posted: string[] = [];
  await page.route('**/api/achievements', async (route) => {
    if (route.request().method() === 'POST') {
      posted.push(route.request().postDataJSON().achievement_id);
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    }
    return route.continue();
  });
  await loginAsPlaywright(page);
  await page.goto('/reindeer-rush');
  await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
  await dismissGuide(page);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await snap(page)).state).toBe('running');

  await page.evaluate(() => (window as any).__rrDebug__.enterNightmare('pac'));
  await page.waitForFunction(() => (window as any).__rrNightmare__?.kind === 'pac');
  expect((await snap(page)).state).toBe('nightmare');

  await page.evaluate(() => (window as any).__rrNightmare__.win());
  await expect.poll(async () => (await snap(page)).state).toBe('running');
  expect((await snap(page)).escapes).toBe(1);
  expect(await page.evaluate(() => (window as any).__rrNightmare__)).toBeUndefined();
  await expect.poll(() => posted).toContain('reindeer-rush:nightmares:1');
});
