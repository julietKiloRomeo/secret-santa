// Pure setup for the Reindeer Rush snake nightmare: a long coiled snake and one head to eat.
// Layout (16x8): row 0 is a free corridor, column 0 a free lane for the head, and column 11 a
// dead-end slit in the coil with the gift at its bottom. The snake starts at the bottom left
// heading up, so the player must turn right at the top and turn down at exactly column 11.
export const COLS = 16;
export const ROWS = 8;
export const TICK_MS = 180;
export const START_DELAY_MS = 1000;
export const TIME_LIMIT_MS = 20000;
const SLIT_X = 11;

// Vertical serpentine through the coil columns, rows 1..ROWS-1; the slit column keeps only its bottom cell.
function coil() {
  const body = [{ x: 0, y: ROWS - 1 }];
  let up = true;
  for (let x = 1; x < COLS; x += 1) {
    if (x === SLIT_X) {
      body.push({ x, y: ROWS - 1 }); // the floor under the gift; the serpentine continues from here
      continue;
    }
    for (let i = 1; i < ROWS; i += 1) body.push({ x, y: up ? ROWS - i : i });
    up = !up;
    if (x === SLIT_X - 1) up = true; // after the slit floor (bottom row), climb the next column
  }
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
    body: coil(),
    skins: [],
    bag: [],
    forcedSkin: null,
    gift: { x: SLIT_X, y: ROWS - 2, skin: 'head' },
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
