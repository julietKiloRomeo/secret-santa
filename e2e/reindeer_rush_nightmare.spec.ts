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

  test('a lost nightmare pauses the run, then Rudolph runs on', async ({ page }) => {
    await page.keyboard.press('Space');
    await expect.poll(async () => (await snap(page)).state).toBe('running');
    const queued = (await snap(page)).nightmareQueue.length;
    await page.evaluate(() => (window as any).__rrDebug__.enterNightmare());
    await expect.poll(async () => (await snap(page)).state).toBe('nightmare');
    await page.waitForFunction(() => Boolean((window as any).__rrNightmare__));
    await page.evaluate(() => (window as any).__rrNightmare__.lose());
    await expect.poll(async () => (await snap(page)).state).toBe('running');
    const after = await snap(page);
    expect(after.nightmareQueue).toHaveLength(queued - 1);
    expect(after.escapes).toBe(0);
  });

  const wakeText = (page) =>
    page.evaluate(() => ({ visible: (window as any).__rrDebug__.scene.nightmareText.visible as boolean }));

  test('losing shows a scared wake-up card before the run resumes', async ({ page }) => {
    await page.keyboard.press('Space');
    await page.evaluate(() => (window as any).__rrDebug__.enterNightmare());
    await page.waitForFunction(() => Boolean((window as any).__rrNightmare__));
    await page.evaluate(() => (window as any).__rrNightmare__.lose());
    await expect
      .poll(async () => {
        const t = await page.evaluate(() => {
          const n = (window as any).__rrDebug__.scene.nightmareText;
          return n.visible ? n.text : '';
        });
        return t;
      })
      .toContain('skrig');
    expect((await snap(page)).escapes).toBe(0);
    await expect.poll(async () => (await wakeText(page)).visible, { timeout: 6000 }).toBe(false);
  });

  test('winning shows a rested wake-up card, progress and the badge toast', async ({ page }) => {
    await page.route('**/api/achievements', (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
        : route.continue(),
    );
    await page.keyboard.press('Space');
    await page.evaluate(() => (window as any).__rrDebug__.enterNightmare());
    await page.waitForFunction(() => Boolean((window as any).__rrNightmare__));
    await page.evaluate(() => (window as any).__rrNightmare__.win());
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const n = (window as any).__rrDebug__.scene.nightmareText;
          return n.visible ? n.text : '';
        }),
      )
      .toContain('udhvilet');
    expect(await page.evaluate(() => (window as any).__rrDebug__.scene.nightmareText.text)).toContain('1/3');
    await expect(page.locator('#achievement-hint')).toContainText('Mara');
    await expect.poll(async () => (await wakeText(page)).visible, { timeout: 6000 }).toBe(false);
    expect((await snap(page)).state).toBe('running');
  });
});
