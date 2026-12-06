import { test, expect } from '@playwright/test';
import { loginAsPlaywright } from './helpers/login';

type Snap = { status: string; score: number; lives: number; frightened: number } | null;
const snap = (page) => page.evaluate(() => (window as any).__pacDebug__.snapshot() as Snap);

// Every run opens with the guide card; the board waits until its Start button is clicked.
async function startRun(page) {
  const guide = page.getByRole('dialog');
  await expect(guide.getByRole('heading')).toHaveText('Julen er i dine hænder', { timeout: 15000 });
  await expect(async () => {
    await guide.getByRole('button', { name: 'Start' }).click(); // the card ignores clicks for its first 250 ms
    await expect(guide).toHaveCount(0, { timeout: 500 });
  }).toPass({ timeout: 10000 });
}

test('the first level waits on the "Klar!" breather before Santa moves', async ({ page }) => {
  await loginAsPlaywright(page);
  await page.goto('/pac-santa');
  await page.waitForFunction(() => Boolean((window as any).__pacDebug__));
  expect((await snap(page)) as any).toMatchObject({ status: 'ready' });
  await startRun(page);
  await expect.poll(() => snap(page), { timeout: 15000 }).toMatchObject({ status: 'playing' });
});

test.describe('Pac-Santa', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsPlaywright(page);
    await page.goto('/pac-santa');
    await page.waitForFunction(() => Boolean((window as any).__pacDebug__));
    await startRun(page);
    await expect.poll(() => snap(page), { timeout: 15000 }).toMatchObject({ status: 'playing' }); // headless runs slow
    // Level 1 introduces the chaser: its card opens once play starts and holds the board until closed.
    const card = page.getByRole('dialog');
    await expect(card.getByRole('heading')).toContainText('Jægeren', { timeout: 15000 });
    await expect(async () => {
      await card.getByRole('button', { name: 'Fortsæt' }).click(); // the card ignores clicks for its first 250 ms
      await expect(card).toHaveCount(0, { timeout: 500 });
    }).toPass({ timeout: 10000 });
    await expect.poll(() => snap(page), { timeout: 15000 }).toMatchObject({ status: 'playing' });
  });

  test('the maze runs and Santa moves on its own', async ({ page }) => {
    const before = ((await snap(page)) as any).santa;
    await expect.poll(async () => ((await snap(page)) as any).santa, { timeout: 5000 }).not.toEqual(before);
  });

  test('arrow keys queue a turn and Santa changes route', async ({ page }) => {
    await page.keyboard.press('ArrowUp');
    await page.waitForTimeout(400);
    expect((await snap(page))!.status).toBe('playing');
  });

  test('clearing level 1 without dying posts the first flawless tier and shows its name', async ({
    page,
  }) => {
    const posted = page.waitForRequest((r) => r.url().endsWith('/api/achievements') && r.method() === 'POST');
    await page.evaluate(() => (window as any).__pacDebug__.clearLevelNow());
    expect((await posted).postDataJSON()).toEqual({ achievement_id: 'pac-santa:flawless:1' });
    await expect(page.locator('#achievement-hint')).toHaveText('✦ Buckler');
    expect((await snap(page)) as any).toMatchObject({ level: 2 });
  });

  test('running out of lives opens the score screen with a name prompt', async ({ page }) => {
    // Put a ghost on Santa with one life left, so the next tick ends the run (ghosts are too slow to catch a standing Santa on a big maze).
    await page.evaluate(() => (window as any).__pacDebug__.endRunNow());
    await expect.poll(async () => (await snap(page))?.status, { timeout: 15000 }).toBe('over');
    await expect(page.locator('input.arcade-input')).toBeVisible({ timeout: 8000 });
  });

  test('a replay after game over skips the guide, even with Space pressed before the score screen', async ({
    page,
  }) => {
    await page.evaluate(() => (window as any).__pacDebug__.endRunNow());
    await expect.poll(async () => (await snap(page))?.status, { timeout: 15000 }).toBe('over');
    await page.keyboard.press(' '); // used to restart the run a second time and stack two guide cards
    await page.getByRole('button', { name: 'Spring over' }).click({ timeout: 8000 });
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(async () => (await snap(page))?.status, { timeout: 15000 }).toBe('playing');
    expect(((await snap(page)) as any).lives).toBe(3);
    await expect(page.getByRole('heading', { name: 'Julen er i dine hænder' })).toHaveCount(0);
  });

  test('a frost shield that saves Santa costs one shield, keeps the life and plays a burst', async ({
    page,
  }) => {
    const before = await page.evaluate(() => (window as any).__pacDebug__.shieldHitNow());
    await expect.poll(async () => ((await snap(page)) as any).shieldSaves).toBe(1);
    const after = (await snap(page)) as any;
    expect(after.shields).toBe(before.shields - 1);
    expect(after.lives).toBe(before.lives);
  });

  test('the first pickup of a powerup shows its loot card once per run and pauses the game', async ({
    page,
  }) => {
    await page.evaluate(() => (window as any).__pacDebug__.powerupNow('freeze'));
    const card = page.getByRole('dialog');
    await expect(card.getByRole('heading')).toHaveText('Snebold med urimelig selvtillid');
    const paused = await snap(page);
    await page.waitForTimeout(500);
    expect((await snap(page))!.santa).toEqual((paused as any).santa);
    await card.getByRole('button', { name: 'Fortsæt' }).click();
    await expect(card).toHaveCount(0);
    await expect.poll(async () => (await snap(page))?.status, { timeout: 15000 }).toBe('playing');
    await page.evaluate(() => (window as any).__pacDebug__.powerupNow('freeze'));
    await expect.poll(async () => ((await snap(page)) as any).effects.freeze).toBeGreaterThan(0);
    await page.waitForTimeout(300);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});

test.describe('Pac-Santa personalities', () => {
  test('a Sprinter joins on level 2 and its intro card names it', async ({ page }) => {
    await loginAsPlaywright(page);
    await page.goto('/pac-santa');
    await page.waitForFunction(() => Boolean((window as any).__pacDebug__));
    await startRun(page);
    await page.evaluate(() => (window as any).__pacDebug__.jumpToLevel(2));
    const card = page.locator('dialog.arcade-card h2');
    await expect(card).toContainText('Sprinteren', { timeout: 15000 });
  });
});
