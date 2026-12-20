// Reindeer Rush rules: a fixed-step endless runner. The reindeer stays at REINDEER_X and the
// world scrolls past it. No rendering, no audio, so Jest can test it.
// Units: px for space, seconds for time. Everything scales with the canvas height via `scale`.
import {
  REINDEER_X,
  GRAVITY,
  JUMP_TAP,
  JUMP_HOLD,
  DOUBLE_JUMP,
  DISTANCE_SCALE,
  speedFor,
  makeRng,
  extendLevel,
  PRESENT_SIZE,
  PICKUP_BONUS,
  CAVE_DEPTH,
  SPEED_START,
  SPEED_MAX,
} from './reindeer_level.js';

export { REINDEER_X, speedFor, makeRng, SPEED_START, SPEED_MAX, PICKUP_BONUS, CAVE_DEPTH };
export const STEP = 1 / 60;
export const SNOWMAN_BONUS = 120;
export const PRESENT_BONUS = 50;

const COYOTE = 0.12; // s after leaving a ledge you can still jump
const DASH_TIME = 0.26; // s of boosted travel
export const DASH_COOLDOWN = 0.45; // s before the next dash
const DASH_BOOST = 2.2; // travel multiplier while dashing
const INVULN_TIME = 0.24; // s of snowman immunity after a dash starts
export const LANDING_TOL = 6; // px: how far a foot may be below a platform top and still land

const HITBOX_STAND = { w: 36, h: 48 };
const HITBOX_DUCK = { w: 36, h: 28 };

// Takeoff speed (design px/s, upwards) of a held jump and of a tap (a press released at once).
export const jumpHeight = (held) => (held ? -JUMP_HOLD : -JUMP_TAP);

// Pass `seed` for a reproducible level (or your own `rand`); the default is a random seed.
export function createRun({
  width,
  height,
  scale = height / 260,
  seed = Math.floor(Math.random() * 2 ** 32),
  rand = makeRng(seed),
}) {
  const groundY = height * 0.7;
  const run = {
    width,
    height,
    scale,
    seed,
    rand,
    state: 'ready', // ready -> running -> dead
    time: 0,
    distance: 0,
    bonus: 0,
    presentsCollected: 0,
    secrets: 0, // stars: one per branch lane, hidden behind its hardest move
    y: groundY,
    vy: 0,
    groundY,
    grounded: true,
    coyote: 0,
    doubleUsed: false,
    ducking: false,
    speed: 0,
    dashTimer: 0,
    dashCooldown: 0,
    invulnerable: 0,
    platforms: [], // {x, y, w}: y is the top
    snowmen: [], // {x, y, w, h, alive}: y is the top of the platform it stands on
    icicles: [], // {x, y, w, h, alive}: y is the top of the cluster
    presents: [], // {x, y, kind, collected}: y is the centre; kind present | candy | star
    signs: [], // {x, y, text}: fork signs
    zones: [], // {kind, x, w, y}: backdrop areas such as a cave under the course
    chunks: [], // generator log: {name, rating, rest}
    deathReason: null,
    get hitbox() {
      return this.ducking ? HITBOX_DUCK : HITBOX_STAND;
    },
    get score() {
      return Math.floor(this.distance) + this.bonus;
    },
  };
  extendLevel(run, width * 3);
  return run;
}

// Start the run on the first press. Later presses are handled by jump().
function ensureRunning(run) {
  if (run.state === 'ready') run.state = 'running';
}

export function jump(run, held = false) {
  if (run.state === 'dead') return;
  ensureRunning(run);
  if (run.grounded || run.coyote > 0) {
    run.vy = JUMP_HOLD * run.scale;
    run.grounded = false;
    run.coyote = 0;
  } else if (!run.doubleUsed) {
    run.vy = DOUBLE_JUMP * run.scale;
    run.doubleUsed = true;
  } else return;
  if (!held) releaseJump(run);
}

// Letting go while rising cuts the jump short, so a quick tap gives a low hop.
export function releaseJump(run) {
  run.vy = Math.max(run.vy, JUMP_TAP * run.scale);
}

export function duck(run) {
  if (run.state === 'dead') return;
  run.ducking = true;
}

export function unduck(run) {
  run.ducking = false;
}

export function dash(run) {
  if (run.state === 'dead' || run.dashCooldown > 0) return;
  ensureRunning(run);
  run.dashTimer = DASH_TIME;
  run.dashCooldown = DASH_COOLDOWN;
  run.invulnerable = INVULN_TIME;
}

// The platform the reindeer is over, whose top is at or below the foot before this step.
function platformUnder(run, x, footBefore) {
  let best = null;
  for (const p of run.platforms) {
    if (x < p.x || x > p.x + p.w) continue;
    if (p.y + LANDING_TOL < footBefore) continue; // already above us, so it is not a landing
    if (!best || p.y < best.y) best = p;
  }
  return best;
}

