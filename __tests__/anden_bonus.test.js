import {
  createRun,
  flap,
  step,
  gapSpan,
  speedFor,
  leadHitbox,
  enterBonus,
  portalOpening,
  CONFIG,
} from '../static/anden_core';
import { BONUS, stepBonus } from '../static/anden_bonus';

const W = 400;
const H = 800;
const DT = 1 / 60;
const fixed = (v) => () => v;

const playing = (opts = {}) => {
  const r = createRun({ width: W, height: H, rand: fixed(0.5), ...opts });
  r.graceLeft = 0;
  r.state = 'playing';
  return r;
};

const mulberry32 = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const withConfig = (patch, fn) => {
  const old = Object.fromEntries(Object.keys(patch).map((k) => [k, CONFIG[k]]));
  Object.assign(CONFIG, patch);
  try {
    return fn();
  } finally {
    Object.assign(CONFIG, old);
  }
};

const spawnOnce = (r) => {
  r.sinceSpawn = CONFIG.spawnIntervalMs;
  step(r, 0);
};

const portalReady = (opts) => {
  const r = playing({ rand: fixed(0), ...opts });
  r.score = CONFIG.portalMinScore;
  r.chimneysSincePortal = CONFIG.portalEveryChimneys;
  r.y = r.gapPlan + r.gap / 2;
  return r;
};

// Runs the bonus round to its end with no input.
const finishBonus = (r) => {
  let frames = 0;
  while (r.mode !== 'main' && frames < 60 * 30) {
    step(r, DT);
    frames += 1;
  }
  expect(r.mode).toBe('main');
};

describe('run defaults', () => {
  test('a new run is in the main game with an empty sled and no portals', () => {
    const r = playing();
    expect(r.mode).toBe('main');
    expect(r.bonus).toBeNull();
    expect(r.presents).toBe(0);
    expect(r.portals).toEqual([]);
  });
});

describe('portal spawning', () => {
  test('rolls at a chimney spawn, then opens portalPlanSpawns chimneys later', () => {
    const r = portalReady();
    spawnOnce(r);
    expect(r.portals).toEqual([]);
    expect(r.portalPending.side).toBe('bottom');
    for (let i = 1; i < CONFIG.portalPlanSpawns; i += 1) spawnOnce(r);
    expect(r.portals).toEqual([]);
    spawnOnce(r);
    expect(r.portals).toHaveLength(1);
    const p = r.portals[0];
    const c = r.chimneys[r.chimneys.length - 1];
    const cw = CONFIG.chimneyWidth * r.scale;
    const dist = speedFor(r.score, r.scale) * (CONFIG.spawnIntervalMs / 1000);
    expect(p.side).toBe('bottom');
    expect(p.x).toBeCloseTo(c.x + cw + (dist - cw) / 2);
    expect(r.portalPending).toBeNull();
  });

  test('bottom portals only with an empty sled, top portals only with presents', () => {
    const r = portalReady();
    r.presents = 1;
    spawnOnce(r);
    expect(r.portalPending.side).toBe('top');
  });

  test('the planned gap lets the lead reach the portal edge', () => {
    for (const side of ['top', 'bottom']) {
      const r = portalReady();
      if (side === 'top') r.presents = 2;
      for (let i = 0; i < CONFIG.portalPlanSpawns; i += 1) spawnOnce(r);
      const center = r.gapPlan + r.gap / 2;
      if (side === 'top') expect(center).toBeLessThan(H / 2);
      else expect(center).toBeGreaterThan(H / 2);
      expect(r.gapPlan).toBeGreaterThanOrEqual(30);
      expect(r.gapPlan).toBeLessThanOrEqual(30 + gapSpan(r));
    }
  });

  test('respects min score, cooldown and chance', () => {
    const low = portalReady();
    low.score = CONFIG.portalMinScore - 1;
    spawnOnce(low);
    expect(low.portalPending).toBeFalsy();

    const cool = portalReady();
    cool.chimneysSincePortal = CONFIG.portalEveryChimneys - 2;
    spawnOnce(cool);
    expect(cool.portalPending).toBeFalsy();

    const unlucky = portalReady({ rand: fixed(0.99) });
    spawnOnce(unlucky);
    expect(unlucky.portalPending).toBeFalsy();
  });

  test('never shares the screen with a powerup', () => {
    const r = portalReady();
    r.powerups.push({ x: 300, y: 70, kind: 'shield', taken: false });
    spawnOnce(r);
    expect(r.portalPending).toBeFalsy();

    const r2 = portalReady();
    r2.portals.push({ x: 300, side: 'bottom' });
    r2.chimneysSincePowerup = 5;
    spawnOnce(r2);
    expect(r2.powerups).toEqual([]);
  });

  test('portals scroll with the chimneys', () => {
    const r = playing();
    r.portals.push({ x: 300, side: 'bottom' });
    step(r, 0.1);
    expect(r.portals[0].x).toBeCloseTo(300 - speedFor(0, 1) * 0.1);
  });
});

