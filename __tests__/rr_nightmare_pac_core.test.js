import {
  PAC_ROWS,
  GHOST_COUNT,
  TIME_LIMIT,
  createChase,
  turn,
  step,
  routeFrom,
} from '../static/rr_nightmare_pac_core.js';
import { MAZE, STEP, SANTA_SPEED, posOf } from '../static/pac_santa_core.js';

const key = (p) => `${p.x},${p.y}`;
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

// Greedy escape: the shortest route to the head that keeps a tile clear of every ghost,
// falling back to the plain shortest route. Steers only from the tile it is heading into.
function greedy(s) {
  const p = s.player;
  const from = p.p > 0 ? { x: p.x + DIRS[p.dir][0], y: p.y + DIRS[p.dir][1] } : p;
  const near = new Set();
  for (const g of s.ghosts) {
    const c = posOf(g);
    const gx = Math.round(c.x);
    const gy = Math.round(c.y);
    for (const [dx, dy] of [[0, 0], ...Object.values(DIRS)]) near.add(`${gx + dx},${gy + dy}`);
  }
  const route = routeFrom(s, from, (t) => near.has(key(t))) ?? routeFrom(s, from);
  if (!route?.length) return;
  const n = route[0];
  p.next = Object.keys(DIRS).find((d) => from.x + DIRS[d][0] === n.x && from.y + DIRS[d][1] === n.y);
}

function play(s, brain, secs = TIME_LIMIT + 1) {
  for (let t = 0; t < secs && s.status === 'playing'; t += STEP) {
    brain?.(s);
    step(s);
  }
  return s;
}

describe('Pac nightmare chase', () => {
  test('the maze is a landscape slice of the Pac-Santa maze', () => {
    expect(PAC_ROWS.every((r) => r.length === PAC_ROWS[0].length)).toBe(true);
    expect(PAC_ROWS[0].length).toBeGreaterThan(PAC_ROWS.length);
    expect(PAC_ROWS[0]).toBe(MAZE[0]);
    expect(PAC_ROWS.at(-1)).toMatch(/^#+$/);
  });

  test('setup: Rudolph, a far-away head and many spread ghosts, all reachable', () => {
    const s = createChase();
    expect(s.ghosts).toHaveLength(GHOST_COUNT);
    expect(GHOST_COUNT).toBeGreaterThanOrEqual(8);
    expect(routeFrom(s, s.player).length).toBeGreaterThan(30);
    for (const g of s.ghosts) {
      expect(routeFrom(s, s.player, null, g)).not.toBeNull();
      expect(Math.abs(g.x - s.player.x) + Math.abs(g.y - s.player.y)).toBeGreaterThanOrEqual(6);
    }
    expect(new Set(s.ghosts.map(key)).size).toBe(GHOST_COUNT);
  });

  test('ghosts are slower than Rudolph, but not by much', () => {
    const s = createChase();
    expect(s.ghostSpeed).toBeLessThan(SANTA_SPEED);
    expect(s.ghostSpeed).toBeGreaterThanOrEqual(0.75 * SANTA_SPEED);
  });

  test('a greedy player escapes on the fixed setup (winnable)', () => {
    const s = play(createChase({ seed: 1 }), greedy);
    expect(s.status).toBe('won');
    expect(s.t).toBeLessThan(TIME_LIMIT);
  });

  test('standing still gets Rudolph caught', () => {
    const s = createChase({ seed: 1 });
    s.player.dir = null;
    expect(play(s).status).toBe('lost');
  });

  test('the same seed replays the same chase', () => {
    const a = play(createChase({ seed: 7 }), null, 3);
    const b = play(createChase({ seed: 7 }), null, 3);
    expect(a.ghosts.map(posOf)).toEqual(b.ghosts.map(posOf));
  });

  test('time runs out', () => {
    const s = createChase();
    s.ghosts = [];
    s.player.dir = null;
    expect(play(s).status).toBe('lost');
    expect(s.t).toBeGreaterThanOrEqual(TIME_LIMIT);
  });

  test('turns: walls are ignored, a reverse applies mid-tile', () => {
    const s = createChase();
    s.ghosts = [];
    const p = s.player;
    turn(s, 'left'); // into the wall: stays queued, he keeps going
    step(s);
    expect(p.p).toBeGreaterThan(0);
    const before = posOf(p);
    turn(s, p.dir === 'up' ? 'down' : p.dir === 'down' ? 'up' : p.dir === 'left' ? 'right' : 'left');
    expect(posOf(p)).toEqual(before);
    turn(s, 'nowhere');
    expect(posOf(p)).toEqual(before);
  });
});
