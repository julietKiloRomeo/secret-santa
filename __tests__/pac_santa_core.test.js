import {
  createGame,
  queueTurn,
  tick,
  applyPowerup,
  MAZE,
  COOKIE,
  MAX_LIVES,
  GHOST_CHAIN,
  EXTRA_LIFE_AT,
  POWERUP_EVERY,
  POWERUP_KINDS,
  EFFECT_SECS,
  POWERUP_CARDS,
  GHOST_SPEED,
  FRIGHT_SPEED,
  SIGHT,
  DEATH_SECS,
  READY_SECS,
  WHIRL_SECS,
  FLAKE_REACH_Z,
  FLAKE_FREEZE_SECS,
  ghostTarget,
  posOf,
  STEP,
  SANTA_SPEED,
  levelParams,
  cardEffect,
  elroySpeed,
  personalitiesAt,
  introducedAt,
  hasLineOfSight,
  sprinterSpeed,
  SPRINTER_MULT,
  shyStep,
  SHY_RANGE,
  SHY_FEEL,
  RELEASE_SECS,
  newlyIntroduced,
  stepIntoFor,
  SHY_CHARGE_MULT,
  AMBUSH_ALERT_SECS,
  visionTiles,
  visionState,
  SHY_CHARGE_SECS,
  SHY_RETREAT_SECS,
  SHY_WINDUP_SECS,
  routeTo,
  setWaypoint,
  clearWaypoint,
} from '../static/pac_santa_core';
import { transpose } from '../static/pac_orientation';

const open = (g, x, y) => g.maze[y][x] !== '#';
// Run the fixed step for `secs` seconds of game time.
const run = (g, secs) => {
  for (let i = 0; i < Math.round(secs / STEP); i++) tick(g, STEP);
};
// The time Santa needs for exactly one tile.
const tile = (g) => run(g, 1 / SANTA_SPEED);
// Play out a death animation and the ready pause.
const settle = (g) => {
  while (g.status === 'dying' || g.status === 'ready') tick(g, STEP);
};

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
  tile(g);
  expect(g.santa.x).toBe(1);
});

test('a queued turn applies only when the tile in that direction is open', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 3, y: 3, dir: 'right', next: null };
  queueTurn(g, 'up'); // (3,2) is a wall in the maze: the turn waits
  tile(g);
  expect(g.santa.dir).toBe('right');
  queueTurn(g, 'down'); // (3,4) is open: the turn applies
  tile(g);
  expect(g.santa.dir).toBe('down');
});

test('a reverse turn is applied, not left stuck in the queue', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 9, y: 4, dir: 'left', next: null };
  queueTurn(g, 'right');
  for (let i = 0; i < 3; i++) tile(g);
  expect(g.santa.dir).toBe('right');
  expect(g.santa.next).toBeNull();
});

test('a turn is consumed once applied, so Santa does not turn again later', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 1, y: 3, dir: 'right', next: null };
  queueTurn(g, 'down');
  tile(g);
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
  while (g.status === 'playing') tile(g); // Santa catches up with the ghost
  expect(g.lives).toBe(2);
  settle(g);
  expect(g.santa).toMatchObject({ x: 1, y: 2 });
});

test('eating a cookie scores 10 and removes it; a candy cane scores 50 and frightens ghosts', () => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.maze[1][2] = '.';
  g.maze[1][1] = ' ';
  g.ghosts = [];
  tile(g);
  expect(g.score).toBe(10);
  expect(g.maze[1][2]).toBe(' ');

  g.santa = { x: 2, y: 1, dir: 'right', next: null };
  g.maze[1][3] = 'o';
  g.maze[1][2] = ' ';
  tile(g);
  expect(g.score).toBe(60);
  expect(g.frightened).toBeGreaterThan(0);
});

test('a ghost on Santa costs a life, or ends the game with no lives left', () => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  g.maze[1][2] = ' ';
  tile(g);
  expect(g.lives).toBe(2);
  settle(g);
  expect(g.status).toBe('playing');
  g.lives = 1;
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  tile(g);
  expect(g.lives).toBe(0);
  settle(g);
  expect(g.status).toBe('over');
});

test('eating a frightened ghost sends it home and scores 200', () => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.frightened = 100;
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: true }];
  g.maze[1][2] = ' ';
  tile(g);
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
  tile(g);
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
  tile(g);
  expect(g.santa.y).toBe(h - 1);
});

test('createGame uses a maze passed in, so the view can play a transposed maze', () => {
  const rows = ['#####', '#S G#', '#...#', '#####'];
  const g = createGame(rows);
  expect(g.maze).toHaveLength(4);
  expect(g.maze[0]).toHaveLength(5);
  expect(g.santa).toEqual({ x: 1, y: 1, dir: 'right', next: null, p: 0 }); // first open way
  expect(g.ghosts).toHaveLength(1);
});

test.each([
  ['portrait', MAZE],
  ['landscape', transpose(MAZE)],
])('all four ghosts leave the pen through the gate (%s)', (_, rows) => {
  const g = createGame(rows);
  g.santa = { x: 0, y: 0, dir: 'up', next: null }; // parked inside the corner wall, out of reach
  const left = new Set();
  for (let i = 0; i < 600; i++) {
    tile(g);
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
    tile(g);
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
  tile(g);
  expect({ x: g.santa.x, y: g.santa.y }).not.toEqual(start);
});

// A row with Santa walking right into whatever the test puts at x=2.
const lane = () => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.maze[1][1] = ' ';
  g.maze[1][2] = ' ';
  g.ghosts = [];
  return g;
};
const frightenedGhost = () => ({ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: true });

test('frightened ghosts in one candy cane score 200, 400, 800, 1600; a new cane restarts the chain', () => {
  const g = lane();
  g.frightened = 100;
  for (const pts of GHOST_CHAIN) {
    const before = g.score;
    g.santa = { x: 1, y: 1, dir: 'right', next: null };
    g.ghosts = [frightenedGhost()];
    tile(g);
    expect(g.score - before).toBe(pts);
  }
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.maze[1][2] = 'o';
  tile(g);
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.ghosts = [frightenedGhost()];
  const before = g.score;
  tile(g);
  expect(g.score - before).toBe(GHOST_CHAIN[0]);
});

test('crossing 10000 points gives one extra life, once', () => {
  const g = lane();
  g.score = EXTRA_LIFE_AT - COOKIE;
  g.maze[1][2] = '.';
  tile(g);
  expect(g.lives).toBe(MAX_LIVES + 1);
  g.maze[1][3] = '.';
  tile(g);
  expect(g.lives).toBe(MAX_LIVES + 1);
});

test('clearing the maze starts the next level with a fresh maze, keeping score and lives', () => {
  const g = lane();
  g.maze = g.maze.map((r) => r.map((c) => (c === '.' || c === 'o' ? ' ' : c)));
  g.maze[1][2] = '.';
  g.lives = 2;
  tile(g);
  expect(g.status).toBe('ready'); // same grace pause as after a lost life
  expect(g.level).toBe(2);
  expect(g.lives).toBe(2);
  expect(g.score).toBe(COOKIE);
  expect(g.maze.some((r) => r.includes('.'))).toBe(true);
  expect(g.santa).toMatchObject(g.start);
});

test('a level cleared without dying is recorded as flawless; one with a death is not', () => {
  const clear = (g) => {
    g.maze = g.maze.map((r) => r.map((c) => (c === '.' || c === 'o' ? ' ' : c)));
    g.santa = { x: 1, y: 1, dir: 'right', next: null };
    g.maze[1][2] = '.';
    g.ghosts = [];
    tile(g);
    settle(g);
  };
  const g = lane();
  clear(g);
  expect(g.flawless).toEqual([1]);
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.maze[1][2] = ' ';
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  tile(g);
  expect(g.lives).toBe(MAX_LIVES - 1);
  settle(g);
  clear(g);
  expect(g.level).toBe(3);
  expect(g.flawless).toEqual([1]);
});

test('a powerup appears on the bonus spot after every POWERUP_EVERY cookies and times out', () => {
  const g = lane();
  g.cookies = POWERUP_EVERY - 1;
  g.maze[1][2] = '.';
  tile(g);
  expect(g.powerup).toMatchObject({ kind: POWERUP_KINDS[0], x: g.bonus.x, y: g.bonus.y });
  g.powerup.ttl = STEP;
  g.santa = { x: 1, y: 1, dir: 'left', next: null }; // into the wall, stays put
  tile(g);
  expect(g.powerup).toBe(null);
});

test('walking onto a powerup activates it for EFFECT_SECS', () => {
  const g = lane();
  g.powerup = { kind: 'freeze', x: 2, y: 1, ttl: 50 };
  tile(g);
  expect(g.powerup).toBe(null);
  expect(g.effects.freeze).toBe(EFFECT_SECS);
});

test('frost shield absorbs one ghost hit and sends that ghost home', () => {
  const g = lane();
  applyPowerup(g, 'shield');
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  tile(g);
  expect(g.lives).toBe(MAX_LIVES);
  expect(g.shields).toBe(0);
  expect(g.ghosts[0].eaten).toBe(true);
});

test('frost shields stack and are used one per ghost hit', () => {
  const g = lane();
  applyPowerup(g, 'shield');
  applyPowerup(g, 'shield');
  expect(g.shields).toBe(2);
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  tile(g);
  expect(g.shields).toBe(1);
  expect(g.lives).toBe(MAX_LIVES);
});

