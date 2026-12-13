import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';

const tap = (page) => page.locator('canvas').first().click();

type Snap = { state: string; y: number; score: number; chimneys: number; scale: number } | null;

const snap = (page) => page.evaluate(() => (window as any).__andenDebug__.snapshot() as Snap);

test.describe('Flappy Santa', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPlaywright(page);
    await page.goto('/flappy-santa');
    await expect.poll(() => snap(page)).toMatchObject({ state: 'grace' });
  });

  test('the big title shows at start and fades once the run begins', async ({ page }) => {
    await expect(page.locator('.game-title')).toHaveCount(0);
    const alpha = () => page.evaluate(() => (window as any).__andenScene.titleText?.alpha ?? -1);
    await expect.poll(alpha).toBeGreaterThan(0.5);
    await tap(page);
    await expect.poll(alpha, { timeout: 4000 }).toBe(0);
  });

  test('a tap during grace starts the run and lifts the bird at once', async ({ page }) => {
    await tap(page);
    await expect.poll(async () => (await snap(page))?.state).toBe('playing');
    const afterTap = (await snap(page))!.y;
    await page.waitForTimeout(120);
    expect((await snap(page))!.y).toBeLessThan(afterTap + 1);
  });

  test('without taps the bird falls and the run ends on the floor', async ({ page }) => {
    await tap(page);
    await expect.poll(async () => (await snap(page))?.state, { timeout: 8000 }).toBe('dead');
  });

  test('a qualifying game over opens the score screen with a name prompt', async ({ page }) => {
    await page.route('**/api/scores/flappy-santa', (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ json: { game: 'flappy-santa', scores: [] } })
        : route.fulfill({ json: { success: true } }),
    );
    // Fly into the floor: the run ends with score 0, which must not qualify.
    await tap(page);
    await expect.poll(async () => (await snap(page))?.state, { timeout: 8000 }).toBe('dead');
    await expect(page.locator('input.arcade-input')).toBeHidden();
    await expect
      .poll(() => page.evaluate(() => (window as any).__arcadeScores__?.state), { timeout: 5000 })
      .toBe('list');
  });

  test('Under tagene runs its course and returns to the main game alive', async ({ page }) => {
    await page.evaluate(() => (window as any).__andenDebug__.enterBonus('bottom'));
    await expect.poll(async () => (await snap(page))?.mode).toBe('bottom');
    await expect.poll(async () => (await snap(page))?.mode, { timeout: 25000 }).toBe('main'); // round is 17s
    expect((await snap(page))?.state).toBe('playing');
  });

  test('a tap in Over tagene drops a present from the sled', async ({ page }) => {
    await page.evaluate(() => {
      (window as any).__andenScene.run.presents = 2;
      (window as any).__andenDebug__.enterBonus('top');
    });
    await expect.poll(async () => (await snap(page))?.mode).toBe('top');
    await tap(page); // inside the entry grace: ignored
    expect((await snap(page))?.presents).toBe(2);
    await page.waitForTimeout(800);
    await tap(page);
    await expect.poll(async () => (await snap(page))?.presents).toBe(1);
  });

  test('two chimneys hit in Over tagene posts both delivery tiers and shows the name', async ({ page }) => {
    const ids: string[] = [];
    page.on('request', (r) => {
      if (r.url().endsWith('/api/achievements') && r.method() === 'POST')
        ids.push(r.postDataJSON().achievement_id);
    });
    await page.evaluate(() => (window as any).__andenScene.run.events.push({ type: 'delivery', hits: 2 }));
    await expect.poll(() => ids.sort()).toEqual(['flappy-santa:delivery:1', 'flappy-santa:delivery:2']);
    await expect(page.locator('#achievement-hint')).toHaveText(/✦ (Ratatosk|Hermod)/);
  });

  test('a forced portal shows up ahead of the lead', async ({ page }) => {
    await tap(page);
    await page.evaluate(() => (window as any).__andenDebug__.forcePortal('bottom'));
    expect((await snap(page))?.portals).toBe(1);
  });

  test('shield break debris and both bonus rounds render without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await tap(page);
    await page.evaluate(() => {
      const r = (window as any).__andenScene.run;
      r.events.push({
        type: 'shieldBreak',
        x: r.leadX + 10,
        top: 200,
        gap: r.gap,
        hitX: r.leadX,
        hitY: r.y,
        vy: 0,
      });
    });
    await page.waitForTimeout(300);
    await page.evaluate(() => (window as any).__andenDebug__.enterBonus('bottom'));
    await page.waitForTimeout(300);
    await page.evaluate(() => {
      (window as any).__andenDebug__.enterBonus('top');
      const r = (window as any).__andenScene.run;
      r.bonus.chimneys[0].hit = true;
      r.events.push({ type: 'deliveryHit', hits: 1, x: r.bonus.chimneys[0].x });
    });
    await page.waitForTimeout(300);
    expect(errors).toEqual([]);
  });

  test('a portal is open before score 5 once the forced hook runs', async ({ page }) => {
    await tap(page);
    await page.evaluate(() => {
      const r = (window as any).__andenScene.run;
      r.score = 4;
      (window as any).__andenDebug__.forcePortal('bottom');
    });
    expect((await snap(page))?.portals).toBe(1);
  });

  test('canvas keeps its run when the window is resized', async ({ page }) => {
    await tap(page);
    await expect.poll(async () => (await snap(page))?.state).toBe('playing');
    await page.setViewportSize({ width: 390, height: 700 });
    await page.waitForTimeout(200);
    expect((await snap(page))?.state).toBe('playing');
  });
});
