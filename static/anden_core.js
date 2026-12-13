// Flappy Santa rules, no rendering. Units are logical px at a 400px-wide reference
// (scaled by run.scale), seconds for time. Tune here.
export const CONFIG = {
  gravity: 800, // px/s^2
  flapVy: -260, // px/s
  baseSpeed: 120, // px/s
  speedPerScore: 3, // px/s per point
  speedPerScoreL2: 5, // px/s per point from level 2, so shield-heavy runs do not drag on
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
  powerupEdgeMin: 100, // px from top/bottom edge; closer is too punishing with late taps
  powerupEdgeMax: 130,
  powerupRadius: 24, // pickup radius, generous so a near miss still counts
  powerupReachMargin: 0.6, // fraction of the fall bound we trust
  tapsPerSecond: 3, // design target: reach checks assume a player tapping no faster than this
  portalChance: 0.08, // per chimney spawn, once the rules below allow one
  portalMinScore: 8,
  portalEveryChimneys: 12, // min chimneys spawned since the last portal
  portalWidth: 120, // min opening in the edge; the lead's centre must leave within it
  portalWarnLeadS: 12, // the warning (and its song) starts this long before a portal reaches the lead
  portalPlanSpawns: 4, // a portal is rolled this many spawns ahead, so arrival is always > portalWarnLeadS away
  portalWindowS: 0.8, // the opening widens with speed so it always passes the lead this long
  ghostChimneys: 2, // chimneys one ghost pickup passes through
  ghostTailS: 0.4, // ghost lingers this long after the lead passes its last chimney
  topPortalFactor: 1.75, // top openings are harder to hit while flapping up, so wider
  returnClearS: 2, // after a bonus round no chimney is closer than this many seconds
};

import { BONUS, createBonus, stepBonus, bonusTap } from './anden_bonus.js';

// Frames of lead-y history; trailing reindeer sample it so they follow the same path with a delay.
export const TRAIL_LEN = 60;

export const levelFor = (score) =>
  score >= CONFIG.levelThreeScore ? 3 : score >= CONFIG.levelTwoScore ? 2 : 1;

export const speedFor = (score, scale) => {
  const l2 = CONFIG.levelTwoScore;
  const extra = Math.max(0, score - l2) * (CONFIG.speedPerScoreL2 - CONFIG.speedPerScore);
  return (CONFIG.baseSpeed + score * CONFIG.speedPerScore + extra) * scale;
};

// Opening width in px: a fixed time window, so a fast run gets a wider portal.
export const portalOpening = (run, side) =>
  Math.max(CONFIG.portalWidth * run.scale, speedFor(run.score, run.scale) * CONFIG.portalWindowS) *
  (side === 'top' ? CONFIG.topPortalFactor : 1);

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
    ghostChimneys: [], // unpassed chimneys the ghost passes through
    ghostPending: 0, // future spawns still to ghost
    lastPickup: null,
    mode: 'main', // 'main' | 'bottom' | 'top'; the bonus rounds keep state 'playing'
    bonus: null, // bonus round state, see anden_bonus.js
    presents: 0, // in the sled, 0..3
    portals: [], // [{x, side: 'top' | 'bottom'}]
    portalPending: null, // {side, spawnsLeft, warned}: rolled ahead, opens after the chimney at spawnsLeft 0
    chimneysSincePortal: 0,
    deliveryHits: 0, // chimneys hit in the last "Over tagene" round
    events: [], // {type: 'pickup', kind} | {type: 'shieldBreak'}; the view drains it
    trail: new Array(TRAIL_LEN).fill(height / 2),
  };
  run.gapPlan = pickGapTop(run);
  return run;
}

// Seconds a hint leads what it hints at: level 2 one second, level 3 a full spawn interval.
const hintLeadS = (score) => (score >= CONFIG.levelThreeScore ? CONFIG.spawnIntervalMs / 1000 : 1);

// Level 2 hints the next gap one second before it spawns; level 3 always does.
export function previewActive(run) {
  if (run.score < CONFIG.levelTwoScore) return false;
  return run.sinceSpawn >= CONFIG.spawnIntervalMs - hintLeadS(run.score) * 1000;
}

// Level 2+ hints off-screen powerups and portals, as far ahead as the gap preview.
export function upcomingHints(run) {
  if (levelFor(run.score) < 2) return { powerups: [], portals: [] };
  const reach = run.width + speedFor(run.score, run.scale) * hintLeadS(run.score);
  const off = (p) => p.x > run.width && p.x <= reach;
  return { powerups: run.powerups.filter(off), portals: run.portals.filter(off) };
}

function pickGapTop(run) {
  return 30 + run.rand() * gapSpan(run);
}

export const gapSpan = (run) => Math.max(30, run.height - run.gap - 60) * 0.9;

export function flap(run) {
  run.graceLeft = 0;
  if (run.state === 'grace') run.state = 'playing';
  if (run.state !== 'playing') return;
  if (run.mode === 'top') bonusTap(run);
  else run.vy = CONFIG.flapVy * run.scale;
}