test('frost shields do not time out', () => {
  const g = lane();
  applyPowerup(g, 'shield');
  run(g, EFFECT_SECS * 10);
  expect(g.shields).toBe(1);
});

test('frost shields are kept after a lost life', () => {
  const g = lane();
  applyPowerup(g, 'shield');
  applyPowerup(g, 'shield');
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  g.effects.ghost = 0;
  g.lives = 2;
  g.status = 'dying';
  g.pause = DEATH_SECS;
  settle(g);
  expect(g.shields).toBe(2);
});

test('snowball freeze stops ghosts; Santa keeps his normal pace', () => {
  const g = lane();
  g.maze[1][3] = ' ';
  g.ghosts = [{ x: 5, y: 4, dir: 'left', home: { x: 9, y: 9 }, frightened: false, out: true, releaseAt: 0 }];
  applyPowerup(g, 'freeze');
  tile(g);
  expect(g.ghosts[0]).toMatchObject({ x: 5, y: 4 });
  expect(g.santa.x).toBe(2);
});

test('the powerups are the frost shield, the snowball and the ghost, each with a loot card', () => {
  expect(POWERUP_KINDS).toEqual(['shield', 'freeze', 'ghost']);
  POWERUP_KINDS.forEach((kind) => {
    const c = POWERUP_CARDS[kind];
    expect(Object.keys(c)).toEqual(['name', 'flavor', 'effect']);
    Object.values(c).forEach((text) => expect(text.length).toBeGreaterThan(10));
  });
});

test('a pickup is reported once in g.pickedUp so the view can show its card', () => {
  const g = lane();
  g.powerup = { kind: 'shield', x: 2, y: 1, ttl: 50 };
  tile(g);
  expect(g.pickedUp).toBe('shield');
});

// One ghost out in the open maze, far from Santa, with Santa parked against a wall.
const roamer = (props = {}) => {
  const g = createGame();
  g.santa = { x: 1, y: 1, dir: 'up', next: null };
  g.ghosts = [
    {
      x: 15,
      y: 23,
      dir: 'left',
      home: { x: 15, y: 18 },
      frightened: false,
      eaten: false,
      out: true,
      releaseAt: 0,
      ...props,
    },
  ];
  return g;
};
// Distance the ghost travels per fixed step, for `secs` seconds.
const strides = (g, secs) => {
  const out = [];
  for (let i = 0; i < Math.round(secs / STEP); i++) {
    const a = posOf(g.ghosts[0]);
    tick(g, STEP);
    const b = posOf(g.ghosts[0]);
    out.push(Math.abs(b.x - a.x) + Math.abs(b.y - a.y));
  }
  return out;
};

test('ghosts glide at an even pace: the same distance every step, no bursts', () => {
  const steps = strides(roamer(), 3);
  steps.forEach((d) => expect(d).toBeCloseTo(GHOST_SPEED * STEP, 6));
});

test('ghosts are slower than Santa, so he can outrun one', () => {
  expect(GHOST_SPEED).toBeLessThan(SANTA_SPEED);
  const total = strides(roamer(), 3).reduce((a, b) => a + b);
  expect(total).toBeCloseTo(GHOST_SPEED * 3, 3);
});

test('frightened ghosts slow down further so they can be caught', () => {
  expect(FRIGHT_SPEED).toBeLessThan(GHOST_SPEED);
  const g = roamer({ frightened: true });
  g.frightened = 100;
  const total = strides(g, 3).reduce((a, b) => a + b);
  expect(total).toBeCloseTo(FRIGHT_SPEED * 3, 3);
});

test('Santa glides at an even pace through turns and tile centres', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 5, y: 4, dir: 'left', next: null, p: 0 };
  queueTurn(g, 'down'); // 4 tiles left, the turn at (1,4), then 3 tiles down to a wall
  for (let i = 0; i < 0.95 * 60; i++) {
    const a = posOf(g.santa);
    tick(g, STEP);
    const b = posOf(g.santa);
    expect(Math.abs(b.x - a.x) + Math.abs(b.y - a.y)).toBeCloseTo(SANTA_SPEED * STEP, 6);
  }
});

test('reversing takes effect at once, mid-tile', () => {
  const g = createGame();
  g.ghosts = [];
  g.santa = { x: 9, y: 4, dir: 'left', next: null, p: 0 };
  run(g, 0.4 / SANTA_SPEED);
  const before = posOf(g.santa);
  queueTurn(g, 'right');
  expect(posOf(g.santa)).toEqual(before);
  tick(g, STEP);
  expect(posOf(g.santa).x).toBeGreaterThan(before.x);
});

test('a ghost chases Santa only within SIGHT tiles, otherwise heads for its own corner', () => {
  // Row 23 is open floor all the way across, so the sight line is clear.
  const g = createGame();
  const gh = g.ghosts[0];
  Object.assign(gh, { out: true, x: 1, y: 23 });
  g.santa = { x: 1 + SIGHT, y: 23, dir: 'up', next: null };
  expect(ghostTarget(g, gh)).toEqual({ x: 1 + SIGHT, y: 23 });
  g.santa = { x: 1, y: 1, dir: 'up', next: null };
  const far = ghostTarget(g, gh);
  expect(far).not.toEqual({ x: 1, y: 1 });
  expect(
    new Set(g.ghosts.map((other) => JSON.stringify(ghostTarget(g, { ...other, out: true, x: 1, y: 23 }))))
      .size,
  ).toBe(4);
});

test('a lost life plays a death pause, then a ready pause on a fully reset board', () => {
  const g = lane();
  const fresh = createGame();
  g.ghosts = createGame().ghosts;
  g.age = 500;
  Object.assign(g.ghosts[0], { x: 2, y: 1, dir: 'left', out: true });
  Object.assign(g.ghosts[2], { x: 20, y: 4, dir: 'right', out: true });
  tile(g);
  expect(g.status).toBe('dying');
  const caught = posOf(g.santa);
  run(g, DEATH_SECS / 2);
  expect(posOf(g.santa)).toEqual(caught); // stays where he was caught for the animation
  run(g, DEATH_SECS / 2);
  expect(g.status).toBe('ready');
  expect(g.santa).toMatchObject({ ...g.start, p: 0 });
  g.ghosts.forEach((gh, i) => {
    expect(gh).toMatchObject(fresh.ghosts[i]);
  });
  expect(g.age).toBe(0); // pen release delays start over
  run(g, READY_SECS);
  expect(g.status).toBe('playing');
});

test('losing the last life plays the death pause before the game is over', () => {
  const g = lane();
  g.lives = 1;
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  tile(g);
  expect(g.status).toBe('dying');
  run(g, DEATH_SECS);
  expect(g.status).toBe('over');
});

test('the shield and ghost cards are recognisably the same items as in Snake', async () => {
  const snake = (await import('../static/snake_powerups')).POWERUP_CARDS;
  for (const kind of ['shield', 'ghost']) {
    expect(POWERUP_CARDS[kind].name).toBe(snake[kind].name);
    const firstSentence = snake[kind].flavor.split('. ')[0];
    expect(POWERUP_CARDS[kind].flavor.startsWith(firstSentence)).toBe(true);
    expect(POWERUP_CARDS[kind].effect).not.toBe(snake[kind].effect);
  }
});

test('in ghost form the monsters ignore Santa and cannot hurt him', () => {
  const g = lane();
  g.ghosts = [
    {
      x: 2,
      y: 1,
      dir: 'left',
      home: { x: 9, y: 9 },
      frightened: false,
      out: true,
      releaseAt: 0,
      corner: { x: 0, y: 30 },
    },
  ];
  applyPowerup(g, 'ghost');
  expect(ghostTarget(g, g.ghosts[0])).toEqual({ x: 0, y: 30 }); // Santa is right there, but unseen
  tile(g); // Santa walks into the monster
  expect(g.lives).toBe(MAX_LIVES);
  expect(g.status).toBe('playing');
  expect(g.ghosts[0].eaten).toBeFalsy(); // passes through, nothing is sent home
});

test('ghost form wears off after EFFECT_SECS and the monsters bite again', () => {
  const g = lane();
  applyPowerup(g, 'ghost');
  run(g, EFFECT_SECS);
  expect(g.effects.ghost).toBe(0);
  g.santa = { x: 1, y: 1, dir: 'right', next: null };
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  tile(g);
  expect(g.lives).toBe(MAX_LIVES - 1);
});

