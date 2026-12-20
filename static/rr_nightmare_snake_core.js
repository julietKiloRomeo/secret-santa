// Pure setup for the Reindeer Rush snake nightmare: the snake folds into walls, and one head to eat.
// Layout (20x9): the body hangs fingers down from the top (x 3-4, 13-14) and up from the bottom (x 8-9),
// leaving 3-wide lanes with 3-tall gaps. The head starts at the top left heading down, so the player
// zig-zags down, right, up, right, down, right, up, right to the gift at the top right.
// The tail shrinks one cell per tick, so the last row is spare tail that keeps the fingers standing.
export const COLS = 20;
export const ROWS = 9;
export const TICK_MS = 180;
export const START_DELAY_MS = 1000;
export const TIME_LIMIT_MS = 20000;
const GIFT = { x: 17, y: 1 };

function folds() {
  const body = [];
  const run = (x0, y0, x1, y1) => {
    const dx = Math.sign(x1 - x0);
    const dy = Math.sign(y1 - y0);
    for (let x = x0, y = y0; ; x += dx, y += dy) {
      body.push({ x, y });
      if (x === x1 && y === y1) break;
    }
  };
  body.push({ x: 2, y: 0 }); // head
  run(3, 0, 3, 3); // top finger 1, down
  run(4, 3, 4, 0); // and back up
  run(5, 0, 12, 0); // along the top
  run(13, 0, 13, 3); // top finger 2
  run(14, 3, 14, 0);
  run(15, 0, 19, 0);
  run(19, 1, 19, 7); // down the right edge
  run(18, 7, 10, 7); // along the floor
  run(9, 7, 9, 4); // bottom finger
  run(8, 4, 8, 7);
  run(7, 7, 0, 7); // along the floor
  run(0, 8, 19, 8); // spare tail: eaten first, so the walls last
  return body;
}

export function createNightmareSnake() {
  return {
    cols: COLS,
    rows: ROWS,
    dir: 'down',
    queue: [],
    score: 0,
    alive: true,
    body: folds(),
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
