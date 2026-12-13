import {
  createRun,
  flap,
  step,
  gapSpan,
  levelFor,
  speedFor,
  leadHitbox,
  previewActive,
  upcomingHints,
  canReach,
  ghostActive,
  enterBonus,
  TRAIL_LEN,
  CONFIG,
} from '../static/anden_core';

const W = 400;
const H = 800;
const DT = 1 / 60;

// Deterministic randomness: every gap sits at the same place unless overridden.
const fixed = (v) => () => v;

const run = (opts = {}) => createRun({ width: W, height: H, rand: fixed(0.5), ...opts });

describe('createRun', () => {
  test('starts in grace with the bird at mid-height and no chimneys', () => {
    const r = run();
    expect(r.state).toBe('grace');
    expect(r.y).toBe(H / 2);
    expect(r.chimneys).toEqual([]);
    expect(r.score).toBe(0);
    expect(r.graceLeft).toBeCloseTo(CONFIG.graceMs);
  });

  test('scale follows the canvas width relative to 400px', () => {
    expect(run({ width: 800, height: 1600 }).scale).toBe(2);
  });
});

describe('physics', () => {
  test('nothing moves during grace, not even the bird', () => {
    const r = run();
    step(r, DT);
    expect(r.y).toBe(H / 2);
    expect(r.vy).toBe(0);
  });

  test('gravity pulls down once grace is over and a flap lifts the bird', () => {
    const r = run();
    r.graceLeft = 0;
    r.state = 'playing';
    step(r, DT);
    expect(r.vy).toBeGreaterThan(0);
    flap(r);
    expect(r.vy).toBeLessThan(0);
  });

  test('first flap during grace ends grace immediately so the bird lifts at once', () => {
    const r = run();
    flap(r);
    expect(r.state).toBe('playing');
    expect(r.graceLeft).toBe(0);
    expect(r.vy).toBeLessThan(0);
  });
});

describe('gap and spawning', () => {
  test('gap size is a fraction of width with a minimum', () => {
    expect(run().gap).toBeCloseTo(Math.max(CONFIG.gapMin, W * CONFIG.gapRatio));
  });

  test('a chimney spawns on the right edge after the spawn interval', () => {
    const r = run();
    r.graceLeft = 0;
    r.state = 'playing';
    r.sinceSpawn = CONFIG.spawnIntervalMs - 1;
    step(r, DT);
    expect(r.chimneys).toHaveLength(1);
    expect(r.chimneys[0].x).toBeGreaterThan(W - 50);
  });

  test('gap top stays inside the playfield for any random roll', () => {
    for (const roll of [0, 0.5, 0.999]) {
      const r = run({ rand: fixed(roll) });
      expect(r.gapPlan).toBeGreaterThanOrEqual(30);
      expect(r.gapPlan).toBeLessThanOrEqual(30 + gapSpan(r));
    }
  });
});

describe('scoring and levels', () => {
  test('passing a chimney adds one point exactly once', () => {
    const r = run();
    r.graceLeft = 0;
    r.state = 'playing';
    r.chimneys.push({ x: r.leadX - 60, top: 200, passed: false });
    step(r, DT);
    step(r, DT);
    expect(r.score).toBe(1);
  });

  test('levels change at 25 and 50 points', () => {
    expect(levelFor(0)).toBe(1);
    expect(levelFor(24)).toBe(1);
    expect(levelFor(25)).toBe(2);
    expect(levelFor(49)).toBe(2);
    expect(levelFor(50)).toBe(3);
  });

  test('speed rises with score', () => {
    expect(speedFor(10, 1)).toBeGreaterThan(speedFor(0, 1));
  });

  test('speed rises faster from level 2', () => {
    const l1 = CONFIG.levelTwoScore;
    expect(speedFor(l1 + 10, 1) - speedFor(l1, 1)).toBeGreaterThan(speedFor(l1, 1) - speedFor(l1 - 10, 1));
  });
});