describe('portal opening', () => {
  test('passes the lead for at least the window at any speed, never below the min width', () => {
    for (const score of [0, 8, 25, 40, 60, 100]) {
      const r = playing();
      r.score = score;
      const w = portalOpening(r);
      expect(w).toBeGreaterThanOrEqual(CONFIG.portalWidth);
      expect(w / speedFor(score, r.scale)).toBeGreaterThanOrEqual(CONFIG.portalWindowS - 1e-9);
    }
  });

  test('a fast run enters near the rim of the wider opening', () => {
    const r = playing();
    r.score = 60;
    const { halfH } = leadHitbox(r);
    r.portals.push({ x: r.leadX + portalOpening(r) * 0.45, side: 'top' });
    r.y = halfH + 1;
    r.vy = -300;
    step(r, DT);
    expect(r.mode).toBe('top');
  });

  test('top openings are wider, so a lead off by 0.8x the old half-width still enters', () => {
    const r = playing();
    r.score = 25;
    const old = portalOpening(r);
    expect(portalOpening(r, 'top')).toBeCloseTo(old * CONFIG.topPortalFactor);
    expect(portalOpening(r, 'bottom')).toBe(old);
    const { halfH } = leadHitbox(r);
    r.portals.push({ x: r.leadX + old * 0.8, side: 'top' });
    r.y = halfH + 1;
    r.vy = -300;
    step(r, DT);
    expect(r.mode).toBe('top');
  });
});

describe('portal entry', () => {
  const atEdge = (side, dx = 0) => {
    const r = playing();
    const { halfH } = leadHitbox(r);
    r.portals.push({ x: r.leadX + dx, side });
    r.y = side === 'top' ? halfH + 1 : H - halfH - 1;
    r.vy = side === 'top' ? -300 : 300;
    step(r, DT);
    return r;
  };

  test('leaving the screen through the opening enters the bonus round', () => {
    for (const side of ['top', 'bottom']) {
      const r = atEdge(side);
      expect(r.state).toBe('playing');
      expect(r.mode).toBe(side);
      expect(r.events).toContainEqual({ type: 'portalEnter', side });
      expect(r.portals).toEqual([]);
    }
  });

  test('leaving elsewhere still kills, even with a shield', () => {
    const r = playing();
    r.shields = 2;
    r.portals.push({ x: r.leadX + CONFIG.portalWidth * 2, side: 'bottom' });
    r.y = H - leadHitbox(r).halfH - 1;
    r.vy = 300;
    step(r, DT);
    expect(r.state).toBe('dead');
  });

  test('the wrong edge kills', () => {
    const r = playing();
    r.portals.push({ x: r.leadX, side: 'top' });
    r.y = H - leadHitbox(r).halfH - 1;
    r.vy = 300;
    step(r, DT);
    expect(r.state).toBe('dead');
  });
});

