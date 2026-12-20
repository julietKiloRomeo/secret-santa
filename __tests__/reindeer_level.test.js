import { createRun, tick, jump, STEP, REINDEER_X, endNightmare } from '../static/reindeer_core';
import {
  makeRng,
  airtime,
  maxGap,
  maxRise,
  extendLevel,
  speedFor,
  distanceAt,
  SAFETY,
  SNOWMAN_W,
  SNOWMAN_H,
  RUNWAY_S,
  doubleTiming,
  JUMP_HOLD,
  GRAVITY,
  SKY_UP,
  CAVE_DEPTH,
} from '../static/reindeer_level';

const W = 640;
const H = 260;

// Generate until the reindeer, running without dashing, would need `seconds` to reach the end.
const levelFor = (seed, seconds) => {
  const r = createRun({ width: W, height: H, seed });
  let x = REINDEER_X;
  let t = 0;
  while (t < seconds) {
    t += 50 / speedFor(distanceAt(r, x));
    x += 50;
  }
  extendLevel(r, x);
  return r;
};

// Lanes stack platforms over one another, so the host is the spanning platform nearest below the obstacle's top.
const hostOf = (r, o) =>
  r.platforms
    .filter((p) => p.x <= o.x + 1e-6 && o.x + o.w <= p.x + p.w + 1e-6 && p.y >= o.y - 1e-6)
    .sort((a, b) => a.y - b.y)[0];

test('makeRng is deterministic and stays in [0, 1)', () => {
  const a = makeRng(42);
  const b = makeRng(42);
  const xs = Array.from({ length: 1000 }, () => a());
  expect(xs).toEqual(Array.from({ length: 1000 }, () => b()));
  expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...xs)).toBeLessThan(1);
  expect(makeRng(43)()).not.toBe(makeRng(42)());
});

test('the same seed gives the same level and the same play over 20 s; another seed does not', () => {
  const snap = (r) => JSON.stringify([r.platforms, r.snowmen, r.icicles, r.presents, r.state, r.y]);
  const a = createRun({ width: W, height: H, seed: 7 });
  const b = createRun({ width: W, height: H, seed: 7 });
  for (let i = 0; i < 20 / STEP; i++) {
    if (i % 30 === 0) {
      jump(a, true);
      jump(b, true);
    }
    tick(a, STEP);
    tick(b, STEP);
    if (i % 60 === 0) expect(snap(a)).toBe(snap(b));
  }
  expect(snap(levelFor(7, 30))).toBe(snap(levelFor(7, 30)));
  expect(snap(levelFor(7, 30))).not.toBe(snap(levelFor(8, 30)));
});

test('the reach model matches the simulated jumps', () => {
  for (const [tech, held] of [
    ['held', true],
    ['tap', false],
  ]) {
    const r = createRun({ width: W, height: H, seed: 1 });
    r.state = 'running';
    r.platforms = [{ x: 0, y: r.groundY, w: 1e6 }];
    jump(r, held);
    let t = 0;
    let peak = 0;
    const y0 = r.y;
    do {
      tick(r, STEP);
      t += STEP;
      peak = Math.max(peak, y0 - r.y);
    } while (!r.grounded);
    expect(Math.abs(t - airtime(tech))).toBeLessThan(2.5 * STEP);
    // The fixed step peaks about v0 * STEP / 2 under the analytic arc; SAFETY covers that.
    expect(Math.abs(peak - maxRise(tech))).toBeLessThan(-JUMP_HOLD * STEP);
  }
});

