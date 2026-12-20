// Pure setup for the Reindeer Rush snake nightmare: a short snake that forms a wall, and one head to eat.
// Layout (16x8): the body runs along the bottom row, up the right edge and back along row 5, so it walls
// off the bottom-right pocket. The snake starts at the bottom left heading up. The only way to the gift
// at (15, 3) is up through the gap at column 0, right along row 4, then up at the right edge.
export const COLS = 16;
export const ROWS = 8;
export const TICK_MS = 180;
export const START_DELAY_MS = 1000;
export const TIME_LIMIT_MS = 20000;
const GIFT = { x: 15, y: 3 };

// Head at (0, 7), then the body: bottom row right, right edge up, row 5 back to the left.
function wall() {
  const body = [{ x: 0, y: ROWS - 1 }];
  for (let x = 1; x < COLS; x += 1) body.push({ x, y: ROWS - 1 });
  body.push({ x: COLS - 1, y: 6 }, { x: COLS - 1, y: 5 });
  for (let x = COLS - 2; x >= 1; x -= 1) body.push({ x, y: 5 });
  return body;
}

export function createNightmareSnake() {
  return {
    cols: COLS,
    rows: ROWS,
    dir: 'up',
    queue: [],
    score: 0,
    alive: true,
    body: wall(),
    skins: [],
    bag: [],
    forcedSkin: null,
    gift: { x: GIFT.x, y: GIFT.y, skin: 'head' },
  };
}

// BFS from the head to the gift over cells that are free at the start. Returns the cells (head excluded) or null.
export function pathToGift(s) {
  const k = (x, y) => y * s.cols + x;
  const blocked = new Set(s.body.map((p) => k(p.x, p.y)));
  const start = s.body[0];
  const prev = new Map([[k(start.x, start.y), null]]);
  const queue = [start];
  while (queue.length) {
    const c = queue.shift();
    if (c.x === s.gift.x && c.y === s.gift.y) {
      const path = [];
      for (let p = c; p !== start; p = prev.get(k(p.x, p.y))) path.unshift(p);
      return path;
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (n.x < 0 || n.y < 0 || n.x >= s.cols || n.y >= s.rows) continue;
      if (blocked.has(k(n.x, n.y)) || prev.has(k(n.x, n.y))) continue;
      prev.set(k(n.x, n.y), c);
      queue.push(n);
    }
  }
  return null;
}