describe('collisions', () => {
  test('hitting the ceiling or floor ends the run', () => {
    const r = run();
    r.graceLeft = 0;
    r.state = 'playing';
    r.y = 2;
    r.vy = -500;
    step(r, DT);
    expect(r.state).toBe('dead');
    expect(r.deathReason).toBe('top');

    const f = run();
    f.graceLeft = 0;
    f.state = 'playing';
    f.y = f.height - 2;
    f.vy = 500;
    step(f, DT);
    expect(f.deathReason).toBe('bottom');
  });

  test('passing through a gap is safe, touching a chimney is not', () => {
    const r = run();
    r.graceLeft = 0;
    r.state = 'playing';
    const hb = leadHitbox(r);
    r.chimneys.push({ x: r.leadX - hb.half, top: r.y - r.gap / 2, passed: false });
    step(r, 0);
    expect(r.state).toBe('playing');

    r.chimneys[0] = { x: r.leadX - hb.half, top: r.y + 10, passed: false };
    step(r, 0);
    expect(r.state).toBe('dead');
    expect(r.deathReason).toBe('chimney');
  });

  test('hitbox is the visible reindeer size scaled by config', () => {
    const r = run();
    expect(leadHitbox(r).half).toBeCloseTo((r.birdW * CONFIG.reindeerHitBoxScale) / 2);
  });
});

describe('reindeer trail', () => {
  test('keeps one y per frame so the trailing reindeer follow the lead with a delay', () => {
    const r = run();
    r.graceLeft = 0;
    r.state = 'playing';
    r.vy = 300; // falling, so each frame's y differs from the last
    for (let i = 0; i < 20; i += 1) step(r, DT);
    expect(r.trail).toHaveLength(TRAIL_LEN);
    expect(r.trail[0]).toBe(r.y);
    expect(r.trail[8]).toBeLessThan(r.trail[0]); // 8 frames ago the bird was higher
  });
});

describe('gap preview', () => {
  test('level 1 never previews the next gap', () => {
    const r = run();
    r.graceLeft = 0;
    r.state = 'playing';
    r.sinceSpawn = CONFIG.spawnIntervalMs - 100;
    expect(previewActive(r)).toBe(false);
  });

  test('level 2 previews the gap 1s before it spawns', () => {
    const r = run();
    r.score = CONFIG.levelTwoScore;
    r.sinceSpawn = 0;
    expect(previewActive(r)).toBe(false);
    r.sinceSpawn = CONFIG.spawnIntervalMs - 1000;
    expect(previewActive(r)).toBe(true);
  });

  test('level 3 always previews', () => {
    const r = run();
    r.score = CONFIG.levelThreeScore;
    r.sinceSpawn = 0;
    expect(previewActive(r)).toBe(true);
  });
});

describe('upcoming hints', () => {
  const withThings = (score) => {
    const r = run();
    r.score = score;
    r.powerups.push(
      { x: W + 50, y: 120, kind: 'ghost', taken: false },
      { x: W - 50, y: 300, kind: 'shield' },
    );
    r.portals.push({ x: W + 80, side: 'top' }, { x: W - 80, side: 'bottom' });
    return r;
  };

  test('level 1 shows no hints', () => {
    expect(upcomingHints(withThings(0))).toEqual({ powerups: [], portals: [] });
  });

  test.each([CONFIG.levelTwoScore, CONFIG.levelThreeScore])(
    'score %i hints only the off-screen powerups and portals',
    (score) => {
      const r = withThings(score);
      expect(upcomingHints(r)).toEqual({ powerups: [r.powerups[0]], portals: [r.portals[0]] });
    },
  );

  test('hints lead their item by as long as the gap preview leads its chimney', () => {
    const far = (score, secs) => {
      const r = run();
      r.score = score;
      const x = W + speedFor(score, 1) * secs;
      r.powerups.push({ x, y: 120, kind: 'ghost', taken: false });
      r.portals.push({ x, side: 'top' });
      const h = upcomingHints(r);
      return h.powerups.length + h.portals.length;
    };
    expect(far(CONFIG.levelTwoScore, 0.9)).toBe(2);
    expect(far(CONFIG.levelTwoScore, 1.1)).toBe(0);
    expect(far(CONFIG.levelThreeScore, 2.9)).toBe(2);
  });
});

const playing = (opts) => {
  const r = run(opts);
  r.graceLeft = 0;
  r.state = 'playing';
  return r;
};