describe('Under tagene (bottom)', () => {
  const bottom = () => {
    const r = playing();
    enterBonus(r, 'bottom');
    return r;
  };

  test('places three presents near the edges, each with a bat on the far side', () => {
    const r = bottom();
    const b = r.bonus;
    expect(b.timeLeft).toBe(BONUS.bottomDurationMs);
    expect(b.presents).toHaveLength(3);
    expect(b.bats).toHaveLength(3);
    b.presents.forEach((p, i) => {
      expect(Math.min(p.y, H - p.y)).toBeCloseTo(BONUS.presentEdge);
      expect(p.x).toBeGreaterThan(r.leadX);
      // the bat's home sits on the opposite side of the screen from its present
      expect(Math.sign(b.bats[i].homeY - H / 2)).toBe(-Math.sign(p.y - H / 2));
    });
  });

  test('bats bob up and down at 2 Hz with an amplitude of 14% of the screen height', () => {
    const r = bottom();
    const bat = r.bonus.bats[0];
    const ys = [];
    for (let i = 0; i < 60; i += 1) {
      stepBonus(r, DT);
      ys.push(bat.y);
    }
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.21 * H);
    expect(Math.max(...ys) - bat.homeY).toBeLessThanOrEqual(BONUS.batBobH * H + 1);
  });

  test('bats weave sideways as a sine with a 2 s period and 25% of the width amplitude', () => {
    const r = bottom();
    const bat = r.bonus.bats[0];
    // Scroll is removed so only the weave shows: bat.x - homeX is the weave offset.
    const offsets = [];
    for (let i = 0; i < 120; i += 1) {
      stepBonus(r, DT);
      offsets.push(bat.x - bat.homeX);
    }
    expect(Math.max(...offsets) - Math.min(...offsets)).toBeCloseTo(2 * BONUS.batWeaveW * W, -1);
    // a full period later the offset is back where it started
    stepBonus(r, 0);
    expect(bat.x - bat.homeX).toBeCloseTo(offsets[offsets.length - 1], 0);
  });

  test('touching a bat ends the under round at once and keeps the presents collected', () => {
    const r = bottom();
    r.presents = 2;
    const bat = r.bonus.bats[0];
    bat.homeX = r.leadX;
    bat.homeY = r.y;
    bat.t = 0;
    step(r, DT);
    expect(r.mode).toBe('main');
    expect(r.presents).toBe(2);
    expect(r.events).toContainEqual({ type: 'portalExit', side: 'bottom' });
    expect(r.state).toBe('playing');
  });

  test('a bat that is not touching does not end the round', () => {
    const r = bottom();
    const bat = r.bonus.bats[0];
    bat.x = r.leadX + 200;
    bat.y = r.y;
    step(r, 0);
    expect(r.mode).toBe('bottom');
  });

  test('flap physics apply and edges only bump', () => {
    const r = bottom();
    flap(r);
    expect(r.vy).toBeCloseTo(CONFIG.flapVy);
    r.y = H;
    r.vy = 500;
    step(r, DT);
    expect(r.state).toBe('playing');
    expect(r.y).toBeCloseTo(H - leadHitbox(r).halfH);
    expect(r.vy).toBe(0);
    r.y = 0;
    r.vy = -500;
    step(r, DT);
    expect(r.y).toBeCloseTo(leadHitbox(r).halfH);
  });

  test('collecting a present fills the sled and scores', () => {
    const r = bottom();
    const p = r.bonus.presents[0];
    r.bonus.bats = [];
    p.x = r.leadX;
    r.y = p.y;
    step(r, 0);
    expect(r.presents).toBe(1);
    expect(r.score).toBe(BONUS.presentPoints);
    expect(r.events).toContainEqual({ type: 'present' });
    expect(r.bonus.presents.filter((q) => !q.taken)).toHaveLength(2);
  });

  test('the sled holds at most three presents', () => {
    const r = bottom();
    r.presents = 3;
    const p = r.bonus.presents[0];
    r.bonus.bats = [];
    p.x = r.leadX;
    r.y = p.y;
    step(r, 0);
    expect(r.presents).toBe(3);
  });

  // Human-ish player: at most CONFIG.tapsPerSecond, aims up to `aim` px off each target and
  // fires each tap up to `jitter` s late. Returns presents collected.
  // Plans a square-wave target y over time: each level is a present's height, and the switch to
  // the next level waits until the previous present's bat is behind the lead at the far end of its
  // weave, so the climb or drop between presents never crosses a bat.
  const planSquareWave = (r) => {
    const { half } = leadHitbox(r);
    const s = r.scale;
    const v = BONUS.bottomSpeed * s;
    const batReach = BONUS.batWeaveW * r.width + (BONUS.batSize / 2) * s;
    const { presents, bats } = r.bonus;
    return presents.map((p, i) => ({
      y: p.y,
      until: i + 1 < presents.length ? (bats[i].homeX + batReach - (r.leadX - half)) / v : Infinity,
    }));
  };

  const humanUnder = (seed, aim, jitter) => {
    const flapRise = (CONFIG.flapVy * CONFIG.flapVy) / (2 * CONFIG.gravity);
    const rand = mulberry32(seed);
    const r = playing({ rand });
    enterBonus(r, 'bottom');
    const wave = planSquareWave(r);
    let cool = 0;
    let due = -1;
    let frames = 0;
    let level = -1;
    let err = 0;
    while (r.mode === 'bottom') {
      const t = frames * DT;
      const next = wave.findIndex((w) => t < w.until);
      if (next !== level) {
        level = next;
        err = (rand() * 2 - 1) * aim;
      }
      // Track the wave at full tap rate: tap whenever the peak of the next flap stays below target.
      if (due < 0 && cool <= 0 && r.y - flapRise >= wave[level].y + err - 10) {
        due = frames + Math.round((rand() * jitter) / DT);
      }
      if (due >= 0 && frames >= due) {
        flap(r);
        due = -1;
        cool = 1 / CONFIG.tapsPerSecond;
      }
      cool -= DT;
      step(r, DT);
      frames += 1;
    }
    return r.presents;
  };

  test('a precise 3 taps/s player always collects all three presents', () => {
    for (let seed = 1; seed <= 100; seed += 1) expect([seed, humanUnder(seed, 0, 0)]).toEqual([seed, 3]);
  });

  test('a sloppy 3 taps/s player collects all three in most rounds', () => {
    let all = 0;
    for (let seed = 1; seed <= 100; seed += 1) all += humanUnder(seed, 25, 0.1) === 3;
    expect(all).toBeGreaterThanOrEqual(80);
  });

  test('ends after its duration and shoots santa up from the bottom', () => {
    const r = bottom();
    finishBonus(r);
    expect(r.events).toContainEqual({ type: 'portalExit', side: 'bottom' });
    expect(r.y).toBeGreaterThan(H * 0.85);
    expect(r.vy).toBeLessThan(0);
    expect(r.bonus).toBeNull();
  });
});

