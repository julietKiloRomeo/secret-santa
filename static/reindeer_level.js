// Reindeer Rush level generator: seeded chunks of platforms and obstacles that are always reachable.
// Pure, no DOM. The physics constants live here so the reach model and the rules cannot drift apart.
// Units: design px (scaled by run.scale) for heights and obstacle sizes; horizontal reach is speed x time.
export const REINDEER_X = 80;
export const GRAVITY = 1800; // design px/s^2
// Every press takes off at JUMP_HOLD; releasing while rising cuts vy to JUMP_TAP (variable jump height).
// A tap (released at once) is modelled as a takeoff at JUMP_TAP.
export const JUMP_HOLD = -680; // design px/s
export const JUMP_TAP = -420; // design px/s
export const DOUBLE_JUMP = -520;
export const DISTANCE_SCALE = 0.02; // points per px travelled (0.02 = 1 point per 50px)
export const SAFETY = 0.8; // generated gaps and rises use at most this share of the reach
export const RUNWAY_S = 4.5; // s of flat, obstacle-free start
// Snowman hitbox, design px: taller than a standing reindeer (48), so it must be jumped or dashed.
export const SNOWMAN_W = 44;
export const SNOWMAN_H = 56;
export const ICICLE_CLEAR = 38; // design px from platform top to icicle tip: between duck (28) and stand (48)
export const ICICLE_H = 24;
export const PRESENT_SIZE = 20;
const MIN_GAP = 40;
const MAX_TARGET_AT = 1500; // points at which the target difficulty reaches 5

// Speed (px/s) grows gently with distance (points) and is capped; dashing multiplies it.
export const SPEED_START = 300;
export const SPEED_MAX = 700;
const SPEED_RAMP = 0.4; // px/s per point: the cap arrives at 1000 points, about 2.5 min in
export const speedFor = (distance) => Math.min(SPEED_MAX, SPEED_START + distance * SPEED_RAMP);

// mulberry32: small, fast, good enough for level layout.
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- Reach model (design px, s). Techniques: 'tap', 'held', 'double' (held, then the double jump). ----
const takeoff = (tech) => -(tech === 'tap' ? JUMP_TAP : JUMP_HOLD);

// Time until the foot comes back down to `rise` above the takeoff line, or 0 if it never gets there.
const fallTime = (v0, y0, rise) => {
  const d = v0 * v0 + 2 * GRAVITY * (y0 - rise);
  return d < 0 ? 0 : (v0 + Math.sqrt(d)) / GRAVITY;
};

// Best moment to double jump for the longest flight that lands `rise` higher; returns {t, airtime}.
export function doubleTiming(rise = 0) {
  const v1 = -JUMP_HOLD;
  const v2 = -DOUBLE_JUMP;
  let best = { t: 0, airtime: 0 };
  const end = (2 * v1) / GRAVITY;
  for (let i = 0; i <= 400; i++) {
    const t = (end * i) / 400;
    const y1 = v1 * t - (GRAVITY * t * t) / 2;
    const s = fallTime(v2, y1, rise);
    if (s > 0 && t + s > best.airtime) best = { t, airtime: t + s };
  }
  return best;
}

export const airtime = (tech, rise = 0) =>
  tech === 'double' ? doubleTiming(rise).airtime : fallTime(takeoff(tech), 0, rise);

export const maxRise = (tech) =>
  tech === 'double'
    ? (JUMP_HOLD ** 2 + DOUBLE_JUMP ** 2) / (2 * GRAVITY)
    : takeoff(tech) ** 2 / (2 * GRAVITY);

// Longest horizontal gap (px) at `speed` (px/s) landing `rise` design px higher (negative = lower).
export const maxGap = (speed, tech, rise = 0) => speed * airtime(tech, rise);

// Points travelled when world x reaches the reindeer, assuming no dash (a dash only adds reach).
export const distanceAt = (run, x) => run.distance + (x - REINDEER_X) * DISTANCE_SCALE;

