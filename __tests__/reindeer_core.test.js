import {
  createRun,
  tick,
  jump,
  duck,
  dash,
  STEP,
  REINDEER_X,
  jumpHeight,
  speedFor,
  releaseJump,
  PRESENT_BONUS,
  DASH_COOLDOWN,
  SPEED_START,
  SPEED_MAX,
  SLIDE_DIST,
  swipeAction,
} from '../static/reindeer_core';
import { SNOWMAN_W, SNOWMAN_H } from '../static/reindeer_level';

const W = 640;
const H = 260;

// Advance the simulation by simulated seconds.
const run = (r, seconds) => {
  for (let i = 0; i < seconds / STEP; i++) {
    tick(r, STEP);
    if (r.state === 'dead') break;
  }
  return r;
};

test('the reindeer starts on the ground and a jump leaves it', () => {
  const r = createRun({ width: W, height: H, rand: () => 0.5 });
  expect(r.grounded).toBe(true);
  jump(r);
  run(r, 0.1);
  expect(r.y).toBeLessThan(r.groundY - 20);
});

test('a held jump is higher than a tap', () => {
  expect(jumpHeight(true)).toBeGreaterThan(jumpHeight(false));
});

test('the reindeer lands back on the ground after a jump', () => {
  const r = createRun({ width: W, height: H, rand: () => 0.5 });
  jump(r);
  run(r, 1.2);
  expect(r.grounded).toBe(true);
  expect(r.y).toBeCloseTo(r.groundY, 0);
});

test('speed starts gentle, rises with distance and is capped low', () => {
  expect(speedFor(0)).toBe(SPEED_START);
  expect(SPEED_START).toBeLessThanOrEqual(320);
  expect(speedFor(0)).toBeLessThan(speedFor(500));
  expect(speedFor(100000)).toBe(SPEED_MAX);
  expect(SPEED_MAX).toBeLessThanOrEqual(720);
  // Gentle: still well below the cap after 500 points.
  expect(speedFor(500)).toBeLessThan(SPEED_MAX - 150);
});

test('a dash is not a free escape: it is only possible off cooldown', () => {
  const r = createRun({ width: W, height: H, rand: () => 0.5 });
  jump(r);
  dash(r);
  const cooldown = r.dashCooldown;
  dash(r);
  expect(r.dashCooldown).toBe(cooldown);
});

// The gap-jumping bot lives in reindeer_level.test.js and plays by the reach model.

test('a snowman is a real obstacle: running into one without a dash ends the run', () => {
  const r = createRun({ width: W, height: H, rand: () => 0.5 });
  jump(r);
  run(r, 0.1);
  r.snowmen.push({ x: REINDEER_X, y: r.groundY, w: 40, h: 60, alive: true });
  run(r, 0.05);
  expect(r.state).toBe('dead');
  expect(r.deathReason).toBe('snowman');
});

test('a snowman is taller than a standing reindeer: ducking does not pass it, a held jump clears it', () => {
  expect(SNOWMAN_H).toBeGreaterThan(48); // standing hitbox height
  const snowman = (r) => ({
    x: REINDEER_X + 90,
    y: r.groundY,
    w: SNOWMAN_W * r.scale,
    h: SNOWMAN_H * r.scale,
    alive: true,
  });
  const ducked = onFlat();
  duck(ducked);
  ducked.snowmen.push(snowman(ducked));
  for (let i = 0; i < 0.5 / STEP; i++) tick(ducked, STEP);
  expect(ducked.deathReason).toBe('snowman');

  const held = onFlat();
  held.snowmen.push(snowman(held));
  jump(held, true);
  for (let i = 0; i < 1 / STEP; i++) tick(held, STEP);
  expect(held.state).toBe('running');
});

test('a taller world keeps the design physics scale when scale is passed explicitly', () => {
  const r = createRun({ width: 640, height: 400, scale: 1, rand: () => 0.5 });
  expect(r.scale).toBe(1);
  jump(r, true);
  expect(r.vy).toBe(-jumpHeight(true));
  const tall = createRun({ width: 640, height: 520, scale: 2, rand: () => 0.5 });
  jump(tall, true);
  expect(tall.vy).toBe(-2 * jumpHeight(true));
});

test('without an explicit scale the physics scale follows the world height', () => {
  const r = createRun({ width: 640, height: 520, rand: () => 0.5 });
  expect(r.scale).toBe(2);
});

// Peak height above the takeoff line, in design px.
const peakOf = (r, during) => {
  const start = r.y;
  let peak = 0;
  for (let i = 0; i < 1.2 / STEP; i++) {
    during?.(i);
    tick(r, STEP);
    peak = Math.max(peak, start - r.y);
  }
  return peak;
};
const onFlat = () => {
  const r = createRun({ width: W, height: H, seed: 1 });
  r.state = 'running';
  r.platforms = [{ x: 0, y: r.groundY, w: 1e6 }];
  r.snowmen = [];
  r.icicles = [];
  r.presents = [];
  return r;
};