describe('Over tagene (top)', () => {
  const top = (presents = 3) => {
    const r = playing();
    r.presents = presents;
    enterBonus(r, 'top');
    return r;
  };

  test('santa stays at the top, gravity does not apply', () => {
    const r = top();
    const y = r.y;
    expect(y).toBeLessThan(H * 0.2);
    for (let i = 0; i < 30; i += 1) step(r, DT);
    expect(r.y).toBe(y);
    expect(r.bonus.chimneys).toHaveLength(3);
  });

  test('taps right after entering are ignored, then drop presents', () => {
    const r = top();
    flap(r);
    expect(r.bonus.drops).toEqual([]);
    expect(r.presents).toBe(3);
    for (let t = 0; t < BONUS.topTapGraceMs; t += DT * 1000) step(r, DT);
    flap(r);
    expect(r.bonus.drops).toHaveLength(1);
    expect(r.presents).toBe(2);
  });

  test('a tap drops a present only if the sled has one', () => {
    const r = top(0);
    r.bonus.timeLeft -= BONUS.topTapGraceMs;
    flap(r);
    expect(r.bonus.drops).toEqual([]);
    r.presents = 2;
    flap(r);
    expect(r.presents).toBe(1);
    expect(r.bonus.drops).toHaveLength(1);
  });

  test('a present landing in a chimney opening hits once per chimney', () => {
    const r = top();
    const b = r.bonus;
    const c = b.chimneys[0];
    c.x = r.playerX - BONUS.topChimneyWidth / 2;
    b.drops.push({ x: r.playerX, y: b.chimneyY - 1, vy: 300 });
    b.drops.push({ x: r.playerX, y: b.chimneyY - 1, vy: 300 });
    const speed = BONUS.topSpeed;
    step(r, 0.01);
    expect(b.hits).toBe(1);
    expect(c.hit).toBe(true);
    expect(r.score).toBe(BONUS.hitPoints);
    expect(r.events.filter((e) => e.type === 'deliveryHit')).toEqual([
      { type: 'deliveryHit', hits: 1, x: c.x },
    ]);
    expect(b.drops).toEqual([]);
    expect(c.x).toBeCloseTo(r.playerX - BONUS.topChimneyWidth / 2 - speed * 0.01);
  });

  test('a miss is lost without a hit', () => {
    const r = top();
    const b = r.bonus;
    b.chimneys[0].x = r.playerX + 200;
    b.drops.push({ x: r.playerX, y: b.chimneyY - 1, vy: 300 });
    step(r, 0.01);
    expect(b.hits).toBe(0);
    expect(b.drops).toEqual([]);
  });

  test('timed drops hit all three chimneys', () => {
    const r = top();
    const b = r.bonus;
    const fall = Math.sqrt((2 * (b.chimneyY - r.y)) / CONFIG.gravity);
    const lead = BONUS.topSpeed * fall; // chimney must be this far right when dropping
    const cw = BONUS.topChimneyWidth;
    while (r.mode === 'top') {
      const next = b.chimneys.find((c) => !c.dropped);
      if (next && next.x + cw / 2 - r.playerX <= lead) {
        next.dropped = true;
        flap(r);
      }
      step(r, DT);
    }
    expect(r.deliveryHits).toBe(3);
    expect(r.events).toContainEqual({ type: 'delivery', hits: 3 });
    expect(r.presents).toBe(0);
  });

  test('ends after the third chimney, keeps unused presents, enters from the top', () => {
    const r = top(2);
    finishBonus(r);
    expect(r.presents).toBe(2);
    expect(r.deliveryHits).toBe(0);
    expect(r.events).toContainEqual({ type: 'delivery', hits: 0 });
    expect(r.events).toContainEqual({ type: 'portalExit', side: 'top' });
    expect(r.y).toBeLessThan(H * 0.2);
    expect(r.vy).toBeGreaterThanOrEqual(0);
  });

  test('ends by duration at the latest', () => {
    const r = top();
    r.bonus.chimneys.forEach((c) => (c.x = 5000));
    let t = 0;
    while (r.mode === 'top') {
      step(r, DT);
      t += DT * 1000;
    }
    expect(t).toBeLessThanOrEqual(BONUS.topDurationMs + 20);
  });
});