describe('difficulty per level', () => {
  const at = [1, 2, 3, 4, 5, 6, 10, 50].map(levelParams);
  const field = (k) => at.map((p) => p[k]);
  const rising = (xs) => xs.every((x, i) => i === 0 || x >= xs[i - 1]);
  const falling = (xs) => xs.every((x, i) => i === 0 || x <= xs[i - 1]);

  test('level 1 is the base game', () => {
    expect(levelParams(1)).toMatchObject({
      ghostSpeed: GHOST_SPEED,
      frightSecs: 7,
      effectSecs: EFFECT_SECS,
      sight: SIGHT,
      powerupEvery: POWERUP_EVERY,
      elroyAt: 20,
    });
  });

  test('A: ghosts speed up from 75% to 90% of Santa by level 5, then run at his speed from level 6', () => {
    expect(rising(field('ghostSpeed'))).toBe(true);
    expect(levelParams(5).ghostSpeed).toBeCloseTo(0.9 * SANTA_SPEED);
    expect(levelParams(6).ghostSpeed).toBeCloseTo(SANTA_SPEED);
    expect(levelParams(50).ghostSpeed).toBeCloseTo(SANTA_SPEED);
  });

  test('B: frightened time drops from 7 s to 4 s and powerups from 9 s to 5 s, floors at level 5', () => {
    expect(falling(field('frightSecs'))).toBe(true);
    expect(falling(field('effectSecs'))).toBe(true);
    expect([levelParams(5).frightSecs, levelParams(50).frightSecs]).toEqual([4, 4]); // 2 s calm, then 2 s blinking
    expect([levelParams(5).effectSecs, levelParams(50).effectSecs]).toEqual([5, 5]);
  });

  test('C: sight grows a tile a level to SIGHT + 4 on level 5, then jumps and grows 2 a level to a cap', () => {
    expect(rising(field('sight'))).toBe(true);
    expect(levelParams(5).sight).toBe(SIGHT + 4);
    expect(levelParams(6).sight).toBe(16);
    expect(levelParams(7).sight).toBe(18);
    expect(levelParams(50).sight).toBe(24);
  });

  test('D: the Elroy threshold rises each level to a cap of 40 presents', () => {
    expect(rising(field('elroyAt'))).toBe(true);
    expect(levelParams(50).elroyAt).toBe(40);
  });

  test('E: powerups come rarer, from every 60 to every 90 presents', () => {
    expect(rising(field('powerupEvery'))).toBe(true);
    expect(levelParams(6).powerupEvery).toBe(90);
    expect(levelParams(50).powerupEvery).toBe(90);
  });

  test('the level ramp applies in play: level 5 ghosts glide faster than level 1', () => {
    const g = roamer();
    g.level = 5;
    const total = strides(g, 3).reduce((a, b) => a + b);
    expect(total).toBeCloseTo(levelParams(5).ghostSpeed * 3, 3);
  });

  test('candy canes and powerups last as long as the level says', () => {
    const g = lane();
    g.level = 3;
    g.maze[1][2] = 'o';
    tile(g);
    expect(g.frightened).toBeCloseTo(levelParams(3).frightSecs, 1);
    applyPowerup(g, 'freeze');
    expect(g.effects.freeze).toBe(levelParams(3).effectSecs);
  });

  // Few presents left: the first ghost (Grinch) turns Elroy, faster and always on Santa's trail.
  const elroy = (left) => {
    const g = createGame();
    g.maze = g.maze.map((r) => r.map((c) => (c === '.' || c === 'o' ? ' ' : c)));
    for (let i = 0; i < left; i++) g.maze[35][1 + i] = '.';
    g.santa = { x: 1, y: 1, dir: 'up', next: null, p: 0 }; // parked, far away
    const [first, second] = g.ghosts;
    Object.assign(first, { x: 15, y: 23, dir: 'left', out: true, releaseAt: 0 });
    Object.assign(second, { x: 15, y: 23, dir: 'left', out: true, releaseAt: 0 });
    g.ghosts = [first, second];
    return g;
  };

  test('D: below the threshold the first ghost chases with line of sight, the others still patrol', () => {
    const g = elroy(19);
    expect(ghostTarget(g, g.ghosts[0])).toEqual(g.ghosts[0].corner); // walls between them
    expect(ghostTarget(g, g.ghosts[1])).toEqual(g.ghosts[1].corner);
    expect(ghostTarget(elroy(21), elroy(21).ghosts[0])).toEqual(elroy(21).ghosts[0].corner);
  });

  test('only the Sprinter outruns Santa: up to level 5 the others are slower, after that they match him', () => {
    for (const level of [1, 3, 5]) {
      expect(levelParams(level).ghostSpeed).toBeLessThan(SANTA_SPEED);
      expect(elroySpeed(level)).toBeLessThan(SANTA_SPEED);
    }
    for (const level of [6, 10, 50]) {
      expect(levelParams(level).ghostSpeed).toBeCloseTo(SANTA_SPEED);
      expect(elroySpeed(level)).toBeCloseTo(SANTA_SPEED);
    }
    expect(sprinterSpeed()).toBeGreaterThan(SANTA_SPEED);
  });

  test('D: Elroy is 10% faster, but stays a step slower than Santa', () => {
    const g = elroy(19);
    g.ghosts = [g.ghosts[0]];
    const total = strides(g, 3).reduce((a, b) => a + b);
    expect(total).toBeCloseTo(GHOST_SPEED * 1.1 * 3, 3);
    expect(elroySpeed(5)).toBeCloseTo(0.95 * SANTA_SPEED);
  });

  test('D: ghost form still hides Santa from Elroy', () => {
    const g = elroy(19);
    applyPowerup(g, 'ghost');
    expect(ghostTarget(g, g.ghosts[0])).toEqual(g.ghosts[0].corner);
  });
});

test('cards state the real powerup time for the level: 9 s on level 1, 5 s from level 5', () => {
  for (const kind of POWERUP_KINDS.filter((k) => k !== 'shield')) {
    expect(cardEffect(kind, 1)).toContain('9 sekunder');
    expect(cardEffect(kind, 5)).toContain('5 sekunder');
    expect(cardEffect(kind, 2)).toContain(`${levelParams(2).effectSecs} sekunder`);
  }
});

test('snow piles sit on open floor and are fixed for a given maze', () => {
  const g = createGame();
  expect(g.piles.length).toBeGreaterThan(0);
  for (const { x, y } of g.piles) {
    expect(open(g, x, y)).toBe(true);
    expect(['.', ' ']).toContain(g.maze[y][x]); // a pile may sit on a cookie; the cookie stays
  }
  expect(createGame().piles).toEqual(g.piles);
});

test('running into a pile starts a whirl and removes the pile from the floor', () => {
  const g = createGame();
  const pile = { x: 2, y: 4 };
  g.maze[pile.y][pile.x] = ' ';
  g.piles = [pile];
  g.ghosts.forEach((gh) => (gh.releaseAt = Infinity)); // keep ghosts out of the way
  Object.assign(g.santa, { x: 1, y: 4, p: 0, dir: 'right', next: null });
  for (let t = 0; t < 2 / STEP && g.piles.length; t++) tick(g, STEP);
  expect(g.piles).toHaveLength(0);
  expect(g.whirl.length).toBeGreaterThan(0);
});

test('whirled snow rises toward the camera, spreads out, then falls and disappears', () => {
  const g = createGame();
  g.piles = [{ x: 5, y: 5 }];
  g.maze[5][5] = ' ';
  g.ghosts.forEach((gh) => (gh.releaseAt = Infinity));
  Object.assign(g.santa, { x: 4, y: 5, p: 0, dir: 'right', next: null });
  for (let t = 0; t < 2 / STEP && g.piles.length; t++) tick(g, STEP); // real path: run into the pile
  g.santa.x = -1; // keep Santa away from the flakes while they fly
  g.santa.y = -1;
  let peakZ = 0;
  let spread = 0;
  let last = null;
  for (let t = 0; t < WHIRL_SECS / STEP + 2; t++) {
    tick(g, STEP);
    const w = g.whirl[0];
    if (!w) break;
    last = w;
    peakZ = Math.max(peakZ, w.z);
    spread = Math.max(spread, Math.hypot(w.x - 5, w.y - 5));
  }
  expect(peakZ).toBeGreaterThan(1); // it rose well above the floor
  expect(spread).toBeGreaterThan(0.5); // and blew outward
  expect(last === null || last.z < peakZ).toBe(true); // it came back down
  expect(g.whirl).toHaveLength(0); // then it was gone
});

test('whirl flakes start at the pile and fade over their life', () => {
  const g = createGame();
  const pile = { x: 3, y: 4 };
  g.maze[pile.y][pile.x] = ' ';
  g.piles = [pile];
  g.ghosts.forEach((gh) => (gh.releaseAt = Infinity));
  Object.assign(g.santa, { x: 2, y: 4, p: 0, dir: 'right', next: null });
  for (let t = 0; t < 2 / STEP && g.piles.length; t++) tick(g, STEP);
  expect(g.whirl.length).toBeGreaterThan(0);
  for (const w of g.whirl) expect(Math.hypot(w.x - pile.x, w.y - pile.y)).toBeLessThan(1);
  expect(g.whirl.every((w) => w.life > 0)).toBe(true);
});

test('a whirl does not stop Santa or the ghosts', () => {
  const g = createGame();
  g.whirl = [{ x: 5, y: 5, vy: -2, age: 0, life: 1.2 }];
  const s = { ...g.santa };
  tick(g, STEP);
  expect(g.santa.x !== s.x || g.santa.y !== s.y || g.santa.p !== s.p).toBe(true);
});

test('snow piles only sit where Santa can walk to (not behind the pen gate)', () => {
  const g = createGame();
  const w = g.maze[0].length;
  const h = g.maze.length;
  const seen = new Set([`${g.santa.x},${g.santa.y}`]);
  const queue = [g.santa];
  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = (x + dx + w) % w;
      const ny = (y + dy + h) % h;
      if ('#='.includes(g.rows[ny][nx]) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ x: nx, y: ny });
    }
  }
  expect(g.piles.length).toBeGreaterThan(0);
  for (const p of g.piles) expect(seen.has(`${p.x},${p.y}`)).toBe(true);
});

test('snow piles are spread across the maze, not bunched in one corner', () => {
  const g = createGame();
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const nearest = g.piles.map((p, i) =>
    Math.min(...g.piles.filter((_, j) => j !== i).map((q) => dist(p, q))),
  );
  // each pile has another pile at least 5 tiles away, and the set covers the width
  expect(Math.min(...nearest)).toBeGreaterThanOrEqual(5);
  const xs = g.piles.map((p) => p.x);
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(g.maze[0].length / 2);
});

