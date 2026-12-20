import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

type Snap = { state: string; escapes: number };
const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot() as Snap);
const hook = (page) => page.evaluate(() => (window as any).__rrNightmare__?.kind ?? null);

test.describe('Reindeer Rush flappy nightmare', () => {
  let posted: string[];

  test.beforeEach(async ({ page }) => {
    posted = [];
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
    await page.evaluate(() => (window as any).__rrDebug__.enterNightmare('flappy'));
    await expect.poll(() => hook(page), { timeout: 5000 }).toBe('flappy');
    expect((await snap(page)).state).toBe('nightmare');
    const active = await page.evaluate(() =>
      (window as any).__rrDebug__.scene.scene.isActive('nightmare-flappy'),
    );
    expect(active).toBe(true);
  });

  test('losing returns to the run without an escape', async ({ page }) => {
    await page.evaluate(() => (window as any).__rrNightmare__.lose());
    await expect.poll(async () => (await snap(page)).state, { timeout: 5000 }).toBe('running');
    expect(await hook(page)).toBeNull();
    expect((await snap(page)).escapes).toBe(0);
    await page.waitForTimeout(300);
    expect(posted).toEqual([]);
  });

  test('winning counts an escape and posts the first nightmare achievement', async ({ page }) => {
    await page.evaluate(() => (window as any).__rrNightmare__.win());
    await expect.poll(async () => (await snap(page)).state, { timeout: 5000 }).toBe('running');
    expect(await hook(page)).toBeNull();
    expect((await snap(page)).escapes).toBe(1);
    await expect.poll(() => posted).toContain('reindeer-rush:nightmares:1');
  });
});
