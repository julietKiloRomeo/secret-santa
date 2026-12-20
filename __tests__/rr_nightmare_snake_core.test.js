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
    expect(s.body.length).toBeGreaterThanOrEqual(20);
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

  test('the gift is reachable only by a path that twists, not by a straight run', () => {
    const s = createNightmareSnake();
    const path = pathToGift(s);
    expect(path).not.toBeNull();
    const turns = path.reduce(
      (n, p, i) => {
        if (i === 0) return n;
        const q = path[i - 1];
        const prevDir = i === 1 ? 'up' : null;
        const dir = p.x > q.x ? 'right' : p.x < q.x ? 'left' : p.y > q.y ? 'down' : 'up';
        return prevDir !== null || n.last !== undefined
          ? n.last !== dir
            ? { last: dir, n: n.n + 1 }
            : n
          : n;
      },
      { last: undefined, n: 0 },
    ).n;
    expect(turns).toBeGreaterThanOrEqual(2);
  });

  test('pathToGift returns null when the channel is sealed', () => {
    const s = createNightmareSnake();
    s.body.push({ x: s.gift.x, y: s.gift.y - 1 }); // not contiguous, only blocks the BFS
    s.body.push({ x: s.gift.x - 1, y: s.gift.y }, { x: s.gift.x, y: s.gift.y + 1 });
    expect(pathToGift(s)).toBeNull();
  });

  test('the scripted route up, right along the gap row, then up eats the head', () => {
    const s = createNightmareSnake();
    // Up column 0 to row 4, right along row 4 to column 15, then up onto the gift at (15, 3).
    const plan = [null, null, null, 'right', ...Array(14).fill(null), 'up'];
    const results = play(s, plan);
    expect(results.slice(0, -1).every((r) => r === 'moved')).toBe(true);
    expect(results.at(-1)).toBe('ate');
    expect(s.alive).toBe(true);
  });

  test('a straight run along the gap row hits the right wall instead of eating the head', () => {
    const s = createNightmareSnake();
    // Up three cells, right along row 4 past the gift column, then one more right into the wall.
    const results = play(s, [null, null, null, 'right', ...Array(15).fill(null)]);
    expect(results).not.toContain('ate');
    expect(results.at(-1)).toBe('dead');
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