test('running through a pile that sits on a cookie still scores the cookie', () => {
  const g = createGame();
  const pile = { x: 2, y: 4 };
  g.maze[pile.y][pile.x] = '.';
  g.piles = [pile];
  g.ghosts.forEach((gh) => (gh.releaseAt = Infinity));
  Object.assign(g.santa, { x: 1, y: 4, p: 0, dir: 'right', next: null });
  const before = g.score;
  for (let t = 0; t < 2 / STEP && g.piles.length; t++) tick(g, STEP);
  expect(g.score - before).toBe(COOKIE);
});

test('whirled snow bounces high and scatters across the screen', () => {
  const g = createGame();
  g.piles = [{ x: 5, y: 5 }];
  g.maze[5][5] = ' ';
  g.ghosts.forEach((gh) => (gh.releaseAt = Infinity));
  Object.assign(g.santa, { x: 4, y: 5, p: 0, dir: 'right', next: null });
  for (let t = 0; t < 2 / STEP && g.piles.length; t++) tick(g, STEP);
  g.santa.x = -1;
  g.santa.y = -1;
  let peakZ = 0;
  let reach = 0;
  for (let t = 0; t < WHIRL_SECS / STEP + 2 && g.whirl.length; t++) {
    tick(g, STEP);
    for (const w of g.whirl) {
      peakZ = Math.max(peakZ, w.z);
      reach = Math.max(reach, Math.hypot(w.x - 5, w.y - 5));
    }
  }
  expect(peakZ).toBeGreaterThan(6); // bounces well above the board
  expect(reach).toBeGreaterThan(8); // lands far from the pile, across the maze
  expect(WHIRL_SECS).toBeGreaterThanOrEqual(2); // long enough to see it
});

test('a low snow flake that lands close to a ghost freezes it, and the flake is used up', () => {
  const g = createGame();
  const gh = g.ghosts[0];
  gh.out = true;
  Object.assign(gh, { x: 10, y: 10, p: 0, dir: 'right', frightened: false, eaten: false });
  g.whirl = [{ x: 11, y: 10, z: 0.5, vx: 0, vy: 0, vz: 0, age: 0, life: 3 }];
  tick(g, STEP);
  expect(gh.frozen).toBeGreaterThan(0);
  expect(g.whirl).toHaveLength(0);
});

test('a flake high above the ghost does not freeze it', () => {
  const g = createGame();
  const gh = g.ghosts[0];
  gh.out = true;
  Object.assign(gh, { x: 10, y: 10, p: 0, dir: 'right', frightened: false, eaten: false });
  g.whirl = [{ x: 10, y: 10, z: FLAKE_REACH_Z + 1, vx: 0, vy: 0, vz: 0, age: 0, life: 3 }];
  tick(g, STEP);
  expect(gh.frozen).toBe(0);
  expect(g.whirl).toHaveLength(1);
});

test('a frozen ghost stays still, then moves on again when the freeze runs out', () => {
  const g = createGame();
  const gh = g.ghosts[0];
  gh.out = true;
  gh.releaseAt = 0;
  Object.assign(gh, {
    x: 10,
    y: 10,
    p: 0,
    dir: 'right',
    frightened: false,
    eaten: false,
    frozen: FLAKE_FREEZE_SECS,
  });
  g.ghosts.slice(1).forEach((o) => (o.releaseAt = Infinity));
  const start = posOf(gh);
  for (let t = 0; t < (FLAKE_FREEZE_SECS - 0.2) / STEP; t++) tick(g, STEP);
  expect(posOf(gh)).toEqual(start);
  for (let t = 0; t < 1 / STEP; t++) tick(g, STEP);
  expect(gh.frozen).toBe(0);
  expect(posOf(gh)).not.toEqual(start);
});

test('running through a pile freezes a ghost chasing two tiles behind Santa', () => {
  const g = createGame();
  g.piles = [{ x: 11, y: 4 }];
  g.maze[4][11] = ' ';
  g.ghosts.slice(1).forEach((o) => (o.releaseAt = Infinity));
  const chaser = g.ghosts[0];
  Object.assign(chaser, {
    x: 8,
    y: 4,
    p: 0,
    dir: 'right',
    out: true,
    releaseAt: 0,
    frightened: false,
    eaten: false,
  });
  Object.assign(g.santa, { x: 10, y: 4, p: 0, dir: 'right', next: null });
  for (let t = 0; t < 2 / STEP && !chaser.frozen; t++) tick(g, STEP);
  expect(chaser.frozen).toBeGreaterThan(0);
  expect(g.status).toBe('playing'); // Santa was not caught
});

test('a low flake catches a ghost up to 3 tiles away (wide hit box)', () => {
  const g = createGame();
  const gh = g.ghosts[0];
  gh.out = true;
  Object.assign(gh, { x: 10, y: 10, p: 0, dir: 'right', frightened: false, eaten: false });
  g.whirl = [{ x: 12.5, y: 10, z: 0.5, vx: 0, vy: 0, vz: 0, age: 0, life: 3 }];
  tick(g, STEP);
  expect(gh.frozen).toBeGreaterThan(0);
});

test('a flake farther than the hit box does not freeze a ghost', () => {
  const g = createGame();
  const gh = g.ghosts[0];
  gh.out = true;
  Object.assign(gh, { x: 10, y: 10, p: 0, dir: 'right', frightened: false, eaten: false });
  g.whirl = [{ x: 14, y: 10, z: 0.5, vx: 0, vy: 0, vz: 0, age: 0, life: 3 }];
  tick(g, STEP);
  expect(gh.frozen).toBe(0);
});

test('whirled flakes leave the pile in every direction, evenly spaced around it', () => {
  const g = createGame();
  g.piles = [{ x: 5, y: 5 }];
  g.maze[5][5] = ' ';
  g.ghosts.forEach((gh) => (gh.releaseAt = Infinity));
  Object.assign(g.santa, { x: 4, y: 5, p: 0, dir: 'right', next: null });
  for (let t = 0; t < 2 / STEP && g.piles.length; t++) tick(g, STEP);
  // Read the launch angle of every flake from its velocity, not its later position.
  const angles = g.whirl.map((w) => Math.atan2(w.vy, w.vx)).sort((a, b) => a - b);
  expect(angles.length).toBeGreaterThanOrEqual(8);
  let maxGap = 0;
  for (let i = 0; i < angles.length; i++) {
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + Math.PI * 2;
    maxGap = Math.max(maxGap, next - angles[i]);
  }
  expect(maxGap).toBeLessThanOrEqual((Math.PI * 2) / 8 + 1e-6); // no sector wider than 45 degrees
  // Launch speeds are equal, so the spray is a ring, not a lopsided cloud.
  const speeds = g.whirl.map((w) => Math.hypot(w.vx, w.vy));
  expect(Math.max(...speeds) - Math.min(...speeds)).toBeLessThan(1e-6);
});

test('a shield hit records the ghost tile for the view, and clears on the next tick', () => {
  const g = lane();
  applyPowerup(g, 'shield');
  g.ghosts = [{ x: 2, y: 1, dir: 'left', home: { x: 9, y: 9 }, frightened: false }];
  for (let i = 0; i < 200 && !g.shieldSave; i++) tick(g, STEP); // step until the hit lands
  expect(Math.abs(g.shieldSave.x - 2)).toBeLessThan(1); // where the ghost was drawn (it may be mid-tile)
  expect(g.shieldSave.y).toBeCloseTo(1);
  tick(g, STEP);
  expect(g.shieldSave).toBe(null);
});

describe('roster by level', () => {
  // One new ghost per level, starting with the chaser on level 1, until all four are introduced.
  test('level 1 introduces the chaser; the other three slots are chasers too', () => {
    expect(personalitiesAt(1)).toEqual(['chaser', 'chaser', 'chaser', 'chaser']);
    expect(introducedAt(1)).toEqual(['chaser']);
  });

  test('one new personality per level: Sprinter on 2, Shy on 3, Ambusher on 4', () => {
    expect(introducedAt(2)).toEqual(['chaser', 'sprinter']);
    expect(introducedAt(3)).toEqual(['chaser', 'sprinter', 'shy']);
    expect(introducedAt(4)).toEqual(['chaser', 'sprinter', 'shy', 'ambusher']);
  });

  test('a personality is never on the board before its level', () => {
    expect(personalitiesAt(1)).not.toContain('sprinter');
    expect(personalitiesAt(2)).not.toContain('shy');
    expect(personalitiesAt(3)).not.toContain('ambusher');
  });

  test('the roster is always four ghosts, and all personalities stay in play after they join', () => {
    for (const level of [1, 2, 3, 4, 5, 10]) {
      expect(personalitiesAt(level)).toHaveLength(4);
    }
    expect(personalitiesAt(10)).toEqual(expect.arrayContaining(['chaser', 'sprinter', 'shy', 'ambusher']));
  });

  test('a new game gives each ghost the level 1 personality, in order', () => {
    const g = createGame();
    expect(g.ghosts.map((gh) => gh.personality)).toEqual(personalitiesAt(1));
  });

  test('a life lost on level 2 keeps the Sprinter', () => {
    const g = createGame();
    g.level = 2;
    g.ghosts = createGame(MAZE, 2).ghosts;
    g.lives = 2;
    g.status = 'dying';
    g.pause = 0;
    tick(g);
    expect(g.ghosts.map((gh) => gh.personality)).toContain('sprinter');
  });

  test('a board built for level 3 has the Shy in one of its ghost slots', () => {
    const g = createGame(MAZE, 3);
    expect(g.ghosts.map((gh) => gh.personality)).toEqual(personalitiesAt(3));
    expect(g.ghosts.map((gh) => gh.personality)).toContain('shy');
  });
});