describe('return to the main game', () => {
  const bot = (r) => {
    const flapRise = (CONFIG.flapVy * CONFIG.flapVy) / (2 * CONFIG.gravity);
    const hb = leadHitbox(r);
    const cw = CONFIG.chimneyWidth * r.scale;
    const c = r.chimneys.find((ch) => ch.x + cw >= r.leadX - hb.half);
    const ty = Math.min(Math.max((c ? c.top : r.gapPlan) + r.gap / 2, 50), H - 70);
    if (r.y - flapRise >= ty - 10) flap(r);
  };

  test('clears the way: nothing within the clear time, powerups and portals gone', () => {
    for (const side of ['top', 'bottom']) {
      const r = playing();
      r.score = 40;
      r.chimneys.push({ x: r.leadX + 30, top: 100, passed: false });
      r.powerups.push({ x: 200, y: 70, kind: 'shield', taken: false });
      enterBonus(r, side);
      finishBonus(r);
      const speed = speedFor(r.score, r.scale);
      const { half } = leadHitbox(r);
      expect(r.powerups).toEqual([]);
      expect(r.portals).toEqual([]);
      for (const c of r.chimneys) {
        expect((c.x - r.leadX - half) / speed).toBeGreaterThanOrEqual(CONFIG.returnClearS - 0.01);
      }
    }
  });

  test('ghost targets cleared on return carry over to the next spawns', () => {
    const r = playing();
    const c1 = { x: r.leadX + 40, top: 100, passed: false, ghosted: true };
    const c2 = { x: r.leadX + 300, top: 100, passed: false, ghosted: true };
    r.chimneys.push(c1, c2);
    r.ghostChimneys = [c1, c2];
    enterBonus(r, 'bottom');
    finishBonus(r);
    expect(r.ghostChimneys).toEqual([]);
    expect(r.ghostPending).toBe(2);
  });

  test('doing nothing for 1s after returning is safe, then a bot clears 3 chimneys', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      for (const side of ['top', 'bottom']) {
        const rand = mulberry32(seed);
        const r = playing({ rand });
        r.score = 8 + Math.floor(rand() * 40);
        if (side === 'top') r.presents = 1;
        enterBonus(r, side);
        finishBonus(r);
        for (let i = 0; i < 60; i += 1) step(r, DT);
        if (r.state === 'dead') throw new Error(`idle death: ${side} seed ${seed}`);
        const goal = r.score + 3;
        let frames = 0;
        while (r.score < goal && frames < 60 * 30) {
          bot(r);
          step(r, DT);
          frames += 1;
          if (r.state === 'dead') throw new Error(`bot died: ${side} seed ${seed} score ${r.score}`);
        }
        expect(r.score).toBe(goal);
      }
    }
  });
});