test('a held jump rises higher than a tap, and releasing early cuts the rise', () => {
  const held = onFlat();
  jump(held, true);
  const tap = onFlat();
  jump(tap, false);
  const early = onFlat();
  jump(early, true);
  const hHeld = peakOf(held);
  const hTap = peakOf(tap);
  const hEarly = peakOf(early, (i) => i === 3 && releaseJump(early));
  expect(hHeld).toBeGreaterThan(hTap + 40);
  expect(hEarly).toBeGreaterThan(hTap);
  expect(hEarly).toBeLessThan(hHeld - 20);
});

test('releasing after the peak changes nothing', () => {
  const a = onFlat();
  jump(a, true);
  for (let i = 0; i < 0.5 / STEP; i++) tick(a, STEP);
  const vy = a.vy;
  expect(vy).toBeGreaterThan(0);
  releaseJump(a);
  expect(a.vy).toBe(vy);
});

test('an icicle kills a standing reindeer and a ducked one passes under it; a dash does not help', () => {
  const ice = (r) => ({
    x: REINDEER_X + 4,
    y: r.groundY - 62 * r.scale,
    w: 80,
    h: 24 * r.scale,
    alive: true,
  });
  const standing = onFlat();
  standing.icicles.push(ice(standing));
  for (let i = 0; i < 0.2 / STEP; i++) tick(standing, STEP);
  expect(standing.state).toBe('dead');
  expect(standing.deathReason).toBe('icicle');

  const dashing = onFlat();
  dashing.icicles.push(ice(dashing));
  dash(dashing);
  for (let i = 0; i < 0.2 / STEP; i++) tick(dashing, STEP);
  expect(dashing.deathReason).toBe('icicle');

  const ducked = onFlat();
  ducked.icicles.push(ice(ducked));
  duck(ducked);
  for (let i = 0; i < 0.5 / STEP; i++) tick(ducked, STEP);
  expect(ducked.state).toBe('running');
});

test('a tap slides a fixed distance, then Rudolph stands up again by himself', () => {
  const r = onFlat();
  duck(r);
  expect(r.ducking).toBe(true);
  let travelled = 0;
  while (r.ducking && travelled < 5000) {
    tick(r, STEP);
    travelled += r.speed * STEP;
  }
  expect(travelled).toBeGreaterThanOrEqual(SLIDE_DIST);
  expect(travelled).toBeLessThan(SLIDE_DIST + r.speed * STEP * 2);
});

test('a slide is long enough for the widest icicle cluster with room to spare', () => {
  // Widest cluster 120 px plus the 36 px hitbox, and at least 80 px of timing slack.
  expect(SLIDE_DIST - (120 + 36)).toBeGreaterThanOrEqual(80);
});

test('a slide lasts 50% longer than the original 260 px', () => {
  expect(SLIDE_DIST).toBe(390);
});

test('pressing slide again mid-slide does not extend it, and a jump ends it', () => {
  const r = onFlat();
  duck(r);
  for (let i = 0; i < 10; i++) tick(r, STEP);
  const left = r.slideLeft;
  duck(r);
  expect(r.slideLeft).toBe(left);
  jump(r);
  expect(r.ducking).toBe(false);
});

test('running through a present collects it once for the bonus', () => {
  const r = onFlat();
  r.presents.push({ x: REINDEER_X + 10, y: r.groundY - 20, collected: false });
  r.presents.push({ x: REINDEER_X + 10, y: r.groundY - 200, collected: false });
  for (let i = 0; i < 0.3 / STEP; i++) tick(r, STEP);
  expect(r.presentsCollected).toBe(1);
  expect(r.bonus).toBe(PRESENT_BONUS);
  expect(PRESENT_BONUS).toBeGreaterThan(0);
});

test('a dash starts the exported cooldown, which runs down to zero', () => {
  const r = onFlat();
  dash(r);
  expect(r.dashCooldown).toBe(DASH_COOLDOWN);
  for (let i = 0; i < (DASH_COOLDOWN + 0.1) / STEP; i++) tick(r, STEP);
  expect(r.dashCooldown).toBe(0);
});

describe('swipeAction: touch moves are swipes, never a jump first', () => {
  test('no action until the finger passes the threshold', () => {
    expect(swipeAction(0, 0, 24)).toBeNull();
    expect(swipeAction(10, 20, 24)).toBeNull();
  });
  test('down slides, up jumps, right dashes', () => {
    expect(swipeAction(5, 30, 24)).toBe('duck');
    expect(swipeAction(5, -30, 24)).toBe('jump');
    expect(swipeAction(30, 5, 24)).toBe('dash');
  });
  test('diagonals go to the dominant axis; left does nothing', () => {
    expect(swipeAction(30, 40, 24)).toBe('duck');
    expect(swipeAction(40, 30, 24)).toBe('dash');
    expect(swipeAction(-30, 5, 24)).toBeNull();
  });
});