describe('line of sight', () => {
  // A wall between two open tiles blocks sight; an open straight run does not.
  const room = ['#######', '#.....#', '#.##..#', '#.....#', '#######'];

  test('open straight line on one row is visible', () => {
    expect(hasLineOfSight(room, { x: 1, y: 1 }, { x: 4, y: 1 })).toBe(true);
  });

  test('a wall on the straight line blocks sight', () => {
    expect(hasLineOfSight(room, { x: 1, y: 2 }, { x: 4, y: 2 })).toBe(false);
  });

  test('a corner around the wall is out of sight even if close', () => {
    // (1,1) and (4,2) are open but the walls at (2,2),(3,2) sit between them on the diagonal.
    expect(hasLineOfSight(room, { x: 1, y: 1 }, { x: 1, y: 3 })).toBe(true);
    expect(hasLineOfSight(room, { x: 1, y: 3 }, { x: 4, y: 2 })).toBe(false);
  });

  test('sight does not cut a corner: a diagonal step needs both side tiles open', () => {
    const bend = ['#####', '#..##', '##..#', '#####'];
    // (1,1) -> (2,2) passes the corner between (2,1) open and (1,2) wall: blocked.
    expect(hasLineOfSight(bend, { x: 1, y: 1 }, { x: 2, y: 2 })).toBe(false);
    expect(hasLineOfSight(bend, { x: 1, y: 1 }, { x: 3, y: 2 })).toBe(false);
    const openRoom = ['#####', '#...#', '#...#', '#####'];
    expect(hasLineOfSight(openRoom, { x: 1, y: 1 }, { x: 2, y: 2 })).toBe(true);
  });

  test('the same tile is always visible', () => {
    expect(hasLineOfSight(room, { x: 1, y: 1 }, { x: 1, y: 1 })).toBe(true);
  });
});

describe('vision tiles for the overlay', () => {
  const rows = ['#########', '#G.....#', '#.##.#.#', '#.....S#', '#########'];

  test('a passive ghost sees the open tiles in its sight range with line of sight, and no walls', () => {
    const g = createGame(rows, 1);
    const gh = { ...g.ghosts[0], x: 1, y: 1, out: true, dir: 'right', personality: 'chaser' };
    g.santa = { x: 9, y: 9, dir: 'up', next: null, p: 0 }; // far away: nothing locked on
    const tiles = visionTiles(g, gh);
    expect(tiles.some((t) => t.x === 2 && t.y === 1)).toBe(true);
    expect(tiles.some((t) => t.x === 3 && t.y === 2)).toBe(false); // wall at (3,2)
    expect(tiles.every((t) => rows[t.y][t.x] !== '#')).toBe(true);
  });

  test('a locked-on hunter reports itself as locked, with the tiles it sees', () => {
    const g = createGame(rows, 1);
    const gh = { ...g.ghosts[0], x: 1, y: 1, out: true, dir: 'right', personality: 'chaser', memory: null };
    g.santa = { x: 5, y: 1, dir: 'left', next: null, p: 0 };
    expect(visionState(g, gh)).toEqual({ locked: true, tiles: expect.any(Array) });
  });

  test('a ghost that cannot see Santa is not locked on', () => {
    const g = createGame(rows, 1);
    const gh = { ...g.ghosts[0], x: 1, y: 1, out: true, dir: 'right', personality: 'chaser', memory: null };
    g.santa = { x: 5, y: 3, dir: 'left', next: null, p: 0 }; // behind walls
    expect(visionState(g, gh).locked).toBe(false);
  });
});

describe('the vision overlay matches what the ghost hunts by', () => {
  // For every open tile Santa can stand on: the overlay is locked exactly when the ghost targets Santa,
  // and a locked ghost's tinted tiles include Santa's tile.
  const santaTiles = (g) =>
    g.rows.flatMap((row, y) => [...row].map((c, x) => ({ x, y, c }))).filter((t) => '.o '.includes(t.c));
  const check = (g, gh) => {
    for (const t of santaTiles(g)) {
      g.santa = { x: t.x, y: t.y, dir: 'up', next: null, p: 0 };
      const target = ghostTarget(g, gh);
      const v = visionState(g, gh);
      const hunts = target.x === t.x && target.y === t.y;
      expect({ at: t, locked: v.locked }).toEqual({ at: t, locked: hunts });
      if (v.locked) expect(v.tiles).toContainEqual({ x: t.x, y: t.y });
    }
  };
  const ghostAt = (g, personality) =>
    Object.assign(g.ghosts[0], {
      personality,
      x: 15,
      y: 23,
      out: true,
      releaseAt: 0,
      memory: null,
      corner: { x: 0, y: 0 }, // on a wall, so heading home never looks like hunting Santa
    });

  test.each([1, 3, 5, 7])('a chaser or Sprinter on level %i', (level) => {
    for (const personality of ['chaser', 'sprinter']) {
      const g = createGame(MAZE, level);
      check(g, ghostAt(g, personality));
    }
  });

  test('Elroy, who sees without a range limit', () => {
    const g = createGame(MAZE, 2);
    g.maze = g.maze.map((r) => r.map((c) => (c === '.' || c === 'o' ? ' ' : c))); // no presents left: Elroy
    check(g, ghostAt(g, 'chaser'));
  });

  test('the Shy, who senses through walls', () => {
    const g = createGame(MAZE, 3);
    check(g, ghostAt(g, 'shy'));
  });

  test('ghost form hides Santa, so nothing locks on', () => {
    const g = createGame(MAZE, 3);
    const gh = ghostAt(g, 'chaser');
    applyPowerup(g, 'ghost');
    g.santa = { x: 15, y: 25, dir: 'up', next: null, p: 0 };
    expect(visionState(g, gh).locked).toBe(false);
  });
});

describe('hunter follows Santa round a corner', () => {
  // Santa turns the corner at (5,1) going down; the ghost sees him at (5,1) and loses sight at (5,2).
  const rows = ['#######', '#G...S#', '#####.#', '#####.#', '#######'];

  test('after Santa turns a corner out of sight, the hunter heads for the tile he was going to', () => {
    const g = createGame(rows, 5);
    const gh = g.ghosts[0];
    Object.assign(gh, { out: true, releaseAt: 0, dir: 'right', corner: { x: 6, y: 4 } });
    gh.memory = { x: 5, y: 1, t: 2, dir: 'down' }; // last seen at (5,1), going down
    g.santa = { x: 5, y: 3, dir: 'down', next: null, p: 0 };
    expect(ghostTarget(g, gh)).toEqual({ x: 5, y: 3 }); // straight on down the corridor, not back to the corner
  });

  test('the memory does not send the hunter through a wall', () => {
    const g = createGame(rows, 5);
    const gh = g.ghosts[0];
    Object.assign(gh, { out: true, releaseAt: 0, corner: { x: 6, y: 4 } });
    gh.memory = { x: 5, y: 1, t: 2, dir: 'right' }; // going right from (5,1) is a wall
    g.santa = { x: 5, y: 3, dir: 'left', next: null, p: 0 }; // out of sight, round the corner
    expect(ghostTarget(g, gh)).toEqual({ x: 5, y: 1 });
  });
});

describe('hunter memory and tunnels', () => {
  test('sight does not wrap through a side tunnel: a wall-blocked line is not seen round the edge', () => {
    // The tunnel at the row ends is open, so a path round the edge exists, but sight does not use it.
    const row = ['.G#...#S.'];
    expect(hasLineOfSight(row, { x: 1, y: 0 }, { x: 7, y: 0 })).toBe(false);
  });

  test('a hunter that sees Santa remembers where he was, and heads there once he is out of sight', () => {
    const g = createGame(['##########', '#G...#.S.#', '##########'], 5);
    const gh = g.ghosts[0];
    Object.assign(gh, { out: true, releaseAt: 0, corner: { x: 8, y: 1 } });
    g.santa = { x: 3, y: 1, dir: 'up', next: null, p: 0 }; // open line from the ghost
    tick(g);
    expect(gh.memory).toMatchObject({ x: 3, y: 1 });
    g.santa = { x: 6, y: 1, dir: 'up', next: null, p: 0 }; // behind the wall at (5,1)
    expect(ghostTarget(g, gh)).toEqual({ x: 3, y: 1 });
  });

  test('the memory runs out after HUNT_MEMORY_SECS, then the hunter goes back to its corner', () => {
    const g = createGame(['##########', '#G...#.S.#', '##########'], 5);
    const gh = g.ghosts[0];
    Object.assign(gh, { out: true, releaseAt: 0, corner: { x: 8, y: 1 } });
    gh.memory = { x: 3, y: 1, t: STEP / 2 };
    g.santa = { x: 6, y: 1, dir: 'up', next: null, p: 0 };
    tick(g);
    expect(gh.memory).toBeNull();
    expect(ghostTarget(g, gh)).toEqual({ x: 8, y: 1 });
  });
});