describe('portal bot', () => {
  const flapRise = (CONFIG.flapVy * CONFIG.flapVy) / (2 * CONFIG.gravity);
  // Where the lead leaves the screen (screen x offset of the portal, or null) if it flaps now
  // or not, then keeps flapping every frame (top) or never again (bottom).
  const exitOffset = (r, p, flapNow) => {
    const { halfH } = leadHitbox(r);
    const speed = speedFor(r.score, r.scale);
    const top = p.side === 'top';
    let y = r.y;
    let vy = flapNow || top ? CONFIG.flapVy : r.vy;
    for (let t = 0; t < 3; t += DT) {
      vy = top ? CONFIG.flapVy : vy + CONFIG.gravity * DT;
      y += vy * DT;
      if (top ? y - halfH <= 0 : y + halfH >= H) return p.x - speed * (t + DT) - r.leadX;
    }
    return null;
  };
  const inside = (off) => off !== null && Math.abs(off) <= CONFIG.portalWidth * 0.4;

  // Returns whether to flap this frame.
  const decide = (r) => {
    const hb = leadHitbox(r);
    const cw = CONFIG.chimneyWidth * r.scale;
    const c = r.chimneys.find((ch) => ch.x + cw >= r.leadX - hb.half);
    const p = r.portals.find((q) => q.x + CONFIG.portalWidth / 2 > r.leadX);
    let ty = Math.min(Math.max((c ? c.top : r.gapPlan) + r.gap / 2, 50), H - 70);
    if (p && (!c || p.x < c.x)) {
      const top = p.side === 'top';
      if (!p.go && inside(exitOffset(r, p, top))) p.go = true;
      if (p.go) return top;
      if (!top && inside(exitOffset(r, p, true))) {
        p.go = true;
        return true;
      }
      ty = top ? 60 : H - 75;
    }
    return r.y - flapRise >= ty - 10;
  };

  test('reaches every portal it is offered', () => {
    withConfig({ portalChance: 1, portalEveryChimneys: 0 }, () => {
      for (let seed = 1; seed <= 100; seed += 1) {
        for (const side of ['top', 'bottom']) {
          const r = playing({ rand: mulberry32(seed) });
          r.score = CONFIG.portalMinScore;
          if (side === 'top') r.presents = 1;
          r.y = r.gapPlan + r.gap / 2;
          let frames = 0;
          while (r.mode === 'main' && frames < 60 * 30) {
            if (decide(r)) flap(r);
            step(r, DT);
            frames += 1;
            if (r.state === 'dead') throw new Error(`died: ${side} seed ${seed} score ${r.score}`);
          }
          if (r.mode !== side) throw new Error(`missed: ${side} seed ${seed} score ${r.score}`);
        }
      }
    });
  });
});