test('reach model: double beats held beats tap, a rise shortens the gap, beyond max rise there is no reach', () => {
  for (const v of [300, 500, 700]) {
    expect(maxGap(v, 'held')).toBeGreaterThan(maxGap(v, 'tap'));
    expect(maxGap(v, 'double')).toBeGreaterThan(maxGap(v, 'held'));
    expect(maxGap(v, 'held', 30)).toBeLessThan(maxGap(v, 'held'));
    expect(maxGap(v, 'held', -30)).toBeGreaterThan(maxGap(v, 'held'));
  }
  expect(maxRise('double')).toBeGreaterThan(maxRise('held'));
  expect(maxRise('held')).toBeGreaterThan(maxRise('tap'));
  expect(maxGap(500, 'tap', maxRise('tap') + 1)).toBe(0);
  // Flat airtime of a ballistic jump is 2 v0 / g.
  expect(airtime('held')).toBeCloseTo((2 * -JUMP_HOLD) / GRAVITY, 6);
  expect(maxGap(500, 'held')).toBeCloseTo(500 * airtime('held'), 6);
});

test('every generated level over 200 seeds and 120 s stays inside the reach model and the rules', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const r = levelFor(seed, 120);
    const ps = r.platforms;
    // Runway: flat and obstacle-free for the first seconds.
    const runwayEnd = REINDEER_X + RUNWAY_S * 0.95 * speedFor(0);
    expect(ps[0].x).toBeLessThan(REINDEER_X);
    expect(ps[0].x + ps[0].w).toBeGreaterThan(runwayEnd);
    for (const o of [...r.snowmen, ...r.icicles]) expect(o.x).toBeGreaterThan(runwayEnd);

    // Lanes interleave in the platform list, so check reachability, not list order: every platform can be
    // landed on from some platform before it, and every platform but the last leads on to another.
    // b is within a double jump of a's edge. A ledge overhead can be jumped to from mid-platform (gap <= 0).
    const reach = (a, b) => {
      if (a === b) return false;
      const rise = (a.y - b.y) / r.scale;
      const gap = b.x - (a.x + a.w);
      const v = speedFor(distanceAt(r, a.x + a.w));
      return rise <= SAFETY * maxRise('double') + 1e-9 && gap <= SAFETY * maxGap(v, 'double', rise) + 1e-6;
    };
    const lastEnd = Math.max(...ps.map((p) => p.x + p.w));
    for (const b of ps.slice(1)) expect(ps.some((a) => reach(a, b))).toBe(true);
    const onward = (a, b) => b.x + b.w > a.x + a.w && reach(a, b);
    for (const a of ps) if (a.x + a.w < lastEnd) expect(ps.some((b) => onward(a, b))).toBe(true);
    for (const p of ps) {
      expect(p.y).toBeGreaterThanOrEqual(r.groundY - (SKY_UP + 50) * r.scale - 1e-9);
      expect(p.y).toBeLessThanOrEqual(r.groundY + CAVE_DEPTH * r.scale + 1e-9);
      expect(p.w).toBeGreaterThan(0);
    }
    for (const s of r.snowmen) {
      const host = hostOf(r, s);
      expect(host).toBeDefined();
      expect(s.y).toBe(host.y);
    }
    for (const c of r.icicles) {
      const host = hostOf(r, c);
      expect(host).toBeDefined();
      const clearance = (host.y - (c.y + c.h)) / r.scale;
      expect(clearance).toBeGreaterThan(28);
      expect(clearance).toBeLessThan(48);
    }
    // Lane pieces are logged inside a fork; forks sit outside the rest cadence, as in extendLevel.
    const log = r.chunks.filter((c) => !c.piece);
    let sinceRest = 0;
    for (let i = 0; i < log.length; i++) {
      if (i > 0) expect(log[i].name).not.toBe(log[i - 1].name);
      if (log[i].name.startsWith('branch-')) continue;
      sinceRest = log[i].rest ? 0 : sinceRest + 1;
      expect(sinceRest).toBeLessThanOrEqual(3);
    }
    expect(log.filter((c) => c.rest).length).toBeGreaterThan(5);
  }
});

test('difficulty rises with distance', () => {
  const r = levelFor(3, 180);
  const hard = r.chunks.filter((c) => !c.rest);
  const third = Math.floor(hard.length / 3);
  const mean = (cs) => cs.reduce((s, c) => s + c.rating, 0) / cs.length;
  expect(mean(hard.slice(-third))).toBeGreaterThan(mean(hard.slice(0, third)) + 1);
  expect(hard.some((c) => c.rating >= 4)).toBe(true);
});