describe('hunting: line of sight, all round', () => {
  test('Elroy and the Sprinter chase only with line of sight: a wall between them means its corner', () => {
    const rows = ['##########', '#G#S.....#', '#.########', '#........#', '##########'];
    for (const personality of ['chaser', 'sprinter']) {
      const g = createGame(rows, 1);
      Object.assign(g.ghosts[0], { personality, out: true, releaseAt: 0, corner: { x: 8, y: 3 } });
      expect(ghostTarget(g, g.ghosts[0])).toEqual({ x: 8, y: 3 }); // wall at (2,1)
      g.santa = { x: 1, y: 3, dir: 'up', next: null, p: 0 }; // open straight down from the ghost
      expect(ghostTarget(g, g.ghosts[0])).toEqual({ x: 1, y: 3 });
    }
  });

  test('a chaser that sees Santa behind it turns round and chases him', () => {
    const g = createGame(['##########', '#...G..S.#', '##########']);
    const gh = g.ghosts[0];
    Object.assign(gh, { out: true, releaseAt: 0, dir: 'left', p: 0 });
    g.santa = { x: 7, y: 1, dir: 'up', next: null, p: 0 }; // parked: the wall above stops him
    for (let i = 0; i < 10; i++) tick(g); // short enough that the chase does not reach him
    expect(posOf(gh).x).toBeGreaterThan(4.5); // moved back towards Santa, not away
  });
});

describe('Sprinter', () => {
  // Always a bit faster than Santa, everywhere and whether or not it sees him.
  test('a Sprinter runs at SPRINTER_MULT x Santa speed on every level', () => {
    expect(SPRINTER_MULT).toBe(1.1);
    for (const level of [2, 5, 10]) expect(sprinterSpeed(level)).toBeCloseTo(SPRINTER_MULT * SANTA_SPEED);
  });

  test('a Sprinter far from its corner and in sight of Santa is still faster than him', () => {
    const rows = ['##############', '#G..........S#', '##############'];
    const g = createGame(rows, 2);
    g.level = 2;
    Object.assign(g.ghosts[0], { personality: 'sprinter', releaseAt: 0, out: true, corner: { x: 0, y: 0 } });
    tick(g);
    expect(g.ghosts[0].boosted).toBe(true);
  });
});

describe('Sprinter in play', () => {
  // Santa is on the far side of a wall at (2,1) from the Sprinter at (1,1): no straight sight.
  const rows = ['##########', '#.#S.....#', '#.########', '#........#', '##########'];

  function boardWithSprinter(level, personality) {
    const g = createGame(rows, level);
    g.ghosts = [{ ...g.ghosts[0], x: 1, y: 1, p: 0, dir: 'right', personality, out: true, releaseAt: 0 }];
    g.santa = { ...g.santa, x: 3, y: 1 };
    g.ghosts[0].corner = { x: 1, y: 1 };
    return g;
  }

  test('a Sprinter in its zone and out of sight covers more tiles per tick than a chaser', () => {
    const sprinter = boardWithSprinter(3, 'sprinter');
    const chaser = boardWithSprinter(3, 'chaser');
    tick(sprinter);
    tick(chaser);
    const moved = (g) => Math.abs(g.ghosts[0].p) + Math.abs(g.ghosts[0].x - 1);
    expect(moved(sprinter)).toBeGreaterThan(moved(chaser));
  });
});

describe('Shy cycle', () => {
  // idle -> (senses Santa) windup: stands still with its "!" -> charge -> retreat to its corner -> idle.
  const run = (st, secs, sees) => {
    for (let t = 0; t < secs; t += 0.05) st = shyStep(st, { seesSanta: sees, dt: 0.05 });
    return st;
  };

  test('a Shy that senses Santa first stands still for the wind-up', () => {
    const s = shyStep(null, { seesSanta: true, dt: 0.05 });
    expect(s.mode).toBe('windup');
    expect(s.speed).toBe(0);
  });

  test('after the wind-up it charges at high speed', () => {
    const s = run(null, SHY_WINDUP_SECS + 0.05, true);
    expect(s.mode).toBe('charge');
    expect(s.speed).toBe(SHY_CHARGE_MULT);
  });

  test('after the charge window it retreats, even if it still senses Santa', () => {
    const s = run(null, SHY_WINDUP_SECS + SHY_CHARGE_SECS + 0.1, true);
    expect(s.mode).toBe('retreat');
  });

  test('after the retreat it waits idle until it senses Santa again, then repeats', () => {
    let s = run({ mode: 'retreat', t: 0 }, SHY_RETREAT_SECS + 0.1, false);
    expect(s.mode).toBe('idle');
    s = run(s, 2, false);
    expect(s.mode).toBe('idle');
    s = shyStep(s, { seesSanta: true, dt: 0.05 });
    expect(s.mode).toBe('windup');
  });

  test('a charge covers about its sight range, even at the fastest ghost speed', () => {
    const tiles = levelParams(10).ghostSpeed * SHY_CHARGE_MULT * SHY_CHARGE_SECS;
    expect(tiles).toBeLessThanOrEqual(SHY_RANGE + 1);
    // On early levels it falls a little short: a burst, not a chase.
    expect(levelParams(2).ghostSpeed * SHY_CHARGE_MULT * SHY_CHARGE_SECS).toBeGreaterThanOrEqual(
      SHY_RANGE - 2,
    );
  });

  test('the Shy sees 7 tiles with a clear line and feels Santa 3 tiles through a wall', () => {
    expect([SHY_RANGE, SHY_FEEL]).toEqual([7, 3]);
  });

  test('a charge is twice a normal ghost speed', () => {
    expect(SHY_CHARGE_MULT).toBe(2);
  });
});

describe('Shy in play', () => {
  test('a Shy that sees Santa moves faster than a chaser in the same spot', () => {
    const rows = ['######################', '#G.........S.........#', '######################'];
    const shy = createGame(rows, 4);
    const chaser = createGame(rows, 4);
    shy.ghosts[0].personality = 'shy';
    shy.ghosts[0].shy = { mode: 'charge', t: 0 }; // already past the wind-up
    chaser.ghosts[0].personality = 'chaser';
    for (const g of [shy, chaser]) Object.assign(g.ghosts[0], { releaseAt: 0, out: true });
    for (let i = 0; i < 36; i++) {
      tick(shy);
      tick(chaser);
    }
    // Both run right towards Santa; the charging Shy has covered more ground (tile plus progress).
    const travelled = (g) => g.ghosts[0].x + g.ghosts[0].p;
    expect(travelled(shy)).toBeGreaterThan(travelled(chaser));
  });
});

describe('Shy trigger and newcomer release', () => {
  test('a Shy winds up when it sees Santa within SHY_RANGE', () => {
    const rows = ['##########', '#S......G#', '##########'];
    const g = createGame(rows, 3);
    Object.assign(g.ghosts[0], { personality: 'shy', releaseAt: 0, out: true });
    expect(g.ghosts[0].x - g.santa.x).toBe(SHY_RANGE);
    tick(g);
    expect(g.ghosts[0].shy.mode).toBe('windup');
  });

  test('round a corner the Shy only feels Santa within SHY_FEEL, not its whole range', () => {
    // A wall block between them: no line of sight. 4 tiles apart is too far to feel.
    const far = createGame(['#######', '#S....#', '#.###.#', '#....G#', '#######'], 3);
    Object.assign(far.ghosts[0], { personality: 'shy', releaseAt: 0, out: true });
    tick(far);
    expect(far.ghosts[0].shy.mode).toBe('idle');
    expect(ghostTarget(far, far.ghosts[0])).not.toEqual({ x: far.santa.x, y: far.santa.y });
    // 2 tiles apart through the wall at (2,1): within SHY_FEEL.
    const near = createGame(['#####', '#S#G#', '#...#', '#####'], 3);
    Object.assign(near.ghosts[0], { personality: 'shy', releaseAt: 0, out: true });
    expect(hasLineOfSight(near.rows, near.ghosts[0], near.santa)).toBe(false);
    expect(SHY_FEEL).toBeGreaterThanOrEqual(2);
    tick(near);
    expect(near.ghosts[0].shy.mode).toBe('windup');
  });

  test('the Shy does not see across the map through walls, even on high levels', () => {
    const g = createGame(MAZE, 8);
    const gh = Object.assign(g.ghosts[0], { personality: 'shy', x: 15, y: 23, out: true, releaseAt: 0 });
    const far = visionTiles(g, gh).filter((t) => Math.abs(t.x - gh.x) + Math.abs(t.y - gh.y) > SHY_RANGE);
    expect(far).toEqual([]);
  });

  test('a Shy far from Santa stays idle', () => {
    const rows = ['##############', '#S..........G#', '##############'];
    const g = createGame(rows, 3);
    Object.assign(g.ghosts[0], { personality: 'shy', releaseAt: 0, out: true });
    tick(g);
    expect(g.ghosts[0].shy.mode).toBe('idle');
  });

  test('the ghost a level introduces leaves the pen second, not last', () => {
    for (const level of [2, 3, 4]) {
      const [newcomer] = newlyIntroduced(level);
      const gh = createGame(MAZE, level).ghosts.find((x) => x.personality === newcomer);
      expect(gh.releaseAt).toBe(RELEASE_SECS);
    }
  });
});

