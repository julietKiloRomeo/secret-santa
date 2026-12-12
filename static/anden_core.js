// Flappy Santa rules, no rendering. Units are logical px at a 400px-wide reference
// (scaled by run.scale), seconds for time. Tune here.
export const CONFIG = {
  gravity: 800, // px/s^2
  flapVy: -260, // px/s
  baseSpeed: 120, // px/s
  speedPerScore: 3, // px/s per point
  playerXRatio: 0.18,
  leadOffsetRatio: 0.145,
  secondOffsetRatio: 0.085,
  thirdOffsetRatio: 0.055,
  gapRatio: 0.4125, // 0.275 * 1.5, gap as fraction of width
  gapMin: 48,
  reindeerHitBoxScale: 0.72,
  graceMs: 1200,
  spawnIntervalMs: 3000,
  chimneyWidth: 40,
  levelTwoScore: 25,
  levelThreeScore: 50,
  powerupChance: 0.18, // per chimney spawn, once the rules below allow one
  powerupMinScore: 3,
  powerupEveryChimneys: 2, // min chimneys spawned since the last powerup
  powerupEdgeMin: 60, // px from top/bottom edge
  powerupEdgeMax: 80,
  powerupRadius: 14,
  powerupReachMargin: 0.6, // fraction of the physical reach bound we trust
};

// Frames of lead-y history; trailing reindeer sample it so they follow the same path with a delay.
export const TRAIL_LEN = 60;

export const levelFor = (score) =>
  score >= CONFIG.levelThreeScore ? 3 : score >= CONFIG.levelTwoScore ? 2 : 1;

export const speedFor = (score, scale) => (CONFIG.baseSpeed + score * CONFIG.speedPerScore) * scale;

export function createRun({ width, height, rand = Math.random }) {
  const scale = width / 400;
  const run = {
    width,
    height,
    scale,
    rand,
    state: 'grace', // grace -> playing -> dead
    graceLeft: CONFIG.graceMs,
    birdW: Math.max(28, Math.round(width * 0.12)),
    birdH: Math.max(28, Math.round(width * 0.12 * (148 / 109))),
    gap: Math.max(CONFIG.gapMin, Math.round(width * CONFIG.gapRatio)),
    playerX: Math.round(width * CONFIG.playerXRatio),
    leadX: Math.round(width * CONFIG.playerXRatio) + Math.round(width * CONFIG.leadOffsetRatio),
    y: height / 2,
    vy: 0,
    chimneys: [],
    score: 0,
    sinceSpawn: 0,
    gapPlan: null, // next gap top, shown as a hint before it spawns
    powerups: [], // [{x, y, kind: 'shield' | 'ghost', taken}]
    chimneysSincePowerup: 0,
    shields: 0,
    ghostTarget: null, // chimney the ghost passes through
    ghostPending: false, // ghost picked with no chimney ahead: targets the next spawn
    lastPickup: null,
    events: [], // {type: 'pickup', kind} | {type: 'shieldBreak'}; the view drains it
    trail: new Array(TRAIL_LEN).fill(height / 2),
  };
  run.gapPlan = pickGapTop(run);
  return run;
}

// Level 2 hints the next gap one second before it spawns; level 3 always does.
export function previewActive(run) {
  if (run.score >= CONFIG.levelThreeScore) return true;
  return run.score >= CONFIG.levelTwoScore && run.sinceSpawn >= CONFIG.spawnIntervalMs - 1000;
}

function pickGapTop(run) {
  return 30 + run.rand() * gapSpan(run);
}

export const gapSpan = (run) => Math.max(30, run.height - run.gap - 60) * 0.9;

export function flap(run) {
  run.graceLeft = 0;
  if (run.state === 'grace') run.state = 'playing';
  if (run.state === 'playing') run.vy = CONFIG.flapVy * run.scale;
}

// Ghost lasts until its target chimney is passed.
export const ghostActive = (run) => run.ghostPending || Boolean(run.ghostTarget && !run.ghostTarget.passed);

// Conservative: can the lead move from fromY to toY within t seconds? Climb is capped by
// flapping every frame (|flapVy|); a fall is the free fall from a fresh flap. Both get a margin.
export function canReach(run, fromY, toY, t) {
  const up = Math.abs(CONFIG.flapVy) * run.scale;
  const dy = toY - fromY;
  const max = dy < 0 ? up * t : Math.max(0, 0.5 * CONFIG.gravity * run.scale * t * t - up * t);
  return Math.abs(dy) <= max * CONFIG.powerupReachMargin;
}

// Lead travel time between leaving the chimney and touching the powerup, and between the
// powerup and the next chimney (the powerup sits midway, so both legs are equal).
function powerupLegTime(run, speed) {
  const dist = speed * (CONFIG.spawnIntervalMs / 1000);
  return Math.max(0, (dist - CONFIG.chimneyWidth * run.scale) / 2 - leadHitbox(run).half) / speed;
}