// Seeded PRNG so the bot test is reproducible.
const mulberry32 = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe('powerup spawning', () => {
  const spawnOnce = (r) => {
    r.sinceSpawn = CONFIG.spawnIntervalMs;
    step(r, 0);
  };

  test('no powerups before score 3', () => {
    const r = playing({ rand: fixed(0) });
    r.y = r.gapPlan + r.gap / 2;
    r.chimneysSincePowerup = 5;
    spawnOnce(r);
    expect(r.powerups).toEqual([]);
  });

  test('spawns midway between the new chimney and the next spawn position, near an edge', () => {
    const r = playing({ rand: fixed(0) });
    r.score = 3;
    r.chimneysSincePowerup = 5;
    spawnOnce(r);
    expect(r.powerups).toHaveLength(1);
    const p = r.powerups[0];
    const c = r.chimneys[0];
    const cw = CONFIG.chimneyWidth * r.scale;
    const dist = speedFor(r.score, r.scale) * (CONFIG.spawnIntervalMs / 1000);
    expect(p.x).toBeCloseTo((c.x + cw + c.x + dist) / 2);
    const fromEdge = Math.min(p.y, H - p.y);
    expect(fromEdge).toBeGreaterThanOrEqual(CONFIG.powerupEdgeMin);
    expect(fromEdge).toBeLessThanOrEqual(CONFIG.powerupEdgeMax);
    expect(['shield', 'ghost']).toContain(p.kind);
    expect(p.taken).toBe(false);
  });

  test('respects chance, cooldown and one-at-a-time', () => {
    const r = playing({ rand: fixed(0.99) }); // roll above powerupChance
    r.score = 3;
    r.chimneysSincePowerup = 5;
    spawnOnce(r);
    expect(r.powerups).toEqual([]);

    const r2 = playing({ rand: fixed(0) });
    r2.score = 3;
    r2.chimneysSincePowerup = 0; // only this chimney counts: 1 < 2
    spawnOnce(r2);
    expect(r2.powerups).toEqual([]);

    const r3 = playing({ rand: fixed(0) });
    r3.score = 3;
    r3.chimneysSincePowerup = 5;
    r3.powerups.push({ x: 300, y: 70, kind: 'shield', taken: false });
    spawnOnce(r3);
    expect(r3.powerups).toHaveLength(1);
  });

  test('powerups move left at chimney speed', () => {
    const r = playing();
    r.powerups.push({ x: 300, y: 70, kind: 'shield', taken: false });
    step(r, 0.1);
    expect(r.powerups[0].x).toBeCloseTo(300 - speedFor(0, 1) * 0.1);
  });
});

describe('canReach', () => {
  test('small moves are reachable, huge moves in no time are not', () => {
    const r = run();
    expect(canReach(r, 400, 400, 1)).toBe(true);
    expect(canReach(r, 400, 350, 1)).toBe(true);
    expect(canReach(r, 350, 400, 1)).toBe(true);
    expect(canReach(r, 700, 100, 0.3)).toBe(false); // climb
    expect(canReach(r, 100, 700, 0.3)).toBe(false); // fall
  });

  test('climbing assumes a player tapping tapsPerSecond, not every frame', () => {
    const r = run();
    const perTap = (Math.abs(CONFIG.flapVy) - CONFIG.gravity / (2 * CONFIG.tapsPerSecond)) * r.scale;
    expect(canReach(r, 500, 500 - perTap * 0.99, 1)).toBe(true);
    expect(canReach(r, 500, 500 - perTap * 1.01, 1)).toBe(false);
  });

  test('climbing is bounded by the flap speed', () => {
    const r = run();
    const t = 1;
    expect(canReach(r, 500, 500 - Math.abs(CONFIG.flapVy) * t * 1.01, t)).toBe(false);
  });
});