function scrollWorld(run, dx) {
  // The last platform is kept even off screen: the generator chains from it.
  const last = run.platforms[run.platforms.length - 1];
  for (const p of run.platforms) p.x -= dx;
  for (const list of [run.snowmen, run.icicles, run.presents, run.signs, run.zones])
    for (const o of list) o.x -= dx;
  run.signs = run.signs.filter((o) => o.x > -200);
  run.zones = run.zones.filter((z) => z.x + z.w > -200);
  run.platforms = run.platforms.filter((p) => p === last || p.x + p.w > -100);
  run.snowmen = run.snowmen.filter((s) => s.alive && s.x + s.w > -100);
  run.icicles = run.icicles.filter((c) => c.alive && c.x + c.w > -100);
  run.presents = run.presents.filter((g) => !g.collected && g.x > -100);
  extendLevel(run, run.width * 3);
}

// Lowest platform top near the reindeer (or the ground line): falling well past it ends the run.
const FALL_DEPTH = 160;
export function floorBelow(run) {
  let y = run.groundY;
  for (const p of run.platforms)
    if (p.x < REINDEER_X + 200 && p.x + p.w > REINDEER_X - 200) y = Math.max(y, p.y);
  return y;
}

// run.y is the foot line: the surface the reindeer stands on.
// The snowman is taller than the reindeer, so any overlap hits: jump over it or dash through it.
const hitsSnowman = (run, s) => overlaps(run, s.x, s.w, s.y - s.h, s.h);

// Axis-aligned overlap of the reindeer's hitbox with a box whose top is `top`.
function overlaps(run, x, w, top, h) {
  const hb = run.hitbox;
  const rw = hb.w * run.scale;
  const left = REINDEER_X - rw / 2;
  return left < x + w && left + rw > x && run.y - hb.h * run.scale < top + h && run.y > top;
}

// Advance the simulation by dt seconds, in fixed steps of STEP.
export function tick(run, dt) {
  if (run.state !== 'running') return run;
  run.time += dt;
  run.speed = speedFor(run.distance) * (run.dashTimer > 0 ? DASH_BOOST : 1);
  run.distance += run.speed * dt * DISTANCE_SCALE; // points: 1 per 50px travelled
  run.dashTimer = Math.max(0, run.dashTimer - dt);
  run.dashCooldown = Math.max(0, run.dashCooldown - dt);
  run.invulnerable = Math.max(0, run.invulnerable - dt);

  // Gravity and landing. A landing needs the foot to cross a platform top while falling.
  const footBefore = run.y;
  run.vy += GRAVITY * run.scale * dt;
  run.y += run.vy * dt;
  const landing = run.vy >= 0 ? platformUnder(run, REINDEER_X, footBefore) : null;
  if (landing && run.y >= landing.y - LANDING_TOL) {
    run.y = landing.y;
    run.vy = 0;
    run.grounded = true;
    run.doubleUsed = false;
    run.coyote = COYOTE;
  } else {
    run.grounded = false;
    run.coyote = Math.max(0, run.coyote - dt);
  }

  scrollWorld(run, run.speed * dt);

  // Collisions. Smashed snowmen leave the list straight away.
  for (const s of run.snowmen) {
    if (!s.alive || !hitsSnowman(run, s)) continue;
    if (run.dashTimer > 0 || run.invulnerable > 0) {
      s.alive = false;
      run.bonus += SNOWMAN_BONUS;
    } else {
      run.state = 'dead';
      run.deathReason = 'snowman';
      return run;
    }
  }
  run.snowmen = run.snowmen.filter((s) => s.alive);
  // Icicles hang between the ducked and standing head height. A dash does not break them: ducking is the answer.
  for (const c of run.icicles) {
    if (c.alive && overlaps(run, c.x, c.w, c.y, c.h)) {
      run.state = 'dead';
      run.deathReason = 'icicle';
      return run;
    }
  }
  const half = (PRESENT_SIZE * run.scale) / 2;
  for (const g of run.presents) {
    if (g.collected || !overlaps(run, g.x - half, 2 * half, g.y - half, 2 * half)) continue;
    g.collected = true;
    g.bonus = PICKUP_BONUS[g.kind ?? 'present'];
    run.bonus += g.bonus;
    if (g.kind === 'star') run.secrets += 1;
    else run.presentsCollected += 1;
  }
  run.presents = run.presents.filter((g) => !g.collected);
  if (run.y > floorBelow(run) + FALL_DEPTH * run.scale) {
    run.state = 'dead';
    run.deathReason = 'fell';
  }
  return run;
}
