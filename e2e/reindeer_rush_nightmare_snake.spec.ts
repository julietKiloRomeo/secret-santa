import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';
import { dismissGuide } from './helpers/rr_bot';

type Snap = { state: string; escapes: number };
const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot() as Snap);

test('the snake nightmare can be escaped, the run resumes and the first tier is posted', async ({ page }) => {
  const posted: string[] = [];
  await page.route('**/api/achievements', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posted.push(route.request().postDataJSON().achievement_id);
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await loginAsPlaywright(page);
  await page.goto('/reindeer-rush');
  await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
  await dismissGuide(page);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await snap(page)).state).toBe('running');

  await page.evaluate(() => (window as any).__rrDebug__.enterNightmare('snake'));
  await page.waitForFunction(() => (window as any).__rrNightmare__?.kind === 'snake');
  const scene = await page.evaluate(() => {
    const s = (window as any).__rrDebug__.scene.scene.get('nightmare-snake');
    return { active: s.scene.isActive(), segments: s.segs.length, banner: s.banner.text };
  });
  expect(scene.active).toBe(true);
  expect(scene.segments).toBeGreaterThan(20);
  expect(scene.banner.toLowerCase()).not.toContain('mareridt');

  await page.evaluate(() => (window as any).__rrNightmare__.win());
  await expect.poll(async () => (await snap(page)).state).toBe('running');
  expect((await snap(page)).escapes).toBe(1);
  expect(await page.evaluate(() => 'kind' in ((window as any).__rrNightmare__ ?? {}))).toBe(false);
  await expect.poll(() => posted).toContain('reindeer-rush:nightmares:1');
});
