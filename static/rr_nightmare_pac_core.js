// Pac nightmare rules: Rudolph runs a slice of the Pac-Santa maze to a glowing head while many ghosts hunt him.
// Pure state, no rendering. The scene in rr_nightmare_pac.js draws it.
import { MAZE, STEP, SANTA_SPEED, posOf, hasLineOfSight } from './pac_santa_core.js';

// The top 14 rows of Pac-Santa's maze, closed by a wall: 31 x 15 tiles, fits a landscape canvas.
// Thin walls in rows 1, 7, 10 and 13 are knocked out so Rudolph has more loops to weave round ghosts.
const GAPS = [
  [7, 1],
  [15, 1],
  [23, 1],
  [7, 7],
  [23, 7],
  [7, 10],
  [23, 10],
  [7, 13],
  [15, 13],
  [23, 13],
];
export const PAC_ROWS = [...MAZE.slice(0, 14), MAZE[0]].map((row, y) =>
  [...row].map((c, x) => (GAPS.some(([gx, gy]) => gx === x && gy === y) ? '.' : c)).join(''),
);
export const PLAYER_START = { x: 1, y: 13 };
export const HEAD = { x: 29, y: 1 };
// A few ghosts spread over the maze. The maze is dark, so the scare is not seeing them, not their number.
// Tuned with a greedy bot (see the test): it escapes on most seeds, so a dodging player is rarely trapped.
export const GHOST_STARTS = [
  [20, 1],
  [14, 7],
  [12, 10],
  [28, 13],
  [3, 4],
].map(([x, y]) => ({ x, y }));
export const GHOST_COUNT = GHOST_STARTS.length;
export const GHOST_SPEED = 0.65 * SANTA_SPEED; // Rudolph outruns them in a straight line
export const SIGHT = 8; // a ghost hunts Rudolph this close (Manhattan) with a clear line
export const FEEL = 3; // and feels him this close even through a wall
export const TIME_LIMIT = 20; // seconds
export const LIGHT_R = 4; // tiles Rudolph's nose lights up
const HEAD_R = 2.5; // tiles round the head that always glow faintly
const HIT = 0.5; // centres closer than this (tiles) = caught
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

// mulberry32: small seeded PRNG so a chase replays exactly.
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function createChase({ seed = 1 } = {}) {
  return {
    rows: PAC_ROWS,
    head: { ...HEAD },
    player: { ...PLAYER_START, dir: 'right', next: null, p: 0 },
    ghosts: GHOST_STARTS.map((g, i) => ({ ...g, dir: i % 2 ? 'left' : 'right', p: 0 })),
    ghostSpeed: GHOST_SPEED,
    sight: SIGHT,
    feel: FEEL,
    rand: seeded(seed),
    t: 0,
    status: 'playing', // 'won' | 'lost'
  };
}

const open = (s, x, y) => (s.rows[y]?.[x] ?? '#') !== '#';
const stepInto = (s, m, dir) => {
  const [dx, dy] = DIRS[dir] ?? [0, 0];
  return dir && open(s, m.x + dx, m.y + dy) ? { x: m.x + dx, y: m.y + dy } : null;
};

// Shortest open route `from` -> `to` as the tiles after `from`; `blocked(tile)` tiles are avoided. Null if none.
export function routeFrom(s, from, blocked = null, to = s.head) {
  const key = (p) => `${p.x},${p.y}`;
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  for (let i = 0; i < queue.length && !prev.has(key(to)); i++) {
    for (const d of Object.keys(DIRS)) {
      const n = stepInto(s, queue[i], d);
      if (!n || prev.has(key(n)) || (blocked && blocked(n) && key(n) !== key(to))) continue;
      prev.set(key(n), queue[i]);
      queue.push(n);
    }
  }
  if (!prev.has(key(to))) return null;
  const route = [];
  for (let p = to; key(p) !== key(from); p = prev.get(key(p))) route.unshift(p);
  return route;
}

// Queue a turn for the next tile centre; a reverse applies at once, mid-tile, like Pac-Santa.
export function turn(s, dir) {
  const p = s.player;
  if (!DIRS[dir]) return;
  if (p.p > 0 && dir === OPPOSITE[p.dir]) {
    const [dx, dy] = DIRS[p.dir];
    Object.assign(p, { x: p.x + dx, y: p.y + dy, dir, p: 1 - p.p, next: null });
    return;
  }
  p.next = dir;
}

// Move `dist` tiles; at each tile centre `decide` picks the way on (false = stand still).
function advance(m, dist, decide, arrive) {
  while (dist > 1e-9) {
    if (m.p === 0 && !decide()) return;
    if (dist < 1 - m.p - 1e-9) {
      m.p += dist;
      return;
    }
    dist -= 1 - m.p;
    const [dx, dy] = DIRS[m.dir];
    Object.assign(m, { x: m.x + dx, y: m.y + dy, p: 0 });
    if (arrive()) return;
  }
}

// Ghosts that see or feel Rudolph take the exit closest to him (and may turn round);
// the rest wander, never reversing unless at a dead end.
function chooseDir(s, g) {
  const p = s.player;
  const d = Math.abs(g.x - p.x) + Math.abs(g.y - p.y);
  const hunting = d <= s.feel || (d <= s.sight && hasLineOfSight(s.rows, g, p));
  const exits = Object.keys(DIRS).filter((d) => (hunting || d !== OPPOSITE[g.dir]) && stepInto(s, g, d));
  const pool = exits.length ? exits : [OPPOSITE[g.dir]];
  if (!hunting) g.dir = pool[Math.floor(s.rand() * pool.length)];
  else {
    const d2 = (d) => {
      const n = stepInto(s, g, d) ?? g;
      return (n.x - p.x) ** 2 + (n.y - p.y) ** 2;
    };
    g.dir = pool.reduce((best, d) => (d2(d) < d2(best) ? d : best));
  }
  return Boolean(stepInto(s, g, g.dir));
}

export function step(s, dt = STEP) {
  if (s.status !== 'playing') return s;
  s.t += dt;
  const p = s.player;
  const decide = () => {
    if (p.next && stepInto(s, p, p.next)) [p.dir, p.next] = [p.next, null];
    return Boolean(stepInto(s, p, p.dir));
  };
  const reached = () => p.x === s.head.x && p.y === s.head.y && (s.status = 'won');
  advance(p, SANTA_SPEED * dt, decide, reached);
  if (s.status === 'won') return s;
  for (const g of s.ghosts)
    advance(
      g,
      s.ghostSpeed * dt,
      () => chooseDir(s, g),
      () => false,
    );
  const me = posOf(p);
  if (s.ghosts.some((g) => Math.hypot(posOf(g).x - me.x, posOf(g).y - me.y) < HIT)) s.status = 'lost';
  else if (s.t >= TIME_LIMIT) s.status = 'lost';
  return s;
}

// How lit a tile is (0..1): Rudolph's nose fades out over LIGHT_R tiles; the head always glows a little.
export function lightAt(s, x, y) {
  const me = posOf(s.player);
  const nose = Math.min(1, Math.max(0, 1.15 - Math.hypot(x - me.x, y - me.y) / LIGHT_R));
  const head = 0.6 * Math.max(0, 1 - Math.hypot(x - s.head.x, y - s.head.y) / HEAD_R);
  return Math.max(nose, head);
}
