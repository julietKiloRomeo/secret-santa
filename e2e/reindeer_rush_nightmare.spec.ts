import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';

type Snap = { state: string; escapes: number; nightmareQueue: string[] };
const snap = (page) => page.evaluate(() => (window as any).__rrDebug__.snapshot() as Snap);

test.describe('Reindeer Rush nightmares', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPlaywright(page);
    await page.goto('/reindeer-rush');
    await page.waitForFunction(() => Boolean((window as any).__rrDebug__));
  });

  test('the start hint teases the dark without naming nightmares', async ({ page }) => {
    const text = await page.evaluate(() => (window as any).__rrDebug__.scene.hint.text as string);
    expect(text).toContain('Noget venter på Rudolph i mørket');
    expect(text).toContain('Tryk for at hoppe');
    expect(text.toLowerCase()).not.toMatch(/mareridt|nightmare|achievement|badge/);
    await expect(page.locator('#achievement-hint')).toBeAttached();
  });

  test('the placeholder nightmare pauses the run, then Rudolph runs on', async ({ page }) => {
    await page.keyboard.press('Space');
    await expect.poll(async () => (await snap(page)).state).toBe('running');
    const queued = (await snap(page)).nightmareQueue.length;
    await page.evaluate(() => (window as any).__rrDebug__.enterNightmare());
    await expect.poll(async () => (await snap(page)).state).toBe('nightmare');
    await expect.poll(async () => (await snap(page)).state, { timeout: 5000 }).toBe('running');
    const after = await snap(page);
    expect(after.nightmareQueue).toHaveLength(queued - 1);
    expect(after.escapes).toBe(0);
  });
});