function maybeSpawnPowerup(run, c, speed) {
  if (run.score < CONFIG.powerupMinScore || run.powerups.length) return;
  if (run.chimneysSincePowerup < CONFIG.powerupEveryChimneys) return;
  if (run.rand() >= CONFIG.powerupChance) return;
  const s = run.scale;
  const t = powerupLegTime(run, speed);
  const fromY = c.top + run.gap / 2;
  const off = (CONFIG.powerupEdgeMin + run.rand() * (CONFIG.powerupEdgeMax - CONFIG.powerupEdgeMin)) * s;
  const sides = run.rand() < 0.5 ? [off, run.height - off] : [run.height - off, off];
  const y = sides.find((py) => canReach(run, fromY, py, t));
  if (y === undefined) return;
  // Next gap: uniform over the tops whose centre is reachable from the powerup.
  let lo = 30;
  let hi = 30 + gapSpan(run);
  while (lo <= hi && !canReach(run, y, lo + run.gap / 2, t)) lo += 1;
  while (hi >= lo && !canReach(run, y, hi + run.gap / 2, t)) hi -= 1;
  if (lo > hi) return;
  run.gapPlan = lo + run.rand() * (hi - lo);
  const cw = CONFIG.chimneyWidth * s;
  const dist = speed * (CONFIG.spawnIntervalMs / 1000);
  const kind = run.rand() < 0.5 ? 'shield' : 'ghost';
  run.powerups.push({ x: c.x + cw + (dist - cw) / 2, y, kind, taken: false });
  run.chimneysSincePowerup = 0;
}

function pickUp(run, p) {
  p.taken = true;
  run.lastPickup = p.kind;
  run.events.push({ type: 'pickup', kind: p.kind });
  if (p.kind === 'shield') {
    run.shields += 1;
    return;
  }
  // shortcut: a second ghost while one is active keeps the current target, no extension.
  if (ghostActive(run)) return;
  const half = leadHitbox(run).half;
  const cw = CONFIG.chimneyWidth * run.scale;
  const target = run.chimneys.find((c) => !c.passed && c.x + cw >= run.leadX - half);
  if (target) {
    run.ghostTarget = target;
    target.ghosted = true;
  } else run.ghostPending = true;
}

export function leadHitbox(run) {
  const half = (run.birdW * CONFIG.reindeerHitBoxScale) / 2;
  return { half, halfH: (run.birdH * CONFIG.reindeerHitBoxScale) / 2 };
}

// Advance the run by dt seconds.
export function step(run, dt) {
  if (run.state === 'dead') return run;
  if (run.state === 'grace') {
    run.graceLeft -= dt * 1000;
    if (run.graceLeft <= 0) run.state = 'playing';
    run.trail.unshift(run.y);
    run.trail.length = TRAIL_LEN;
    return run;
  }
  if (run.state !== 'playing') return run;

  run.vy += CONFIG.gravity * run.scale * dt;
  run.y += run.vy * dt;
  run.trail.unshift(run.y);
  run.trail.length = TRAIL_LEN;

  const speed = speedFor(run.score, run.scale);
  run.sinceSpawn += dt * 1000;
  if (run.sinceSpawn >= CONFIG.spawnIntervalMs) {
    run.sinceSpawn = 0;
    const c = { x: run.width + 10, top: run.gapPlan, passed: false };
    run.chimneys.push(c);
    run.chimneysSincePowerup += 1;
    if (run.ghostPending) {
      run.ghostPending = false;
      run.ghostTarget = c;
      c.ghosted = true;
    }
    run.gapPlan = pickGapTop(run);
    maybeSpawnPowerup(run, c, speed);
  }

  for (const c of run.chimneys) {
    c.x -= speed * dt;
    if (!c.passed && c.x + CONFIG.chimneyWidth * run.scale < run.leadX) {
      c.passed = true;
      run.score += 1;
    }
  }
  run.chimneys = run.chimneys.filter((c) => c.x > -80 * run.scale);

  const { half, halfH } = leadHitbox(run);
  const pr = CONFIG.powerupRadius * run.scale;
  for (const p of run.powerups) {
    p.x -= speed * dt;
    if (Math.abs(p.x - run.leadX) < half + pr && Math.abs(p.y - run.y) < halfH + pr) pickUp(run, p);
  }
  run.powerups = run.powerups.filter((p) => !p.taken && p.x > -40 * run.scale);
  if (run.ghostTarget?.passed) run.ghostTarget = null;

  if (collides(run)) run.state = 'dead';
  return run;
}

function collides(run) {
  const { half, halfH } = leadHitbox(run);
  if (run.y - halfH <= 0 || run.y + halfH >= run.height) return true;
  const right = CONFIG.chimneyWidth * run.scale;
  for (const c of run.chimneys) {
    if (c.broken || c.ghosted) continue; // ghosted stays harmless while the hitbox is still leaving it
    const overlapX = run.leadX + half > c.x && run.leadX - half < c.x + right;
    if (overlapX && (run.y - halfH < c.top || run.y + halfH > c.top + run.gap)) {
      if (run.shields <= 0) return true;
      run.shields -= 1;
      c.broken = true;
      run.events.push({ type: 'shieldBreak' });
    }
  }
  return false;
}