// A human-like player: at most ~5.5 taps/s, climbs from the gap, and commits to the portal
// up to 0.2s early or late. Must get in most of the time even at high speed.
describe('portal sloppy player', () => {
  const flapRise = (CONFIG.flapVy * CONFIG.flapVy) / (2 * CONFIG.gravity);
  const attempt = (seed, side, score) => {
    const rand = mulberry32(seed);
    const r = playing({ rand });
    r.score = score;
    if (side === 'top') r.presents = 1;
    r.y = r.gapPlan + r.gap / 2;
    const hb = leadHitbox(r);
    let cool = 0;
    let frames = 0;
    let plan = null;
    while (r.mode === 'main' && frames < 60 * 30 && r.state !== 'dead') {
      const c = r.chimneys.find((ch) => ch.x + CONFIG.chimneyWidth >= r.leadX - hb.half);
      const p = r.portals.find((q) => q.x - portalOpening(r) / 2 < W);
      const gapY = (c ? c.top : r.gapPlan) + r.gap / 2;
      let want;
      if (p && (!c || p.x < c.x)) {
        const arrive = (p.x - r.leadX) / speedFor(r.score, r.scale);
        const reach =
          side === 'top'
            ? (r.y - hb.halfH) / 190
            : Math.sqrt((2 * Math.max(0, H - hb.halfH - r.y)) / CONFIG.gravity);
        if (plan === null && arrive <= reach) plan = frames + Math.round(((rand() * 2 - 1) * 0.2) / DT);
        if (side === 'top') want = plan !== null ? frames >= plan : r.y - flapRise >= gapY - 10;
        else want = plan === null && r.y - flapRise >= H - 140;
      } else want = r.y - flapRise >= Math.min(Math.max(gapY, 50), H - 70) - 10;
      if (want && cool <= 0) {
        flap(r);
        cool = 0.18;
      }
      cool -= DT;
      step(r, DT);
      frames += 1;
    }
    return r.mode === side;
  };

  test('gets into most portals at every speed', () => {
    withConfig({ portalChance: 1, portalEveryChimneys: 0 }, () => {
      for (const score of [10, 25, 40, 60]) {
        for (const side of ['top', 'bottom']) {
          let ok = 0;
          for (let seed = 1; seed <= 100; seed += 1) ok += attempt(seed, side, score);
          expect([score, side, ok >= 80]).toEqual([score, side, true]);
        }
      }
    });
  });
});

describe('round stretch', () => {
  test('both rounds and their spacing are twice the original length', () => {
    expect(BONUS.bottomDurationMs).toBe(17000);
    expect(BONUS.topDurationMs).toBe(14000);
    expect(BONUS.presentXs).toEqual([220, 1040, 1860]);
    expect(BONUS.topChimneyFirstX).toBe(880);
    expect(BONUS.topChimneySpacing).toBe(440);
  });
});