// ---- Chunks ----
// Each chunk drives a small builder. Gaps are a share `f` of SAFETY x reach for the chosen technique,
// so they stay fair at any speed. Widths are in seconds of running so they scale with speed too.
const between = (rand, lo, hi) => lo + rand() * (hi - lo);

const CHUNKS = [
  { name: 'flat', rating: 0, rest: true, build: (b) => b.extend(between(b.rand, 0.8, 1.3)) },
  { name: 'gap', rating: 1, build: (b) => b.hop({ f: between(b.rand, 0.4, 0.75) }) },
  { name: 'step-up', rating: 1, build: (b) => b.hop({ rise: between(b.rand, 20, 35), f: 0.5 }) },
  { name: 'step-down', rating: 1, build: (b) => b.hop({ rise: -between(b.rand, 25, 50), f: 0.6 }) },
  { name: 'snowman', rating: 2, build: (b) => b.snowmanRun() },
  { name: 'icicles', rating: 2, build: (b) => b.icicleRun() },
  {
    name: 'double-gap',
    rating: 2,
    build: (b) => {
      b.hop({ f: between(b.rand, 0.5, 0.8), w: 0.35 });
      b.hop({ f: between(b.rand, 0.5, 0.8) });
    },
  },
  { name: 'present-arc', rating: 2, build: (b) => b.hop({ tech: 'held', f: 0.7, arc: true }) },
  {
    name: 'staircase',
    rating: 3,
    build: (b) => {
      const dir = b.rand() < 0.5 ? 1 : -1;
      for (let i = 0; i < 3; i++) b.hop({ rise: dir * 25, f: 0.5, w: 0.3, keepDir: true });
    },
  },
  {
    name: 'long-gap',
    rating: 3,
    build: (b) => b.hop({ tech: 'held', f: between(b.rand, 0.85, 1), rise: between(b.rand, -20, 10) }),
  },
  {
    name: 'snowman-icicles',
    rating: 4,
    build: (b) => {
      b.snowmanRun();
      b.icicleRun(true);
    },
  },
  {
    name: 'double-jump-gap',
    rating: 4,
    build: (b) => b.hop({ tech: 'double', f: between(b.rand, 0.75, 0.95) }),
  },
  {
    name: 'climb-snowman',
    rating: 4,
    build: (b) => {
      b.hop({ tech: 'held', rise: between(b.rand, 40, 60), f: 0.6 });
      b.snowmanRun(true);
    },
  },
  {
    name: 'triple-gap',
    rating: 5,
    build: (b) => {
      for (let i = 0; i < 3; i++) b.hop({ tech: 'held', f: between(b.rand, 0.7, 0.9), w: 0.3 });
    },
  },
  {
    name: 'double-climb',
    rating: 5,
    build: (b) => b.hop({ tech: 'double', rise: between(b.rand, 50, 75), f: between(b.rand, 0.7, 0.9) }),
  },
];

