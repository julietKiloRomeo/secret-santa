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

// Branch lanes (design px). The cave floor is 1.5 held jumps below the ground; the sky lane one held jump above.
export const CAVE_DEPTH = Math.round(1.5 * maxRise('held'));
export const SKY_UP = 95;
const CAVE_STEP = 96; // two held-jump steps climb out of the cave
export const PICKUP_BONUS = { present: 50, candy: 100, star: 300 };
const BRANCH_FROM = 40; // points before the first branch
const BRANCH_EVERY = 4; // chunks between branches, at least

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

// `lane` builds a parallel path: {cur: platform to chain from, band: [yMin, yMax], look}.
function builder(run, lane = null) {
  const s = run.scale;
  const last = () => lane?.cur ?? run.platforms[run.platforms.length - 1];
  const speedAt = (x) => speedFor(distanceAt(run, x));
  const [yMin, yMax] = lane?.band ?? [run.height * 0.4, run.groundY];
  const b = {
    run,
    rand: run.rand,
    speedAt,
    last,
    put(p) {
      p.look ??= lane?.look ?? 'ground';
      run.platforms.push(p);
      if (lane) lane.cur = p;
      return p;
    },
    // Lengthen the last platform by `sec` seconds of running.
    extend(sec) {
      const p = last();
      p.w += sec * speedAt(p.x + p.w);
    },
    // Gap then a new platform. `w` is the minimum width in seconds beyond the landing room.
    hop({ tech = 'tap', f = 0.6, rise = 0, w = 0.4, arc = false, keepDir = false, kind = 'present' }) {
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
      const p = b.put({ x: edge + gap, y, w: width });
      if (arc) {
        const v0 = takeoff(tech);
        for (let i = 1; i <= 5; i++) {
          const t = (airtime(tech) * i) / 6;
          run.presents.push({
            x: edge + v * t,
            y: from.y - (v0 * t - (GRAVITY * t * t) / 2) * s - 24 * s,
            kind,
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

// ---- Branches: the course splits into two lanes and always rejoins at the fork height. ----
// Lanes: 'ground' (keep running), 'sky' (held jump up onto floating ledges), 'cave' (drop into a hole).
function branch(b, lanes) {
  const run = b.run;
  const s = run.scale;
  const y0 = run.groundY;
  let F = b.last();
  if (F.y !== y0) F = b.hop({ rise: (F.y - y0) / s, f: 0.5 });
  const v = b.speedAt(F.x + F.w);
  F.w += v * 1.1; // approach: time to read the fork sign
  const E = F.x + F.w;
  const ends = [];
  run.signs.push({ x: E - v * 0.9, y: y0 - 70 * s, text: lanes.map((l) => SIGN[l]).join('   ') });

  let sky, cave, ground;
  if (lanes.includes('sky')) {
    sky = { cur: null, band: [y0 - (SKY_UP + 30) * s, y0 - (SKY_UP - 10) * s], look: 'ledge' };
    const sb = builder(run, sky);
    sb.put({ x: E - v * 0.75, y: y0 - SKY_UP * s, w: v * 0.9 });
    sb.hop({ tech: 'held', f: between(b.rand, 0.6, 0.8), w: 0.3, arc: true, kind: 'candy' });
    sb.hop({ tech: 'double', f: between(b.rand, 0.7, 0.85), w: 0.3 });
    const L = sb.hop({ tech: 'held', f: between(b.rand, 0.6, 0.8), w: 0.5 });
    run.presents.push({ x: L.x + L.w * 0.6, y: L.y - 70 * s, kind: 'star', collected: false }); // needs a jump off the last ledge
  }
  if (lanes.includes('cave')) {
    cave = { cur: null, band: [y0, y0 + CAVE_DEPTH * s], look: 'cave' };
    const cb = builder(run, cave);
    cb.put({ x: E, y: y0 + CAVE_DEPTH * s, w: v * 1.0 });
    cb.icicleRun(true);
    const lowIce = run.icicles[run.icicles.length - 1];
    run.presents.push({ x: lowIce.x + lowIce.w / 2, y: cave.cur.y - 12 * s, kind: 'star', collected: false }); // duck to grab it
    cb.hop({ f: between(b.rand, 0.4, 0.6), w: 0.3, arc: true });
    cb.icicleRun(true);
  }
  if (lanes.includes('ground')) {
    ground = { cur: F, band: [y0, y0], look: cave ? 'ledge' : 'ground' };
    const gb = builder(run, ground);
    if (cave) gb.put({ x: E + 0.55 * SAFETY * maxGap(v, 'tap'), y: y0, w: v * 0.6 }); // tap over the cave mouth
    gb.snowmanRun(true);
    gb.hop({ f: between(b.rand, 0.4, 0.7), w: 0.2 });
    gb.snowmanRun(true);
  }
  const endOf = (l) => (l ? l.cur.x + l.cur.w : -Infinity);

  let M;
  if (cave) {
    // The cave runs under the other lane, then climbs out in two held-jump steps to the merge.
    const need = Math.max(endOf(sky), endOf(ground)) - v * 0.2;
    if (endOf(cave) < need) cave.cur.w = need - cave.cur.x;
    const cb = builder(run, cave);
    cb.hop({ tech: 'held', rise: CAVE_STEP, f: 0.5, w: 0.2 });
    M = cb.hop({ tech: 'held', rise: CAVE_STEP, f: 0.5, w: 1.2 });
    M.look = 'ground';
    if (ground) {
      const reach = SAFETY * maxGap(v, 'tap');
      const g = ground.cur;
      if (M.x - (g.x + g.w) > 0.6 * reach) g.w = M.x - 0.4 * reach - g.x;
    }
    if (sky && endOf(sky) < M.x + v * 0.3) sky.cur.w = M.x + v * 0.3 - sky.cur.x; // the sky lane drops onto the merge
    run.zones.push({ kind: 'cave', x: E, w: M.x - E, y: y0 });
  } else {
    // Sky over ground: the ground lane's last platform is the merge; the sky lane drops onto it.
    const g = ground.cur;
    if (endOf(sky) < g.x + v * 0.2) sky.cur.w = g.x + v * 0.2 - sky.cur.x;
    g.w = endOf(sky) - g.x + v * 1.0;
    run.platforms.splice(run.platforms.indexOf(g), 1);
    run.platforms.push(g);
    M = g;
  }
  return M;
}

const SIGN = { sky: '↑ Himmel', ground: '→ Skoven', cave: '↓ Grotten' };
const BRANCHES = [
  { name: 'branch-ground-sky', lanes: ['sky', 'ground'] },
  { name: 'branch-ground-cave', lanes: ['ground', 'cave'] },
  { name: 'branch-sky-cave', lanes: ['sky', 'cave'] },
].map((c) => ({ ...c, rating: 0, branch: true, build: (b) => branch(b, c.lanes) }));

const targetRating = (distance) => 1 + 4 * Math.min(1, distance / MAX_TARGET_AT);

function pickChunk(run) {
  const g = run.gen;
  const at = distanceAt(run, run.platforms[run.platforms.length - 1].x);
  if (g.sinceBranch >= BRANCH_EVERY && at >= BRANCH_FROM) {
    const pool = BRANCHES.filter((c) => c.name !== g.lastBranch);
    return pool[Math.floor(run.rand() * pool.length)];
  }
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
    run.gen = { last: 'flat', sinceRest: 0, restEvery: 2, sinceBranch: 0, lastBranch: null };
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
    run.gen.sinceBranch += 1;
    if (c.branch) {
      run.gen.sinceBranch = 0;
      run.gen.lastBranch = c.name;
    } else if (c.rest) {
      run.gen.sinceRest = 0;
      run.gen.restEvery = 2 + Math.floor(run.rand() * 2);
    } else run.gen.sinceRest += 1;
  }
}
