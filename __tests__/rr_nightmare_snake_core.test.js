import { step, turn } from '../static/snake_core';
import {
  COLS,
  ROWS,
  TICK_MS,
  TIME_LIMIT_MS,
  createNightmareSnake,
  pathToGift,
} from '../static/rr_nightmare_snake_core';

const key = (p) => `${p.x},${p.y}`;

// Feed one planned turn per tick (null keeps going) and return each step's result.
function play(s, plan) {
  return plan.map((dir) => {
    if (dir) turn(s, dir);
    return step(s, () => 0);
  });
}

describe('snake nightmare setup', () => {
  test('the body is contiguous, in bounds, shorter than the board and not on the gift', () => {
    const s = createNightmareSnake();
    expect(s.body.length).toBeGreaterThanOrEqual(30);
    expect(s.body.length).toBeLessThan((COLS * ROWS) / 2);
    expect(new Set(s.body.map(key)).size).toBe(s.body.length);
    expect(s.body.map(key)).not.toContain(key(s.gift));
    for (const p of s.body) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThan(COLS);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThan(ROWS);
    }
    for (let i = 1; i < s.body.length; i += 1) {
      const a = s.body[i - 1];
      const b = s.body[i];
      expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y)).toBe(1);
    }
  });

  test('the shortest route zig-zags: at least six turns', () => {
    const s = createNightmareSnake();
    const cells = [s.body[0], ...pathToGift(s)];
    const dirs = cells.slice(1).map((p, i) => `${p.x - cells[i].x},${p.y - cells[i].y}`);
    const turns = dirs.filter((d, i) => i > 0 && d !== dirs[i - 1]).length;
    expect(turns).toBeGreaterThanOrEqual(6);
  });

  test('the lanes and gaps are 3 cells wide, so there is room for error', () => {
    const s = createNightmareSnake();
    const body = new Set(s.body.map(key));
    const free = (x, y) => !body.has(key({ x, y }));
    for (const x of [0, 1, 2, 5, 6, 7, 10, 11, 12])
      for (let y = 1; y <= 6; y += 1) expect(free(x, y)).toBe(true);
    // Gaps: under the top fingers (rows 4-6) and over the bottom finger (rows 1-3).
    for (const x of [3, 4, 13, 14]) for (const y of [4, 5, 6]) expect(free(x, y)).toBe(true);
    for (const x of [8, 9]) for (const y of [1, 2, 3]) expect(free(x, y)).toBe(true);
  });

  test('pathToGift returns null when the gift is sealed', () => {
    const s = createNightmareSnake();
    const { x, y } = s.gift;
    s.body.push({ x: x - 1, y }, { x: x + 1, y }, { x, y: y - 1 }, { x, y: y + 1 }); // only blocks the BFS
    expect(pathToGift(s)).toBeNull();
  });

  test('the scripted zig-zag eats the head through snake_core.step', () => {
    const s = createNightmareSnake();
    const n = (k) => Array(k).fill(null);
    // Down the first lane, under finger 1, up, over finger 2, down, under finger 3, up, right onto the gift.
    const plan = [
      ...n(5),
      'right',
      ...n(3),
      'up',
      ...n(2),
      'right',
      ...n(4),
      'down',
      ...n(2),
      'right',
      ...n(4),
      'up',
      ...n(3),
      'right',
    ];
    const results = play(s, plan);
    expect(results.slice(0, -1).every((r) => r === 'moved')).toBe(true);
    expect(results.at(-1)).toBe('ate');
  });

  test('no straight run to the right, from any row, gets past the fingers', () => {
    for (let row = 1; row <= 6; row += 1) {
      const s = createNightmareSnake();
      const results = play(s, [...Array(row).fill(null), 'right', ...Array(COLS).fill(null)]);
      expect(results).not.toContain('ate');
      expect(results).toContain('dead');
    }
  });

  test('every wall cell outlasts the shortest route with slack, as the tail shrinks', () => {
    const s = createNightmareSnake();
    const route = pathToGift(s).length;
    const finger = (p) => p.y >= 1 && p.y <= 6; // cells that stick out into the play area
    const fromTail = s.body.map((p, i) => ({ p, left: s.body.length - 1 - i })).filter(({ p }) => finger(p));
    expect(Math.min(...fromTail.map((c) => c.left))).toBeGreaterThanOrEqual(route);
  });

  test('doing nothing loses: the snake crashes before the time limit', () => {
    const s = createNightmareSnake();
    const results = play(s, Array(COLS).fill(null));
    expect(results).toContain('dead');
    expect(results.indexOf('dead') * TICK_MS).toBeLessThan(TIME_LIMIT_MS);
  });

  test('speed is moderate and the limit leaves time to think', () => {
    expect(TICK_MS).toBeGreaterThanOrEqual(150);
    expect(TICK_MS).toBeLessThanOrEqual(250);
    expect(TIME_LIMIT_MS).toBeGreaterThan(pathToGift(createNightmareSnake()).length * TICK_MS * 2);
  });
});