function builder(run) {
  const s = run.scale;
  const last = () => run.platforms[run.platforms.length - 1];
  const speedAt = (x) => speedFor(distanceAt(run, x));
  const yMin = run.height * 0.4;
  const yMax = run.groundY;
  const b = {
    rand: run.rand,
    // Lengthen the last platform by `sec` seconds of running.
    extend(sec) {
      const p = last();
      p.w += sec * speedAt(p.x + p.w);
    },
    // Gap then a new platform. `w` is the minimum width in seconds beyond the landing room.
    hop({ tech = 'tap', f = 0.6, rise = 0, w = 0.4, arc = false, keepDir = false }) {
      const from = last();
      const edge = from.x + from.w;
      const v = speedAt(edge);
      rise = Math.max(-80, Math.min(rise, SAFETY * maxRise(tech)));
      let y = from.y - rise * s;
      if ((y < yMin || y > yMax) && !keepDir) y = from.y + rise * s; // flip a step that leaves the band
      y = Math.min(yMax, Math.max(yMin, y, from.y - SAFETY * maxRise(tech) * s)); // a flip may not out-climb the jump
      const realRise = (from.y - y) / s;
      const reach = maxGap(v, tech, realRise);
      const gap = Math.min(SAFETY * reach, Math.max(MIN_GAP * s, f * SAFETY * reach));
      // Room to land even a full held (or double) jump from the very edge, then `w` seconds to react.
      const longest = maxGap(v, tech === 'double' ? 'double' : 'held', realRise);
      const width = longest - gap + v * w;
      const p = { x: edge + gap, y, w: width };
      run.platforms.push(p);
      if (arc) {
        const v0 = takeoff(tech);
        for (let i = 1; i <= 5; i++) {
          const t = (airtime(tech) * i) / 6;
          run.presents.push({
            x: edge + v * t,
            y: from.y - (v0 * t - (GRAVITY * t * t) / 2) * s - 24 * s,
            collected: false,
          });
        }
      }
      return p;
    },
    // Lead-in, a snowman, then landing room, all on the last platform (extended as needed).
    snowmanRun(fromLanding = false) {
      const p = fromLanding ? last() : b.hop({ f: between(b.rand, 0.4, 0.6), w: 0 });
      const v = speedAt(p.x + p.w);
      const jump = v * airtime('held');
      const x = p.x + p.w + v * 0.3;
      run.snowmen.push({ x, y: p.y, w: SNOWMAN_W * s, h: SNOWMAN_H * s, alive: true });
      p.w = x + SNOWMAN_W * s - p.x + jump + v * 0.4;
    },
    // Lead-in, a cluster of icicles to duck under, then room to stand up and jump.
    icicleRun(fromLanding = false) {
      const p = fromLanding ? last() : b.hop({ f: between(b.rand, 0.4, 0.6), w: 0 });
      const v = speedAt(p.x + p.w);
      const x = p.x + p.w + v * 0.35;
      const w = between(b.rand, 60, 120) * s;
      run.icicles.push({ x, y: p.y - (ICICLE_CLEAR + ICICLE_H) * s, w, h: ICICLE_H * s, alive: true });
      p.w = x + w - p.x + v * 0.45;
    },
  };
  return b;
}

const targetRating = (distance) => 1 + 4 * Math.min(1, distance / MAX_TARGET_AT);

function pickChunk(run) {
  const g = run.gen;
  if (g.sinceRest >= g.restEvery) return CHUNKS[0];
  const target = targetRating(distanceAt(run, run.platforms[run.platforms.length - 1].x));
  const pool = CHUNKS.filter(
    (c) => !c.rest && c.name !== g.last && c.rating <= target + 0.5 && c.rating >= target - 2,
  );
  return pool[Math.floor(run.rand() * pool.length)];
}

// Generate chunks until the last platform reaches world x `until`.
export function extendLevel(run, until) {
  if (!run.gen) {
    run.gen = { last: 'flat', sinceRest: 0, restEvery: 2 };
    // Flat runway so the first seconds are only about getting the feel of the jump.
    run.platforms.push({ x: REINDEER_X - 40, y: run.groundY, w: RUNWAY_S * speedFor(run.distance) + 40 });
    run.chunks.push({ name: 'flat', rating: 0, rest: true });
  }
  const end = () => {
    const p = run.platforms[run.platforms.length - 1];
    return p.x + p.w;
  };
  while (end() < until) {
    const c = pickChunk(run);
    c.build(builder(run));
    run.chunks.push({ name: c.name, rating: c.rating, rest: !!c.rest });
    run.gen.last = c.name;
    if (c.rest) {
      run.gen.sinceRest = 0;
      run.gen.restEvery = 2 + Math.floor(run.rand() * 2);
    } else run.gen.sinceRest += 1;
  }
}
