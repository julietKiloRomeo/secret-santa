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
  test('the long body is contiguous, in bounds and fills much of the board', () => {
    const s = createNightmareSnake();
    expect(s.body.length).toBeGreaterThanOrEqual((COLS * ROWS) / 3);
    expect(new Set(s.body.map(key)).size).toBe(s.body.length);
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

  test('the gift sits on a free cell, deep inside the coil', () => {
    const s = createNightmareSnake();
    expect(s.body.map(key)).not.toContain(key(s.gift));
    // Walls of the narrow channel: body on both sides and below the gift.
    const body = new Set(s.body.map(key));
    expect(body.has(key({ x: s.gift.x - 1, y: s.gift.y }))).toBe(true);
    expect(body.has(key({ x: s.gift.x + 1, y: s.gift.y }))).toBe(true);
    expect(body.has(key({ x: s.gift.x, y: s.gift.y + 1 }))).toBe(true);
  });

  test('the gift is reachable by BFS without crossing the starting body, but not trivially', () => {
    const s = createNightmareSnake();
    const path = pathToGift(s);
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThanOrEqual(8);
  });

  test('pathToGift returns null when the channel is sealed', () => {
    const s = createNightmareSnake();
    s.body.push({ x: s.gift.x, y: s.gift.y - 1 }); // not contiguous, only blocks the BFS
    expect(pathToGift(s)).toBeNull();
  });

  test('a scripted line of turns eats the head through snake_core.step', () => {
    const s = createNightmareSnake();
    // Up the left lane, right along the top row, then down the slit at column 11.
    const plan = [...Array(7).fill(null), 'right', ...Array(10).fill(null), 'down', ...Array(5).fill(null)];
    const results = play(s, plan);
    expect(results.slice(0, -1).every((r) => r === 'moved')).toBe(true);
    expect(results.at(-1)).toBe('ate');
    expect(s.alive).toBe(true);
  });

  test('doing nothing loses: the snake crashes before the time limit', () => {
    const s = createNightmareSnake();
    const results = play(s, Array(COLS).fill(null));
    expect(results).toContain('dead');
    expect(results.indexOf('dead') * TICK_MS).toBeLessThan(TIME_LIMIT_MS);
  });

  test('turning down one column too early or late hits the coil', () => {
    const s = createNightmareSnake();
    const results = play(s, [...Array(7).fill(null), 'right', ...Array(9).fill(null), 'down']);
    expect(results.at(-1)).toBe('dead');
    const late = createNightmareSnake();
    expect(play(late, [...Array(7).fill(null), 'right', ...Array(11).fill(null), 'down']).at(-1)).toBe(
      'dead',
    );
  });

  test('speed is moderate and the limit leaves time to think', () => {
    expect(TICK_MS).toBeGreaterThanOrEqual(150);
    expect(TICK_MS).toBeLessThanOrEqual(250);
    expect(TIME_LIMIT_MS).toBeGreaterThan(pathToGift(createNightmareSnake()).length * TICK_MS * 2);
  });
});