// Ghost lasts until its target chimneys are ghostTailS behind the lead.
export const ghostActive = (run) => run.ghostPending > 0 || run.ghostChimneys.length > 0;

// Can a player tapping at most tapsPerSecond move the lead from fromY to toY within t seconds?
// Steady taps every T climb at flapVy - gravity*T/2 net; a fall is the free fall from a fresh flap.
export const climbRate = (run) =>
  (Math.abs(CONFIG.flapVy) - CONFIG.gravity / (2 * CONFIG.tapsPerSecond)) * run.scale;

export function canReach(run, fromY, toY, t) {
  const dy = toY - fromY;
  if (dy < 0) return -dy <= climbRate(run) * t;
  const up = Math.abs(CONFIG.flapVy) * run.scale;
  return dy <= Math.max(0, 0.5 * CONFIG.gravity * run.scale * t * t - up * t) * CONFIG.powerupReachMargin;
}

// Lead travel time between leaving the chimney and touching the powerup, and between the
// powerup and the next chimney (the powerup sits midway, so both legs are equal).
function powerupLegTime(run, speed) {
  const dist = speed * (CONFIG.spawnIntervalMs / 1000);
  return Math.max(0, (dist - CONFIG.chimneyWidth * run.scale) / 2 - leadHitbox(run).half) / speed;
}