describe('Ambusher target', () => {
  // Once it has seen Santa, it heads for the first tile on his likely escape route it reaches
  // before him, and goes straight for him when close. Otherwise it patrols its corner.
  const open = ['#########', '#.S.....#', '#.......#', '#########'];
  const ambAt = (x, y, corner) => ({
    x,
    y,
    personality: 'ambusher',
    corner,
    dir: 'up',
    out: true,
    eaten: false,
    releaseAt: 0,
  });

  test("the Ambusher reads Santa's queued turn and meets him in the corridor he turns into", () => {
    const corridor = Array(9).fill('##.######');
    const rows = ['#########', '#.S.....#', ...corridor, '#########'];
    const g = createGame(rows, 5);
    g.santa = { x: 2, y: 1, dir: 'right', next: 'down', p: 0 };
    const amb = ambAt(2, 10, { x: 0, y: 0 });
    g.ghosts = [amb];
    // He turns down the corridor; coming up at 75% of his speed it gets to (2,7) first.
    expect(ghostTarget(g, amb)).toEqual({ x: 2, y: 7 });
    g.santa.next = null; // straight on right instead: it cannot beat him there, so it aims at the end of his run
    expect(ghostTarget(g, amb).y).toBe(1);
  });

  test("the Ambusher's guess stops at the pen gate, which Santa cannot pass", () => {
    const g = createGame(['#######', '#S=...#', '#######'], 5);
    g.santa = { x: 1, y: 1, dir: 'right', next: null, p: 0 };
    const amb = ambAt(1, 1, { x: 0, y: 0 });
    g.ghosts = [amb];
    expect(ghostTarget(g, amb)).toEqual({ x: 1, y: 1 }); // the gate ends the path: no guess past it
  });

  test('with no ghost seeing Santa, the Ambusher patrols its corner', () => {
    const g = createGame(['##########', '#.#S.....#', '#........#', '##########'], 5);
    g.santa = { x: 3, y: 1, dir: 'right', next: null, p: 0 };
    const amb = ambAt(1, 1, { x: 8, y: 2 });
    g.ghosts = [amb];
    expect(ghostTarget(g, amb)).toEqual({ x: 8, y: 2 }); // wall at (2,1) blocks sight
  });

  test('another ghost seeing Santa is not enough: the Ambusher must have seen him itself', () => {
    const g = createGame(['##########', '#.#S.....#', '#........#', '##########'], 5);
    g.santa = { x: 3, y: 1, dir: 'right', next: null, p: 0 };
    const amb = ambAt(1, 1, { x: 8, y: 2 });
    const other = { ...ambAt(5, 1, { x: 8, y: 2 }), personality: 'chaser' };
    g.ghosts = [amb, other];
    expect(ghostTarget(g, amb)).toEqual({ x: 8, y: 2 }); // its corner
  });

  test('an Ambusher far from Santa still sets its trap when it sees him', () => {
    const g = createGame(['################', '#.............S#', '################'], 5);
    g.santa = { x: 14, y: 1, dir: 'left', next: null, p: 0 };
    const amb = ambAt(1, 1, { x: 5, y: 1 });
    g.ghosts = [amb];
    // Santa runs left at full speed, it comes right at 75%: they meet at (6,1).
    expect(ghostTarget(g, amb)).toEqual({ x: 6, y: 1 });
  });

  // A loop with a wall in the bottom row. Santa on the top row heads right, towards a chaser.
  const loop = ['###########', '#....S....#', '#.###.###.#', '#...#.....#', '###########'];
  const amb2 = (alert) => ({ ...ambAt(2, 3, { x: 10, y: 4 }), alert }); // walled off from the top row
  const chaserAt = (x, y, memory = null) => ({
    ...ambAt(x, y, { x: 10, y: 0 }),
    personality: 'chaser',
    memory,
  });

  test('once activated, it uses what another ghost sees and aims where Santa flees from the chaser', () => {
    const g = createGame(loop, 5);
    g.santa = { x: 5, y: 1, dir: 'right', next: null, p: 0 };
    const amb = amb2(1);
    g.ghosts = [amb, chaserAt(8, 1)];
    expect(hasLineOfSight(g.rows, amb, g.santa)).toBe(false); // it does not see him itself
    // Away from the chaser at (8,1), Santa turns back left along the top row: (4,1) (3,1) (2,1) (1,1).
    expect(ghostTarget(g, amb)).toEqual({ x: 1, y: 1 });
  });

  test('once activated, it uses a chaser memory of where Santa was when nobody sees him now', () => {
    const g = createGame(loop, 5);
    g.santa = { x: 7, y: 3, dir: 'up', next: null, p: 0 }; // really here, out of everyone's sight
    const amb = amb2(1);
    const chaser = chaserAt(1, 3, { x: 5, y: 1, t: 2, dir: 'left' }); // saw him at (5,1)
    g.ghosts = [amb, chaser];
    expect([amb, chaser].some((o) => hasLineOfSight(g.rows, o, g.santa))).toBe(false);
    // Away from the chaser at (1,3), he runs right and round the loop; it waits for him at (5,2).
    expect(ghostTarget(g, amb)).toEqual({ x: 5, y: 2 });
  });

  test('not activated, it ignores the other ghosts and patrols its corner', () => {
    const g = createGame(loop, 5);
    g.santa = { x: 5, y: 1, dir: 'right', next: null, p: 0 };
    const amb = amb2(0);
    g.ghosts = [amb, chaserAt(8, 1)];
    expect(ghostTarget(g, amb)).toEqual({ x: 10, y: 4 });
  });

  test('seeing Santa itself activates it for AMBUSH_ALERT_SECS; out of its sight the alert runs down', () => {
    const rows = ['##########', '#...#..S.#', '##########'];
    const g = createGame(rows, 5);
    const amb = ambAt(1, 1, { x: 9, y: 2 });
    g.ghosts = [amb];
    g.santa = { x: 3, y: 1, dir: 'up', next: null, p: 0 }; // in its sight; the wall above parks him
    tick(g);
    expect(amb.alert).toBe(AMBUSH_ALERT_SECS);
    Object.assign(amb, { x: 1, y: 1, p: 0, alert: STEP / 2 });
    g.santa = { x: 7, y: 1, dir: 'up', next: null, p: 0 }; // behind the wall at (4,1)
    tick(g);
    expect(amb.alert).toBe(0);
  });

  // A ring: Santa runs right along the top with a chaser behind him; the Ambusher is on the bottom.
  const ring = ['###########', '#..S......#', '#.#######.#', '#.#######.#', '#.........#', '###########'];
  const pincer = () => {
    const g = createGame(ring, 5);
    g.santa = { x: 3, y: 1, dir: 'right', next: null, p: 0 };
    const amb = { ...ambAt(8, 4, { x: 10, y: 5 }), alert: AMBUSH_ALERT_SECS, dir: 'left' };
    const chaser = { ...chaserAt(1, 1), corner: { x: 0, y: 0 } };
    g.ghosts = [amb, chaser];
    return { g, amb, chaser };
  };

  test('pincer: it cuts Santa off at the first tile on his escape route it can reach before him', () => {
    const { g, amb } = pincer();
    // Santa flees right from the chaser: (4,1)..(9,1), then down. The Ambusher reaches (9,1) first.
    expect(ghostTarget(g, amb)).toEqual({ x: 9, y: 1 });
  });

  test('pincer: close to Santa it stops scheming and goes straight for him', () => {
    const { g, amb } = pincer();
    Object.assign(amb, { x: 9, y: 3 });
    g.santa = { x: 8, y: 1, dir: 'right', next: null, p: 0 }; // 3 walking tiles away
    expect(ghostTarget(g, amb)).toEqual({ x: 8, y: 1 });
  });

  test('pincer in play: Santa running from the chaser meets the Ambusher head-on', () => {
    const { g, amb } = pincer();
    g.santa.next = 'down'; // he takes the corner and runs down the right side
    const seen = [];
    for (let i = 0; i < 180 && g.deaths === 0; i++) {
      tick(g);
      seen.push({ x: amb.x, y: amb.y });
    }
    expect(g.deaths).toBe(1);
    // It came up the right side to meet him, never round the far left of the ring.
    expect(seen.every((p) => p.x >= 8)).toBe(true);
  });

  test('it routes round walls by walking distance instead of walking into a dead end', () => {
    // The target (7,1) is straight above a dead-end pocket; the real way round is via the left.
    const rows = ['#########', '#......S#', '#.#####.#', '#.#...#.#', '#.#.#.###', '#...#...#', '#########'];
    const g = createGame(rows, 5);
    const amb = { ...ambAt(5, 4, { x: 0, y: 0 }), alert: AMBUSH_ALERT_SECS, dir: 'up' };
    g.ghosts = [amb];
    g.santa = { x: 7, y: 1, dir: 'up', next: null, p: 0 }; // parked against the wall
    for (let i = 0; i < 600 && g.deaths === 0; i++) tick(g);
    expect(g.deaths).toBe(1);
  });

  test('once activated, it stays on the hunt as long as any other ghost still sees Santa', () => {
    const g = createGame(loop, 5);
    g.santa = { x: 5, y: 1, dir: 'up', next: null, p: 0 }; // parked against the wall
    const amb = amb2(STEP / 2); // about to run out, and walled off from Santa
    const chaser = chaserAt(8, 1); // sees him along the top row
    g.ghosts = [amb, chaser];
    g.effects.freeze = 1; // nobody moves, so sight stays as set up
    tick(g);
    expect(amb.alert).toBe(AMBUSH_ALERT_SECS);
    chaser.x = 8;
    chaser.y = 3; // now nobody sees him: the alert runs down again
    tick(g);
    expect(amb.alert).toBeCloseTo(AMBUSH_ALERT_SECS - STEP);
  });

  test('another ghost seeing Santa does not wake a passive Ambusher', () => {
    const g = createGame(loop, 5);
    g.santa = { x: 5, y: 1, dir: 'up', next: null, p: 0 };
    const amb = amb2(0);
    g.ghosts = [amb, chaserAt(8, 1)];
    g.effects.freeze = 1;
    tick(g);
    expect(amb.alert).toBe(0);
  });

  test('the overlay shows an activated, ambushing Ambusher as locked on, and a passive one as not', () => {
    const g = createGame(loop, 5);
    g.santa = { x: 5, y: 1, dir: 'right', next: null, p: 0 };
    const amb = amb2(1);
    g.ghosts = [amb, chaserAt(8, 1)];
    expect(visionState(g, amb).locked).toBe(true);
    amb.alert = 0;
    expect(visionState(g, amb).locked).toBe(false);
  });
});