describe('pickups', () => {
  const withPowerup = (kind) => {
    const r = playing();
    r.powerups.push({ x: r.leadX, y: r.y, kind, taken: false });
    step(r, 0);
    return r;
  };

  test('shield pickup stacks and emits an event', () => {
    const r = withPowerup('shield');
    expect(r.shields).toBe(1);
    expect(r.powerups).toEqual([]);
    expect(r.lastPickup).toBe('shield');
    expect(r.events).toContainEqual({ type: 'pickup', kind: 'shield' });
    r.powerups.push({ x: r.leadX, y: r.y, kind: 'shield', taken: false });
    step(r, 0);
    expect(r.shields).toBe(2);
  });

  test('a far powerup is not picked', () => {
    const r = playing();
    r.powerups.push({ x: r.leadX + 100, y: r.y, kind: 'shield', taken: false });
    step(r, 0);
    expect(r.shields).toBe(0);
    expect(r.powerups).toHaveLength(1);
  });

  test('shield breaks a chimney instead of dying, which still scores', () => {
    const r = withPowerup('shield');
    const hb = leadHitbox(r);
    r.chimneys.push({ x: r.leadX - hb.half, top: r.y + 10, passed: false });
    step(r, 0);
    expect(r.state).toBe('playing');
    expect(r.shields).toBe(0);
    expect(r.chimneys[0].broken).toBe(true);
    const c = r.chimneys[0];
    expect(r.events).toContainEqual(
      expect.objectContaining({
        type: 'shieldBreak',
        x: c.x,
        top: c.top,
        gap: r.gap,
        hitX: r.leadX,
        hitY: r.y,
      }),
    );
    r.chimneys[0].x = r.leadX - 60;
    step(r, 0);
    expect(r.state).toBe('playing');
    expect(r.score).toBe(1);
  });

  test('shield does not protect against the edges', () => {
    const r = withPowerup('shield');
    r.y = 2;
    r.vy = -500;
    step(r, DT);
    expect(r.state).toBe('dead');
  });

  test('ghost makes the next two chimneys harmless until they are passed', () => {
    const r = playing();
    const hb = leadHitbox(r);
    const c1 = { x: r.leadX + 40, top: r.y + 10, passed: false };
    const c2 = { x: r.leadX + 300, top: r.y + 10, passed: false };
    const c3 = { x: r.leadX + 600, top: r.y + 10, passed: false };
    r.chimneys.push(c1, c2, c3);
    r.powerups.push({ x: r.leadX, y: r.y, kind: 'ghost', taken: false });
    step(r, 0);
    expect(ghostActive(r)).toBe(true);
    expect(r.ghostChimneys).toEqual([c1, c2]);
    expect(r.ghostPending).toBe(0);
    expect(c3.ghosted).toBeUndefined();
    for (const c of [c1, c2]) {
      c.x = r.leadX - hb.half;
      step(r, 0);
      expect(r.state).toBe('playing');
      c.x = -60;
      step(r, 0);
    }
    expect(r.score).toBe(2);
    expect(ghostActive(r)).toBe(false);
    expect(r.ghostChimneys).toEqual([]);
    c3.x = r.leadX - hb.half;
    step(r, 0);
    expect(r.state).toBe('dead');
  });

  test('ghost lingers slightly past the second chimney, then ends', () => {
    const r = playing();
    const { half } = leadHitbox(r);
    const cw = CONFIG.chimneyWidth * r.scale;
    const c1 = { x: r.leadX + 40, top: r.y + 10, passed: false };
    const c2 = { x: r.leadX + 300, top: r.y + 10, passed: false };
    r.chimneys.push(c1, c2);
    r.powerups.push({ x: r.leadX, y: r.y, kind: 'ghost', taken: false });
    step(r, 0);
    c1.x = -60;
    c2.x = r.leadX - half - cw - 1; // just past the lead's hitbox
    step(r, 0);
    expect(c2.passed).toBe(true);
    expect(ghostActive(r)).toBe(true);
    c2.x -= speedFor(r.score, r.scale) * CONFIG.ghostTailS;
    step(r, 0);
    expect(ghostActive(r)).toBe(false);
  });

  test('a second ghost while one is active does not extend it', () => {
    const r = playing();
    const c1 = { x: r.leadX + 40, top: r.y + 10, passed: false };
    const c2 = { x: r.leadX + 300, top: r.y + 10, passed: false };
    const c3 = { x: r.leadX + 600, top: r.y + 10, passed: false };
    r.chimneys.push(c1, c2, c3);
    r.powerups.push({ x: r.leadX, y: r.y, kind: 'ghost', taken: false });
    step(r, 0);
    r.powerups.push({ x: r.leadX, y: r.y, kind: 'ghost', taken: false });
    step(r, 0);
    expect(r.ghostChimneys).toEqual([c1, c2]);
    expect(r.ghostPending).toBe(0);
  });

  test('ghost with fewer chimneys ahead covers the next spawns', () => {
    const r = playing();
    r.powerups.push({ x: r.leadX, y: r.y, kind: 'ghost', taken: false });
    step(r, 0);
    expect(ghostActive(r)).toBe(true);
    expect(r.ghostPending).toBe(CONFIG.ghostChimneys);
    for (let i = 0; i < 3; i += 1) {
      r.sinceSpawn = CONFIG.spawnIntervalMs;
      step(r, 0);
    }
    expect(r.chimneys.map((c) => Boolean(c.ghosted))).toEqual([true, true, false]);
    expect(r.ghostChimneys).toEqual(r.chimneys.slice(0, 2));
    expect(r.ghostPending).toBe(0);
  });
});

