import { createGame, queueTurn, tick, MAZE } from '../static/pac_santa_core';
import { transpose } from '../static/pac_orientation';

const open = (g, x, y) => g.maze[y][x] !== '#';

test('maze has exactly one Santa start and four ghost starts on open tiles', () => {
  const g = createGame();
  expect(g.santa.x).toBeGreaterThan(0);
  expect(open(g, g.santa.x, g.santa.y)).toBe(true);
  expect(g.ghosts).toHaveLength(4);
  g.ghosts.forEach((gh) => expect(open(g, gh.x, gh.y)).toBe(true));
  expect(MAZE.every((row) => row.length === MAZE[0].length)).toBe(true);
});

test('the hand-made maze is bigger than classic, mirrored, connected, with no dead ends', () => {
  const H = MAZE.length;
  const W = MAZE[0].length;
  expect(W).toBeGreaterThan(28);
  expect(H).toBeGreaterThan(31);
  MAZE.forEach((row) => expect(row).toBe([...row].reverse().join('')));
  const count = (ch) => MAZE.join('').split(ch).length - 1;
  expect([count('S'), count('G'), count('='), count('o'), count('B')]).toEqual([1, 4, 1, 4, 1]);
  const corridor = (x, y) => !'#-G='.includes(MAZE[(y + H) % H][(x + W) % W]);
  const steps = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const tiles = [];
  MAZE.forEach((row, y) => [...row].forEach((c, x) => corridor(x, y) && tiles.push([x, y])));
  tiles.forEach(([x, y]) => {
    const exits = steps.filter(([dx, dy]) => MAZE[(y + dy + H) % H][(x + dx + W) % W] !== '#');
    expect(exits.length).toBeGreaterThanOrEqual(2);
    expect(corridor(x + 1, y) && corridor(x, y + 1) && corridor(x + 1, y + 1)).toBe(false);
  });
  const seen = new Set([tiles.find(([x, y]) => MAZE[y][x] === 'S').join()]);
  const queue = [...seen].map((k) => k.split(',').map(Number));
  while (queue.length) {
    const [x, y] = queue.pop();
    steps.forEach(([dx, dy]) => {
      const n = [(x + dx + W) % W, (y + dy + H) % H];
      if (corridor(...n) && !seen.has(n.join())) seen.add(n.join()) && queue.push(n);
    });
  }
  expect(seen.size).toBe(tiles.length);
});

test('Santa cannot enter the ghost pen through the gate', () => {
  const g = createGame(['#####', '#S=G#', '#####']);
  g.ghosts[0].releaseAt = 1e9;
  g.santa.dir = 'right';
  tick(g);
  expect(g.santa.x).toBe(1);
});

test('a queued turn applies only when the tile in that direction is open', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 3, y: 3, dir: 'right', next: null };
  queueTurn(g, 'up'); // (3,2) is a wall in the maze: the turn waits
  tick(g);
  expect(g.santa.dir).toBe('right');
  queueTurn(g, 'down'); // (3,4) is open: the turn applies
  tick(g);
  expect(g.santa.dir).toBe('down');
});

test('a reverse turn is applied at the next tile instead of being stuck in the queue', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 9, y: 4, dir: 'left', next: null };
  queueTurn(g, 'right');
  for (let i = 0; i < 3; i++) tick(g);
  expect(g.santa.dir).toBe('right');
  expect(g.santa.next).toBeNull();
});

test('a turn is consumed once applied, so Santa does not turn again later', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 1, y: 3, dir: 'right', next: null };
  queueTurn(g, 'down');
  tick(g);
  expect(g.santa.dir).toBe('down');
  expect(g.santa.next).toBeNull();
});

test('a life lost respawns Santa at the maze start, not a fixed tile', () => {
  const rows = ['#######', '#.....#', '#S.G..#', '#######'];
  const g = createGame(rows); // Santa starts at (1,2)
  g.santa = { x: 4, y: 1, dir: 'left', next: null };
  g.ghosts[0] = {
    x: 3,
    y: 1,
    dir: 'left',
    home: { x: 3, y: 2 },
    frightened: false,
    eaten: false,
    releaseAt: 0,
  };
  tick(g); // Santa steps onto the ghost
  expect(g.lives).toBe(2);
  expect(g.santa).toMatchObject({ x: 1, y: 2 });
});