test('a snowman on a raised platform is hit at its platform y, not at the ground', () => {
  const r = createRun({ width: W, height: H, seed: 1 });
  r.state = 'running';
  r.platforms = [{ x: 0, y: 120, w: 4000 }];
  r.y = 120;
  r.snowmen = [{ x: REINDEER_X + 4, y: 120, w: SNOWMAN_W, h: SNOWMAN_H, alive: true }];
  tick(r, STEP);
  expect(r.state).toBe('dead');
  expect(r.deathReason).toBe('snowman');

  // A snowman down on the ground does not touch a reindeer standing on the raised platform.
  const s = createRun({ width: W, height: H, seed: 1 });
  s.state = 'running';
  s.platforms = [{ x: 0, y: 120, w: 4000 }];
  s.y = 120;
  s.snowmen = [{ x: REINDEER_X + 4, y: s.groundY, w: SNOWMAN_W, h: SNOWMAN_H, alive: true }];
  tick(s, STEP);
  expect(s.state).toBe('running');
});

// A bot that plays by the reach model: jump at the platform edge (held), double jump when the held
// jump falls short, jump snowmen shortly before reaching them, duck under icicles.
function botStep(r, plan) {
  const v = r.speed;
  const here = r.platforms.find(
    (p) => p.x <= REINDEER_X && p.x + p.w >= REINDEER_X && Math.abs(p.y - r.y) < 1,
  );
  const front = REINDEER_X + 18 * r.scale;
  // Lanes stack, so only obstacles on Rudolph's own level count.
  const icicle = r.icicles.find(
    (c) =>
      c.alive &&
      c.x < front + v * 0.08 &&
      c.x + c.w > REINDEER_X - 18 * r.scale &&
      c.y + c.h < r.y &&
      r.y - (c.y + c.h) < 60 * r.scale,
  );
  if (r.grounded && icicle) {
    r.ducking = true;
    return;
  }
  r.ducking = false;
  if (r.grounded && here) {
    const edgeSoon = here.x + here.w - REINDEER_X < v * STEP * 2;
    const snow = r.snowmen.find(
      (s) => s.alive && Math.abs(s.y - r.y) < 1 && s.x > REINDEER_X && s.x - front < v * 0.12,
    );
    if (edgeSoon || snow) {
      jump(r, true);
      plan.t = 0;
      plan.double = null;
      // Lanes stack platforms: aim for the nearest one past this edge that a double jump can still climb to.
      const edge = here.x + here.w;
      const next = r.platforms
        .filter((p) => p.x > edge - 1 && (here.y - p.y) / r.scale <= SAFETY * maxRise('double'))
        .sort((a, b) => a.x - b.x)[0];
      if (edgeSoon && next) {
        const gap = next.x - edge;
        const rise = (here.y - next.y) / r.scale;
        if (rise > 0.95 * maxRise('held') || gap > 0.95 * maxGap(v, 'held', rise))
          plan.double = doubleTiming(rise).t;
      }
    }
    return;
  }
  plan.t = (plan.t ?? 0) + STEP;
  if (plan.double != null && plan.t >= plan.double && !r.doubleUsed) {
    jump(r, true);
    plan.double = null;
  }
}

const playBot = (seed, seconds) => {
  const r = createRun({ width: W, height: H, seed });
  jump(r, true);
  const plan = {};
  for (let i = 0; i < seconds / STEP && r.state !== 'dead'; i++) {
    if (r.state === 'nightmare') endNightmare(r, true);
    botStep(r, plan);
    tick(r, STEP);
  }
  return r;
};

test('a reach-model bot survives 90 s on 40 seeds', () => {
  const deaths = [];
  let presents = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = playBot(seed, 90);
    presents += r.presentsCollected;
    if (r.state === 'dead') deaths.push([seed, r.deathReason, Math.round(r.time), r.chunks.at(-1).name]);
  }
  expect(deaths).toEqual([]);
  expect(presents).toBeGreaterThan(0);
});