describe('powerup survivability bot', () => {
  // Simple autopilot: aim at the nearest thing ahead (untaken powerup or next gap).
  // Flaps only if the post-flap peak stays near the target, so it never overshoots far.
  const flapRise = (CONFIG.flapVy * CONFIG.flapVy) / (2 * CONFIG.gravity);
  const target = (r) => {
    const hb = leadHitbox(r);
    const cw = CONFIG.chimneyWidth * r.scale;
    const c = r.chimneys.find((ch) => ch.x + cw >= r.leadX - hb.half);
    const p = r.powerups.find((pu) => pu.x >= r.leadX - hb.half);
    if (p && (!c || p.x < c.x)) return p.y;
    return (c ? c.top : r.gapPlan) + r.gap / 2;
  };

  // A human-ish player taps at most CONFIG.tapsPerSecond on the powerup legs (chimney ->
  // powerup -> next chimney), which are the legs the reach rule plans. Elsewhere it is
  // uncapped: the base game's chimney-to-chimney climbs are not part of this rule.
  test('a 3 taps/s player flies to powerups and the next gap without dying', () => {
    const chance = CONFIG.powerupChance;
    CONFIG.powerupChance = 1;
    let picked = 0;
    let offered = 0;
    try {
      for (let seed = 1; seed <= 200; seed += 1) {
        const r = playing({ rand: mulberry32(seed) });
        r.y = r.gapPlan + r.gap / 2;
        let frames = 0;
        let cool = 0;
        let capUntil = -1;
        while (r.score < 40 && frames < 60 * 200) {
          const hb = leadHitbox(r);
          const cw = CONFIG.chimneyWidth * r.scale;
          const c = r.chimneys.find((ch) => ch.x + cw >= r.leadX - hb.half);
          const p = r.powerups.find((pu) => pu.x >= r.leadX - hb.half);
          const onPowerup = p && (!c || p.x < c.x);
          if (onPowerup) capUntil = r.score + 1;
          const capped = r.score < capUntil;
          const ty = Math.min(Math.max(target(r), 50), H - 70);
          if ((!capped || cool <= 0) && r.y - flapRise >= ty - 10) {
            flap(r);
            cool = 1 / CONFIG.tapsPerSecond;
          }
          cool -= DT;
          const before = r.powerups.length;
          step(r, DT);
          if (r.powerups.length > before) offered += 1;
          frames += 1;
          if (r.state === 'dead')
            throw new Error(`bot died: seed ${seed}, score ${r.score}, capped ${capped}`);
        }
        picked += r.events.filter((e) => e.type === 'pickup').length;
      }
    } finally {
      CONFIG.powerupChance = chance;
    }
    expect(picked / offered).toBeGreaterThanOrEqual(0.9);
  });
});

describe('powerup pickup for a sloppy player', () => {
  // 3 taps/s on powerup legs, aims up to 25px off, each tap up to 0.1s late.
  const pickupRate = (score) => {
    const flapRise = (CONFIG.flapVy * CONFIG.flapVy) / (2 * CONFIG.gravity);
    const saved = { ...CONFIG };
    Object.assign(CONFIG, { powerupChance: 1, powerupEveryChimneys: 0 });
    let picked = 0;
    let offered = 0;
    try {
      for (let seed = 1; seed <= 150; seed += 1) {
        const rand = mulberry32(seed);
        const r = playing({ rand });
        r.score = score;
        r.y = r.gapPlan + r.gap / 2;
        let frames = 0;
        let cool = 0;
        let due = -1;
        let err = 0;
        let last = null;
        while (r.score < score + 12 && frames < 60 * 200 && r.state !== 'dead') {
          const hb = leadHitbox(r);
          const c = r.chimneys.find((ch) => ch.x + CONFIG.chimneyWidth * r.scale >= r.leadX - hb.half);
          const p = r.powerups.find((pu) => pu.x >= r.leadX - hb.half);
          const onP = p && (!c || p.x < c.x);
          const key = onP ? `p${offered}` : `c${c ? c.top : 0}`;
          if (key !== last) {
            err = (rand() * 2 - 1) * 25;
            last = key;
          }
          const want = onP ? p.y + err : (c ? c.top : r.gapPlan) + r.gap / 2;
          const ty = Math.min(Math.max(want, 50), H - 70);
          if (due < 0 && cool <= 0 && r.y - flapRise >= ty - 10)
            due = frames + Math.round((rand() * 0.1) / DT);
          if (due >= 0 && frames >= due) {
            flap(r);
            due = -1;
            cool = onP ? 1 / CONFIG.tapsPerSecond : 0;
          }
          cool -= DT;
          const before = r.powerups.length;
          step(r, DT);
          if (r.powerups.length > before) offered += 1;
          frames += 1;
        }
        picked += r.events.filter((e) => e.type === 'pickup').length;
      }
    } finally {
      Object.assign(CONFIG, saved);
    }
    return picked / offered;
  };

  test.each([5, 20, 40, 60])('picks up at least 75%% at score %i', (score) => {
    expect(pickupRate(score)).toBeGreaterThanOrEqual(0.75);
  });
});