describe('new personality intro', () => {
  // A board with one cookie left, under Santa, on level 2: eating it starts level 3.
  const oneCookie = ['#####', '#S.##', '#####'];

  const clear = (g) => {
    for (let i = 0; i < 600 && g.level === 2; i++) tick(g);
    return g;
  };

  test('a level that adds a personality reports it on the level it joins', () => {
    const g = createGame(oneCookie, 2);
    g.level = 2;
    clear(g);
    expect(g.level).toBe(3);
    expect(g.joined).toEqual(['shy']);
  });

  test('the intro is reported once: it clears when the new board starts playing', () => {
    const g = createGame(oneCookie, 2);
    g.level = 2;
    clear(g);
    for (let i = 0; i < 400 && g.status !== 'playing'; i++) tick(g);
    for (let i = 0; i < 5; i++) tick(g);
    expect(g.joined).toEqual([]);
  });

  test('the first board introduces the chaser, so the level 1 card shows', () => {
    const g = createGame();
    expect(g.joined).toEqual(['chaser']);
  });

  test('a level that adds no personality reports none', () => {
    // Level 5 is past the last introduction (the Ambusher joins on level 4).
    const g = createGame(oneCookie, 5);
    expect(g.joined).toEqual([]);
  });
});

describe('boosted flag for the Sprinter streaks', () => {
  test('a Sprinter is marked boosted on the tick it runs faster than Santa', () => {
    const rows = ['##########', '#.#S.....#', '#.########', '#........#', '##########'];
    const g = createGame(rows, 3);
    g.santa = { ...g.santa, x: 3, y: 1 };
    g.ghosts = [
      { ...g.ghosts[0], x: 1, y: 1, p: 0, dir: 'right', personality: 'sprinter', out: true, releaseAt: 0 },
    ];
    tick(g);
    expect(g.ghosts[0].boosted).toBe(true);
  });

  test('a chaser is never marked boosted', () => {
    const g = createGame(['#.S..#', '#....#'], 3);
    tick(g);
    expect(g.ghosts.every((gh) => !gh.boosted)).toBe(true);
  });
});

describe('fixes from playtest', () => {
  test('a Shy in retreat targets its corner, not Santa', () => {
    const g = createGame(['#########', '#.S.....#', '#.......#', '#########'], 4);
    g.santa = { x: 2, y: 1, dir: 'right', next: null, p: 0 };
    const shy = {
      x: 6,
      y: 2,
      personality: 'shy',
      corner: { x: 7, y: 1 },
      dir: 'left',
      shy: { mode: 'retreat', t: 0 },
    };
    expect(ghostTarget(g, shy)).toEqual({ x: 7, y: 1 });
  });

  test('a Shy in charge targets Santa', () => {
    const g = createGame(['#########', '#.S.....#', '#.......#', '#########'], 4);
    const shy = {
      x: 6,
      y: 2,
      personality: 'shy',
      corner: { x: 7, y: 1 },
      dir: 'left',
      shy: { mode: 'charge', t: 0 },
    };
    expect(ghostTarget(g, shy)).toEqual({ x: 2, y: 1 });
  });

  test('ghosts do not use the vertical wrap: a ghost on the bottom edge cannot step up through the top', () => {
    const rows = ['#.#', '#S#', '#.#'];
    const g = createGame(rows, 1);
    const ghost = { x: 1, y: 0, dir: 'up', personality: 'chaser' };
    // Santa wraps up through the top; a ghost must not.
    expect(stepIntoFor(g, { x: 1, y: 0, personality: 'santa' }, 'up')).toEqual({ x: 1, y: 2 });
    expect(stepIntoFor(g, ghost, 'up')).toBeNull();
  });

  test('Santa still wraps through the left-right tunnel', () => {
    const rows = ['###', 'S..', '###'];
    const g = createGame(rows, 1);
    expect(stepIntoFor(g, { x: 0, y: 1, personality: 'santa' }, 'left')).toEqual({ x: 2, y: 1 });
  });
});

describe('ghost tunnels and eyes', () => {
  test('a ghost never takes the side tunnel, even while chasing', () => {
    const g = createGame(['#####', '..S..', '#####'], 1);
    const ghost = { x: 0, y: 1, personality: 'chaser' };
    expect(stepIntoFor(g, ghost, 'left')).toBeNull();
    expect(stepIntoFor(g, { ...ghost, personality: 'shy' }, 'left')).toBeNull();
  });

  test('patrolling ghosts never cross an edge in either orientation', () => {
    for (const rows of [MAZE, transpose(MAZE)]) {
      const g = createGame(rows, 1);
      rows.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if (c === '#') return;
          for (const d of ['up', 'down', 'left', 'right']) {
            const n = stepIntoFor(g, { x, y, personality: 'chaser' }, d);
            if (n) expect(Math.abs(n.x - x) + Math.abs(n.y - y)).toBe(1);
          }
        }),
      );
    }
  });

  test('an eaten ghost (eyes) reaches its home from every open tile, in both orientations', () => {
    for (const rows of [MAZE, transpose(MAZE)]) {
      const probe = createGame(rows, 1);
      const home = probe.ghosts[0].home;
      rows.forEach((row, y) =>
        [...row].forEach((c, x) => {
          if ('#=-'.includes(c)) return;
          const g = createGame(rows, 1);
          const gh = g.ghosts[0];
          g.ghosts = [gh];
          g.santa.x = -99; // keep Santa out of the eyes' way
          Object.assign(gh, {
            x,
            y,
            p: 0,
            dir: 'up',
            eaten: true,
            out: true,
            frightened: false,
            releaseAt: 0,
          });
          for (let t = 0; t < 60 / STEP && gh.eaten; t++) tick(g, STEP);
          expect({ x, y, eaten: gh.eaten }).toEqual({ x, y, eaten: false });
        }),
      );
    }
  });
});

describe('Santa wraps through tunnels without a personality tag', () => {
  test('Santa wraps through the side tunnel when the mover is his plain state object', () => {
    const g = createGame(['####', '.S..', '####'], 1);
    expect(stepIntoFor(g, { x: 0, y: 1, dir: 'left' }, 'left')).toEqual({ x: 3, y: 1 });
  });
});

describe('waypoint: tap to set a route', () => {
  const rows = ['#######', '#S....#', '#.###.#', '#.....#', '#######'];

  test('the route from Santa to a tap follows the shortest open path', () => {
    const g = createGame(rows, 1);
    // from (1,1) to (5,3): right along the top, down the right column, then left along the bottom
    const route = routeTo(g, { x: 5, y: 3 });
    expect(route[route.length - 1]).toEqual({ x: 5, y: 3 });
    expect(route.length).toBe(6);
  });

  test('a tap on a wall or the pen, or an unreachable tile, gives no route', () => {
    const g = createGame(rows, 1);
    expect(routeTo(g, { x: 0, y: 0 })).toBeNull(); // wall
    expect(routeTo(g, { x: 2, y: 2 })).toBeNull(); // wall inside the room
  });

  test('ghosts do not change the route', () => {
    const g = createGame(rows, 1);
    const before = routeTo(g, { x: 5, y: 3 });
    g.ghosts = [{ x: 3, y: 1, personality: 'chaser', eaten: false, frightened: false, out: true }];
    expect(routeTo(g, { x: 5, y: 3 })).toEqual(before);
  });

  test('a waypoint steers Santa along its route, one queued turn at a time', () => {
    const g = createGame(rows, 1);
    setWaypoint(g, { x: 5, y: 3 });
    for (let i = 0; i < 60 * 3; i++) tick(g, STEP);
    expect(g.santa.x === 5 && g.santa.y === 3).toBe(true);
  });

  test('a swipe clears the waypoint for good', () => {
    const g = createGame(rows, 1);
    setWaypoint(g, { x: 5, y: 3 });
    clearWaypoint(g);
    expect(g.waypoint).toBeNull();
    for (let i = 0; i < 60 * 3; i++) tick(g, STEP);
    expect(g.santa.x === 5 && g.santa.y === 3).toBe(false);
  });
});

describe('waypoint through a tunnel', () => {
  test('a tap across the side tunnel routes Santa out the left edge and in on the right', () => {
    // Row 1 is open at both ends. Santa at x=1 to x=4: 2 steps via the left edge, 3 the way round the wall.
    const g = createGame(['#####', '.S...', '#####'], 1);
    expect(routeTo(g, { x: 4, y: 1 })).toEqual([
      { x: 0, y: 1 },
      { x: 4, y: 1 },
    ]);
    setWaypoint(g, { x: 4, y: 1 });
    let arrived = false;
    for (let i = 0; i < 60 * 2 && !arrived; i++) {
      tick(g, STEP);
      arrived = g.santa.x === 4 && g.santa.y === 1;
    }
    expect(arrived).toBe(true);
  });
});