function maybeSpawnPowerup(run, c, speed) {
  if (run.score < CONFIG.powerupMinScore || run.powerups.length) return;
  if (run.portals.length || run.portalPending) return;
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

// Gap tops whose centre reaches the portal edge before the opening, or null.
function portalGapRange(run, side, speed) {
  const t = powerupLegTime(run, speed);
  const edgeY = side === 'top' ? leadHitbox(run).halfH : run.height - leadHitbox(run).halfH;
  let lo = 30;
  let hi = 30 + gapSpan(run);
  while (lo <= hi && !canReach(run, lo + run.gap / 2, edgeY, t)) lo += 1;
  while (hi >= lo && !canReach(run, hi + run.gap / 2, edgeY, t)) hi -= 1;
  return lo > hi ? null : { lo, hi };
}

// Steers the next gap towards the edge so the lead can reach the opening right after it.
function steerToPortal(run, side, speed) {
  const range = portalGapRange(run, side, speed);
  if (!range) return;
  const { lo, hi } = range;
  // The edge side of the reachable range, so the opening is a real option.
  const near = side === 'top' ? lo : hi;
  const far = side === 'top' ? Math.min(hi, lo + 40) : Math.max(lo, hi - 40);
  run.gapPlan = near + run.rand() * (far - near);
}

// Bottom portals need an empty sled, top portals a present. Rolled portalPlanSpawns ahead so
// its song can start portalWarnLeadS before it arrives.
function maybeRollPortal(run, speed) {
  if (run.score < CONFIG.portalMinScore || run.powerups.length || run.portals.length) return;
  if (run.chimneysSincePortal < CONFIG.portalEveryChimneys) return;
  if (run.rand() >= CONFIG.portalChance) return;
  const side = run.presents > 0 ? 'top' : 'bottom';
  if (!portalGapRange(run, side, speed)) return;
  run.portalPending = { side, spawnsLeft: CONFIG.portalPlanSpawns, warned: false };
  run.chimneysSincePortal = 0;
  if (CONFIG.portalPlanSpawns === 1) steerToPortal(run, side, speed);
}

// Called at each spawn while a portal is pending.
function advancePortal(run, c, speed) {
  const pend = run.portalPending;
  pend.spawnsLeft -= 1;
  if (pend.spawnsLeft === 1) steerToPortal(run, pend.side, speed);
  if (pend.spawnsLeft === 0) placePortal(run, c, speed);
}

// Px from a just-spawned chimney's x to the portal placed after it.
const portalOffset = (run, speed) => {
  const cw = CONFIG.chimneyWidth * run.scale;
  return cw + (speed * (CONFIG.spawnIntervalMs / 1000) - cw) / 2;
};

// Seconds until a pending portal reaches the lead, at the current speed.
function pendingEta(run, speed) {
  const pend = run.portalPending;
  const toSpawn = (CONFIG.spawnIntervalMs * pend.spawnsLeft - run.sinceSpawn) / 1000;
  return toSpawn + (run.width + 10 + portalOffset(run, speed) - run.leadX) / speed;
}

function placePortal(run, c, speed) {
  const { side, warned } = run.portalPending;
  run.portals.push({ x: c.x + portalOffset(run, speed), side, warned });
  run.portalPending = null;
  // A player who skims the opening and stays must still make the next gap.
  const t = powerupLegTime(run, speed);
  const { halfH } = leadHitbox(run);
  const edgeY = side === 'top' ? halfH : run.height - halfH;
  let lo = 30;
  let hi = 30 + gapSpan(run);
  while (lo < hi && !canReach(run, edgeY, lo + run.gap / 2, t)) lo += 1;
  while (hi > lo && !canReach(run, edgeY, hi + run.gap / 2, t)) hi -= 1;
  run.gapPlan = lo + run.rand() * (hi - lo);
}

export function enterBonus(run, side) {
  run.mode = side;
  run.bonus = createBonus(run, side);
  run.portals = [];
  run.portalPending = null;
  run.y = side === 'top' ? BONUS.topY * run.scale : run.height * 0.3;
  run.vy = 0;
  run.events.push({ type: 'portalEnter', side });
}

// Back through the edge he left by, with the way ahead cleared and the next gap where he arcs to.
function exitBonus(run) {
  const { side, hits } = run.bonus;
  if (side === 'top') {
    run.deliveryHits = hits;
    run.events.push({ type: 'delivery', hits });
  }
  run.mode = 'main';
  run.bonus = null;
  run.events.push({ type: 'portalExit', side });
  const { half, halfH } = leadHitbox(run);
  const g = CONFIG.gravity * run.scale;
  if (side === 'bottom') {
    run.y = run.height - halfH - 2;
    run.vy = -Math.sqrt(2 * g * (run.y - run.height / 2)); // apex at mid-height without input
  } else {
    run.y = halfH + 2;
    run.vy = 0;
  }
  const speed = speedFor(run.score, run.scale);
  run.ghostPending += run.ghostChimneys.filter((c) => !c.passed).length; // its chimneys are about to be cleared
  run.ghostChimneys = [];
  run.chimneys = [];
  run.powerups = [];
  run.portals = [];
  const travel = (run.width + 10 - run.leadX - half) / speed;
  run.sinceSpawn = CONFIG.spawnIntervalMs - Math.max(0, CONFIG.returnClearS - travel) * 1000;
  const top = run.height / 2 - run.gap / 2;
  run.gapPlan = Math.min(Math.max(top, 30), 30 + gapSpan(run));
  run.trail.fill(run.y);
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
  const ahead = run.chimneys.filter((c) => !c.passed && c.x + cw >= run.leadX - half);
  run.ghostChimneys = ahead.slice(0, CONFIG.ghostChimneys);
  for (const c of run.ghostChimneys) c.ghosted = true;
  run.ghostPending = CONFIG.ghostChimneys - run.ghostChimneys.length;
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
  if (run.mode !== 'main') {
    if (stepBonus(run, dt)) exitBonus(run);
    run.trail.unshift(run.y);
    run.trail.length = TRAIL_LEN;
    return run;
  }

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
    run.chimneysSincePortal += 1;
    if (run.ghostPending > 0) {
      run.ghostPending -= 1;
      run.ghostChimneys.push(c);
      c.ghosted = true;
    }
    run.gapPlan = pickGapTop(run);
    if (run.portalPending) advancePortal(run, c, speed);
    else maybeRollPortal(run, speed);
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
  const tail = run.leadX - speed * CONFIG.ghostTailS;
  run.ghostChimneys = run.ghostChimneys.filter((c) => c.x + CONFIG.chimneyWidth * run.scale >= tail);
  const pend = run.portalPending;
  if (pend && !pend.warned && pendingEta(run, speed) <= CONFIG.portalWarnLeadS) {
    pend.warned = true;
    run.events.push({ type: 'portalWarn', side: pend.side });
  }
  for (const p of run.portals) {
    p.x -= speed * dt;
    if (!p.warned && p.x - run.leadX <= speed * CONFIG.portalWarnLeadS) {
      p.warned = true;
      run.events.push({ type: 'portalWarn', side: p.side });
    }
  }
  run.portals = run.portals.filter((p) => {
    if (p.x > -portalOpening(run, p.side)) return true;
    run.events.push({ type: 'portalMiss', side: p.side });
    return false;
  });

  const portal = portalAt(run);
  if (portal) enterBonus(run, portal.side);
  else {
    const reason = collides(run);
    if (reason) {
      run.state = 'dead';
      run.deathReason = reason;
    }
  }
  return run;
}

// The portal whose opening the lead is leaving the screen through, if any.
function portalAt(run) {
  const { halfH } = leadHitbox(run);
  const side = run.y - halfH <= 0 ? 'top' : run.y + halfH >= run.height ? 'bottom' : null;
  return (
    side &&
    run.portals.find((p) => p.side === side && Math.abs(p.x - run.leadX) <= portalOpening(run, side) / 2)
  );
}

// Returns what killed the lead ('top', 'bottom', 'chimney') or false.
function collides(run) {
  const { half, halfH } = leadHitbox(run);
  if (run.y - halfH <= 0) return 'top';
  if (run.y + halfH >= run.height) return 'bottom';
  const right = CONFIG.chimneyWidth * run.scale;
  for (const c of run.chimneys) {
    if (c.broken || c.ghosted) continue; // ghosted stays harmless while the hitbox is still leaving it
    const overlapX = run.leadX + half > c.x && run.leadX - half < c.x + right;
    if (overlapX && (run.y - halfH < c.top || run.y + halfH > c.top + run.gap)) {
      if (run.shields <= 0) return 'chimney';
      run.shields -= 1;
      c.broken = true;
      run.events.push({
        type: 'shieldBreak',
        x: c.x,
        top: c.top,
        gap: run.gap,
        hitX: run.leadX,
        hitY: run.y,
        vy: run.vy,
      });
    }
  }
  return false;
}
