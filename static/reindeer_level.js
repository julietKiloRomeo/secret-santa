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

// Speed (px/s) grows linearly with distance (points), uncapped; dashing multiplies it.
export const SPEED_START = 300;
// px/s per point: by the average 3rd portal (~1640 points) speed is ~1600 px/s, the old speed at 10000 points
const SPEED_RAMP = 0.78;
export const speedFor = (distance) => SPEED_START + distance * SPEED_RAMP;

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

// Branch lanes (design px). The sky lane sits above a held jump's reach (128) but inside SAFETY x a double
// jump's (163), so only a double jump gets up there. The cave is deeper than a double jump: under the forest
// slab (CAVE_CEILING thick) a held jump never puts Rudolph's head through the ice.
export const SKY_UP = 150;
export const CAVE_CEILING = 45; // the roof slab under the forest lane (40 drawn) plus a margin
const CAVE_ROOF = Math.ceil(CAVE_CEILING + maxRise('held') + 48); // shallowest cave floor under a roof (48 = standing hitbox)
export const CAVE_DEPTH = 280;
export const CAVE_CALM_S = 1; // s of clear floor after the latest landing from the drop into a cave
export const PICKUP_BONUS = { present: 50, candy: 100, star: 300 };
const BRANCH_FROM = 40; // points before the first branch
const BRANCH_EVERY = 4; // chunks between branches, at least
const PORTAL_CHANCE = 0.5; // share of forks where a sky or cave star becomes a nightmare portal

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
// Lanes: 'ground' (keep running), 'sky' (double jump up onto floating ledges), 'cave' (drop into a hole).
// Each lane is a set piece picked at random from its list, never the same one twice in a row.
const star = (run, x, y) => run.presents.push({ x, y, kind: 'star', collected: false });
const candyLine = (run, p, n, dy) => {
  for (let i = 1; i <= n; i++)
    run.presents.push({
      x: p.x + (p.w * i) / (n + 1),
      y: p.y - dy * run.scale,
      kind: 'candy',
      collected: false,
    });
};

const SKY_PIECES = {
  // Hops between ledges with candy arcs; the star floats over the last ledge, a jump up.
  'sky-hops': (b) => {
    b.hop({ tech: 'held', f: between(b.rand, 0.6, 0.8), w: 0.3, arc: true, kind: 'candy' });
    b.hop({ tech: 'double', f: between(b.rand, 0.7, 0.85), w: 0.3 });
    const L = b.hop({ tech: 'held', f: between(b.rand, 0.6, 0.8), w: 0.5 });
    star(b.run, L.x + L.w * 0.6, L.y - 70 * b.run.scale);
  },
  // Climb to the top of the band, the star waits on the summit ledge, then hop back down.
  'sky-stairs': (b) => {
    b.hop({ tech: 'held', rise: 25, f: 0.5, w: 0.3, keepDir: true, arc: true, kind: 'candy' });
    const T = b.hop({ tech: 'held', rise: 25, f: 0.5, w: 0.5, keepDir: true });
    star(b.run, T.x + T.w * 0.5, T.y - 24 * b.run.scale);
    b.hop({ tech: 'held', rise: -40, f: 0.6, w: 0.3, keepDir: true, arc: true, kind: 'candy' });
  },
  // Long ledges hung with icicles: duck through a candy line; the star sits under the last cluster.
  'sky-icicles': (b) => {
    const p = b.hop({ tech: 'held', f: 0.6, w: 0.2 });
    b.icicleRun(true);
    candyLine(b.run, p, 4, 14);
    b.hop({ tech: 'held', f: between(b.rand, 0.6, 0.8), w: 0.2 });
    b.icicleRun(true);
    const ice = b.run.icicles[b.run.icicles.length - 1];
    star(b.run, ice.x + ice.w / 2, b.last().y - 12 * b.run.scale);
  },
};

const CAVE_PIECES = {
  // Icicles to duck under; the star hangs under the first cluster.
  'cave-icicles': (b) => {
    b.icicleRun(true);
    const ice = b.run.icicles[b.run.icicles.length - 1];
    star(b.run, ice.x + ice.w / 2, b.last().y - 12 * b.run.scale);
    b.hop({ f: between(b.rand, 0.4, 0.6), w: 0.3, arc: true });
    b.icicleRun(true);
  },
  // Crystal pillars over a dark drop; the star floats over the longest gap.
  'cave-pillars': (b) => {
    b.hop({ f: 0.6, w: 0.25, arc: true });
    const from = b.last();
    const p = b.hop({ tech: 'held', f: 0.9, w: 0.25, rise: between(b.rand, -10, 20) });
    star(b.run, (from.x + from.w + p.x) / 2, Math.min(from.y, p.y) - 90 * b.run.scale);
    b.hop({ f: 0.6, w: 0.3, arc: true });
  },
  // A snowman stuck in the cave; jump it, and the star sits on top of its arc.
  'cave-snowman': (b) => {
    b.snowmanRun(true);
    const sm = b.run.snowmen[b.run.snowmen.length - 1];
    star(b.run, sm.x + sm.w / 2, sm.y - 100 * b.run.scale);
    b.hop({ f: between(b.rand, 0.4, 0.6), w: 0.3, arc: true });
  },
};

const GROUND_PIECES = {
  'forest-snowmen': (b) => {
    b.snowmanRun(true);
    b.hop({ f: between(b.rand, 0.4, 0.7), w: 0.2 });
    b.snowmanRun(true);
  },
  'forest-gaps': (b) => {
    b.hop({ f: between(b.rand, 0.5, 0.7), w: 0.3, arc: true });
    b.hop({ tech: 'held', f: between(b.rand, 0.6, 0.8), w: 0.3, arc: true });
  },
  'forest-mixed': (b) => {
    b.icicleRun(true);
    b.snowmanRun(true);
  },
};