describe('portal warning and miss events', () => {
  test('a portal emits portalWarn with its side once it is within the warn lead', () => {
    const r = playing({ rand: fixed(0) });
    const speed = speedFor(0, r.scale);
    r.portals = [{ x: r.leadX + speed * (CONFIG.portalWarnLeadS + 1), side: 'top' }];
    step(r, DT);
    expect(r.events.some((e) => e.type === 'portalWarn')).toBe(false);
    r.portals[0].x = r.leadX + speed * (CONFIG.portalWarnLeadS - 0.5);
    step(r, DT);
    expect(r.events).toContainEqual({ type: 'portalWarn', side: 'top' });
  });

  test('a portal that scrolls out unentered emits portalMiss once', () => {
    const r = playing({ rand: fixed(0.5) });
    r.portals = [{ x: -1000, side: 'bottom' }];
    step(r, DT);
    step(r, DT);
    expect(r.events.filter((e) => e.type === 'portalMiss')).toEqual([{ type: 'portalMiss', side: 'bottom' }]);
  });

  test('entering a portal emits portalEnter, not portalMiss', () => {
    const r = playing({ rand: fixed(0.5) });
    r.portals = [{ x: r.leadX, side: 'bottom' }];
    enterBonus(r, 'bottom');
    expect(r.events.some((e) => e.type === 'portalMiss')).toBe(false);
  });
});

describe('portal warning lead time', () => {
  // Time from the warning to the portal reaching the lead, in seconds.
  const leadAtWarn = (score) => {
    const r = playing({ rand: fixed(0.5) });
    r.score = score;
    r.portals = [{ x: r.leadX + speedFor(score, r.scale) * (CONFIG.portalWarnLeadS + 2), side: 'bottom' }];
    const dt = 1 / 120;
    for (let i = 0; i < 120 * (CONFIG.portalWarnLeadS + 4); i += 1) {
      r.y = r.gapPlan + r.gap / 2;
      r.vy = 0;
      const before = r.events.length;
      const speed = speedFor(r.score, r.scale); // the score, and so the speed, rises as chimneys pass
      const leadBefore = (r.portals[0].x - r.leadX) / speed;
      step(r, dt);
      if (r.events.slice(before).some((e) => e.type === 'portalWarn')) return leadBefore;
    }
    return null;
  };

  test.each([8, 30, 60])('score %i warns a fixed time before arrival, at any speed', (score) => {
    expect(leadAtWarn(score)).toBeCloseTo(CONFIG.portalWarnLeadS, 1);
  });

  // A rolled portal: from the roll until santa reaches it, at a fixed height in the gaps.
  const rolledPortal = (score) => {
    const r = run({ rand: fixed(0) });
    r.graceLeft = 0;
    r.state = 'playing';
    r.score = score;
    r.chimneysSincePortal = CONFIG.portalEveryChimneys;
    r.sinceSpawn = CONFIG.spawnIntervalMs;
    const dt = 1 / 120;
    let t = 0;
    let warnAt = null;
    for (let i = 0; i < 120 * 40; i += 1) {
      for (const c of r.chimneys) c.broken = true; // let santa fly straight through
      r.y = H / 2;
      r.vy = 0;
      step(r, dt);
      t += dt;
      if (warnAt === null && r.events.some((e) => e.type === 'portalWarn')) warnAt = t;
      r.events.length = 0;
      const p = r.portals[0];
      if (p && p.x <= r.leadX) return { warnAt, arriveAt: t };
    }
    return null;
  };

  test.each([8, 30, 60])(
    'score %i: a rolled portal starts its song the warn lead before it arrives',
    (score) => {
      const { warnAt, arriveAt } = rolledPortal(score);
      expect(warnAt).not.toBeNull();
      expect(arriveAt - warnAt).toBeCloseTo(CONFIG.portalWarnLeadS, 0);
      expect(CONFIG.portalWarnLeadS).toBe(12);
    },
  );
});