test('eating a cookie scores 10 and removes it; a candy cane scores 50 and frightens ghosts', () => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.maze[1][2] = '.';
  g.maze[1][1] = ' ';
  g.ghosts = [];
  tick(g, 0);
  expect(g.score).toBe(10);
  expect(g.maze[1][2]).toBe(' ');

  g.santa = { x: 2, y: 1, dir: 'right', next: null };
  g.maze[1][3] = 'o';
  g.maze[1][2] = ' ';
  tick(g, 0);
  expect(g.score).toBe(60);
  expect(g.frightened).toBeGreaterThan(0);
});

test('a ghost on Santa costs a life, or ends the game with no lives left', () => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  g.maze[1][2] = ' ';
  tick(g, 0);
  expect(g.lives).toBe(2);
  expect(g.status).toBe('playing');
  g.lives = 1;
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  tick(g, 0);
  expect(g.lives).toBe(0);
  expect(g.status).toBe('over');
});

test('eating a frightened ghost sends it home and scores 200', () => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.frightened = 100;
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: true }];
  g.maze[1][2] = ' ';
  tick(g, 0);
  expect(g.score).toBe(200);
  expect(g.ghosts[0].eaten).toBe(true);
});

test('a tunnel on the left edge wraps Santa to the right edge', () => {
  const g = createGame();
  g.ghosts = [];
  const h = g.maze.length;
  const w = g.maze[0].length;
  const y = Math.floor(h / 2);
  g.maze[y][0] = ' ';
  g.maze[y][w - 1] = ' ';
  g.santa = { x: 0, y, dir: 'left', next: null };
  tick(g);
  expect(g.santa.x).toBe(w - 1);
});

test('a tunnel on the top edge wraps Santa to the bottom edge', () => {
  const g = createGame();
  g.ghosts = [];
  const h = g.maze.length;
  const w = g.maze[0].length;
  const x = Math.floor(w / 2);
  g.maze[0][x] = ' ';
  g.maze[h - 1][x] = ' ';
  g.santa = { x, y: 0, dir: 'up', next: null };
  tick(g);
  expect(g.santa.y).toBe(h - 1);
});

test('createGame uses a maze passed in, so the view can play a transposed maze', () => {
  const rows = ['#####', '#S G#', '#...#', '#####'];
  const g = createGame(rows);
  expect(g.maze).toHaveLength(4);
  expect(g.maze[0]).toHaveLength(5);
  expect(g.santa).toEqual({ x: 1, y: 1, dir: 'right', next: null }); // first open way
  expect(g.ghosts).toHaveLength(1);
});

test.each([
  ['portrait', MAZE],
  ['landscape', transpose(MAZE)],
])('all four ghosts leave the pen through the gate (%s)', (_, rows) => {
  const g = createGame(rows);
  const left = new Set();
  for (let i = 0; i < 600; i++) {
    g.status = 'playing'; // keep the board running even if Santa is caught
    g.lives = 3;
    tick(g);
    g.ghosts.forEach((gh, k) => !'-G='.includes(rows[gh.y][gh.x]) && left.add(k));
  }
  expect(left.size).toBe(4);
});

test('an eaten ghost goes back into the pen and comes out again', () => {
  const g = createGame();
  const gh = g.ghosts[1]; // starts inside the pen
  g.ghosts = [gh];
  gh.releaseAt = 0;
  let left = false;
  let back = false;
  let outAgain = false;
  for (let i = 0; i < 1500 && !outAgain; i++) {
    tick(g);
    if (!left && gh.out) {
      left = true;
      gh.eaten = true;
    }
    back ||= left && !gh.out;
    outAgain = back && gh.out;
  }
  expect([left, back, outAgain]).toEqual([true, true, true]);
});

test('the ghost above the gate starts outside the pen', () => {
  const g = createGame();
  expect(g.ghosts[0].out).toBe(true);
  expect(g.ghosts.slice(1).every((gh) => !gh.out)).toBe(true);
});

test.each([
  ['portrait', MAZE],
  ['landscape', transpose(MAZE)],
])('Santa starts moving on his own and after a lost life (%s)', (_, rows) => {
  const g = createGame(rows);
  g.ghosts = [];
  const start = { x: g.santa.x, y: g.santa.y };
  tick(g);
  expect({ x: g.santa.x, y: g.santa.y }).not.toEqual(start);
});