function pickPiece(run, lane, pieces) {
  const last = (run.gen.pieces ??= {});
  const names = Object.keys(pieces).filter((n) => n !== last[lane]);
  const name = names[Math.floor(run.rand() * names.length)];
  last[lane] = name;
  return name;
}

function branch(b, lanes) {
  const run = b.run;
  const s = run.scale;
  const y0 = run.groundY;
  let F = b.last();
  if (F.y !== y0) F = b.hop({ rise: (F.y - y0) / s, f: 0.5 });
  const v = b.speedAt(F.x + F.w);
  F.w += v * 1.1; // approach: time to read the fork sign
  const E = F.x + F.w;
  run.signs.push({ x: E - v * 0.9, y: y0 - 70 * s, text: lanes.map((l) => SIGN[l]).join('   ') });
  const used = [];
  const stars = []; // the sky and cave lane stars: candidates for a nightmare portal
  const laneStar = (lane, build) => {
    const from = run.presents.length;
    build();
    const g = run.presents.slice(from).find((p) => p.kind === 'star');
    if (g) stars.push({ g, lane });
  };

  let sky, cave, ground;
  if (lanes.includes('sky')) {
    sky = { cur: null, band: [y0 - (SKY_UP + 50) * s, y0 - (SKY_UP - 15) * s], look: 'ledge' };
    const sb = builder(run, sky);
    // Hangs over the approach: a held jump falls short, a double jump lands on it.
    sb.put({ x: E - v * 0.6, y: y0 - SKY_UP * s, w: v * 0.9 });
    const name = pickPiece(run, 'sky', SKY_PIECES);
    laneStar('sky', () => SKY_PIECES[name](sb));
    used.push(name);
  }
  if (lanes.includes('cave')) {
    cave = { cur: null, band: [y0 + CAVE_ROOF * s, y0 + CAVE_DEPTH * s], look: 'cave' };
    const cb = builder(run, cave);
    // The drop is blind: room for a held jump off the edge to land, then CAVE_CALM_S before any hazard.
    cb.put({ x: E, y: y0 + CAVE_DEPTH * s, w: v * (airtime('held', -CAVE_DEPTH) + CAVE_CALM_S) });
    const name = pickPiece(run, 'cave', CAVE_PIECES);
    laneStar('cave', () => CAVE_PIECES[name](cb));
    used.push(name);
  }
  if (lanes.includes('ground')) {
    ground = { cur: F, band: [y0, y0], look: cave ? 'roof' : 'ground' };
    const gb = builder(run, ground);
    if (cave) gb.put({ x: E + 0.55 * SAFETY * maxGap(v, 'tap'), y: y0, w: v * 0.6 }); // tap over the cave mouth
    // Over a cave the forest floor must not gap: a fall there drops Rudolph blind into the cave.
    const name = cave ? 'forest-mixed' : pickPiece(run, 'ground', GROUND_PIECES);
    GROUND_PIECES[name](gb);
    used.push(name);
  }
  const endOf = (l) => (l ? l.cur.x + l.cur.w : -Infinity);

  let M;
  if (cave) {
    // The cave runs under the other lane, then climbs out in held-jump steps to the merge. The steps rise
    // above the roof's headroom, so they start past the forest lane's end, and the cave floor runs on far
    // enough for a held jump off the forest's last edge to land on it.
    const drop = (cave.cur.y - y0) / s;
    const need = Math.max(endOf(sky), endOf(ground)) + v * (airtime('held', -drop) + 0.3);
    if (endOf(cave) < need) cave.cur.w = need - cave.cur.x;
    cave.band = [y0, y0 + CAVE_DEPTH * s];
    const cb = builder(run, cave);
    const steps = Math.ceil(drop / (SAFETY * maxRise('held') - 1));
    for (let i = 1; i < steps; i++) cb.hop({ tech: 'held', rise: drop / steps, f: 0.5, w: 0.2 });
    M = cb.hop({ tech: 'held', rise: drop / steps, f: 0.5, w: 1.2 });
    M.y = y0; // rounding in the steps must not leave the merge off the fork height
    M.look = 'ground';
    if (sky && endOf(sky) < M.x + v * 0.3) sky.cur.w = M.x + v * 0.3 - sky.cur.x; // the sky lane drops onto the merge
    run.zones.push({ kind: 'cave', x: E, w: M.x - E, y: y0 });
  } else {
    // Sky over ground: the ground lane's last platform is the merge; the sky lane drops onto it.
    const g = ground.cur;
    if (endOf(sky) < g.x + v * 0.2) sky.cur.w = g.x + v * 0.2 - sky.cur.x;
    g.w = endOf(sky) - g.x + v * (airtime('held', -(g.y - sky.cur.y) / s) + 0.4); // a held jump off the ledge lands with time to spare
    g.look = 'ground';
    run.platforms.splice(run.platforms.indexOf(g), 1);
    run.platforms.push(g);
    M = g;
  }
  // At most one portal per fork. Which nightmare it holds is decided when Rudolph touches it.
  run.gen.forks = (run.gen.forks ?? 0) + 1;
  if (run.nightmareQueue?.length && stars.length && run.rand() < PORTAL_CHANCE) {
    const { g, lane } = stars[Math.floor(run.rand() * stars.length)];
    Object.assign(g, { kind: 'nightmare', lane, fork: run.gen.forks });
  }
  run.chunks.push(...used.map((name) => ({ name, rating: 0, piece: true })));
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
