import type { Page } from '@playwright/test';

// A crude Reindeer Rush bot driven by window.__rrDebug__.snapshot(): hold-jumps at ledges, ducks under icicles,
// and (if jumpSnowmen) jumps snowmen. Runs until stop(snapshot) is true or the run ends; returns the last snapshot.
const X = 80; // REINDEER_X in reindeer_level.js
export const rrSnap = (page: Page) => page.evaluate(() => (window as any).__rrDebug__.snapshot());

export async function rrBot(
  page: Page,
  { jumpSnowmen = true, stop = (_s: any) => false, maxSteps = 1500 } = {},
) {
  const near = (x: number, w: number, d: number) => x + w > X - 20 && x < X + d;
  let s = await rrSnap(page);
  for (let i = 0; i < maxSteps && s.state !== 'dead' && !stop(s); i += 1) {
    const look = s.speed * 0.15;
    const under = s.platforms.find((p) => p.x <= X && p.x + p.w >= X);
    const ledge = !under || under.x + under.w < X + look;
    const snowman = jumpSnowmen && s.snowmanX.some((x) => near(x, 44, look));
    const icicle = s.icicles.some((c) => near(c.x, c.w, look * 0.6));
    if (icicle) await page.keyboard.down('ArrowDown');
    else await page.keyboard.up('ArrowDown');
    if (s.grounded && !icicle && (ledge || snowman)) {
      await page.keyboard.down('Space');
      await page.waitForTimeout(220);
      await page.keyboard.up('Space');
    }
    await page.waitForTimeout(20);
    s = await rrSnap(page);
  }
  await page.keyboard.up('ArrowDown');
  return s;
}

// The page opens with the guide card; the run waits until its Start button is clicked.
export async function dismissGuide(page: Page) {
  const guide = page.getByRole('dialog');
  await guide.getByRole('heading').waitFor({ timeout: 15000 });
  for (let i = 0; i < 40 && (await guide.count()); i += 1) {
    await guide.getByRole('button', { name: 'Start' }).click(); // the card ignores clicks for its first 250 ms
    await page.waitForTimeout(100);
  }
}
