// Pac-Santa rules: pure state, no rendering. The view in pac_santa.js draws this state.

// '#' wall, '.' cookie, 'o' candy cane, ' ' empty, 'G' ghost start, 'S' Santa start,
// '-' ghost pen, '=' pen gate (ghosts only), 'B' bonus spot. Hand-made, mirrored left to right.
export const MAZE = [
  '###############################',
  '#......#.......#.......#......#',
  '#.####.#.#####.#.#####.#.####.#',
  '#o####.#.#####.#.#####.#.####o#',
  '#.............................#',
  '#.####.#.######.######.#.####.#',
  '#.####.#.######.######.#.####.#',
  '#......#...............#......#',
  '###.####.#####.#.#####.####.###',
  '###.####.#####.#.#####.####.###',
  '#......#.......#.......#......#',
  '#.####.#.#####...#####.#.####.#',
  '#.####.#.#####.#.#####.#.####.#',
  '#......#.......#.......#......#',
  '######.###.#########.###.######',
  '######.###.....G.....###.######',
  '######.###.####=####.###.######',
  '######.###.#-------#.###.######',
  '...........#-G-G-G-#...........',
  '######.###.#-------#.###.######',
  '######.###.#########.###.######',
  '######.###.....B.....###.######',
  '######.###.#########.###.######',
  '#.............................#',
  '#.####.#####.#####.#####.####.#',
  '#.####.#####.#####.#####.####.#',
  '#o..##.........S.........##..o#',
  '###.##.##.###########.##.##.###',
  '###.##.##.###########.##.##.###',
  '#......##......#......##......#',
  '#.####.##.####.#.####.##.####.#',
  '#.####.##.####.#.####.##.####.#',
  '#.............................#',
  '#.##########.#####.##########.#',
  '#.##########.#####.##########.#',
  '#.............................#',
  '###############################',
];

const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };
export const COOKIE = 10;
export const CANDY = 50;
export const GHOST_CHAIN = [200, 400, 800, 1600]; // per ghost eaten on one candy cane
export const FRIGHT_TICKS = 150;
export const MAX_LIVES = 3;
export const EXTRA_LIFE_AT = 10000;
export const POWERUP_EVERY = 60; // cookies eaten between powerups
export const POWERUP_KINDS = ['shield', 'freeze', 'ghost']; // handed out in this order
export const POWERUP_TTL = 80; // ticks a powerup waits on the bonus spot
export const EFFECT_TICKS = 60; // ticks a picked-up powerup lasts

// Loot cards, shown the first time a kind is picked up in a run. Same voice as Snake's cards;
// the shield and the ghost are the same items as in Snake (same name, same opening line).
export const POWERUP_CARDS = {
  shield: {
    name: 'Frostildstedets skjold',
    flavor:
      'Smedet af Nordpolens sidste varme glød. Det husker hver eneste mur, det har mødt. Murene her er ikke dets problem. Det har fundet et nyt nag: ting med tænder.',
    effect:
      'Tager ét slag for dig og sender monstret hjem til buret i skam. Holder i 9 sekunder eller ét slag, hvad der end kommer først.',
  },
  freeze: {
    name: 'Snebold med urimelig selvtillid',
    flavor: 'Pakket så hårdt, at den juridisk set er en sten. Monstrene har set den. Monstrene er bekymrede.',
    effect:
      'Alle monstre fryser fast i 9 sekunder. De kan ikke spises, og løber du ind i et, er det stadig dit problem.',
  },
  ghost: {
    name: 'Misteltenens spøgelse',
    flavor:
      'En træt nisses spøgelse, bundet til en kvist. Labyrinten er fuld af dets slags. De er ikke dine venner, men de tror, du er en af dem.',
    effect:
      'I 9 sekunder er du et spøgelse. Monstrene overser dig og går hjem til deres hjørner, og du glider lige igennem dem. Mure er stadig mure. Det er en anden kvist.',
  },
};

export const RELEASE_TICKS = 40; // ghost i leaves the pen after i * RELEASE_TICKS
// Tiles per tick; Santa moves 1. Binary-exact fractions keep the step pattern stable.
export const GHOST_SPEED = 0.75;
export const FRIGHT_SPEED = 0.5;
export const SIGHT = 8; // a ghost chases Santa within this many tiles (Manhattan), else patrols its corner
export const DEATH_TICKS = 12; // Santa's death animation
export const READY_TICKS = 14; // pause on the reset board before play resumes

export function createGame(rows = MAZE) {
  const maze = rows.map((row) => row.split(''));
  let santa = null;
  let start = null;
  const ghosts = [];
  const pen = new Set();
  let gate = null;
  let bonus = null;
  maze.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c === 'S') {
        santa = { x, y, dir: null, next: null };
        start = { x, y };
        row[x] = ' ';
      }
      if (c === 'G') {
        ghosts.push({ x, y, dir: 'up', home: { x, y }, frightened: false, eaten: false });
        row[x] = ' ';
      }
      // A 'G' outside the pen (next to no '-') is a ghost that starts out, like Blinky.
      const inPen =
        c === '-' || (c === 'G' && [-1, 1].some((d) => rows[y][x + d] === '-' || rows[y + d]?.[x] === '-'));
      if (inPen) pen.add(`${x},${y}`);
      if (c === '=') gate = { x, y };
      if (c === 'B') bonus = { x, y };
      if (c === '-' || c === 'B') row[x] = ' ';
    }),
  );
  // Start facing the first open way, so a transposed maze also starts moving.
  const startDir = ['left', 'right', 'up', 'down'].find((d) => {
    const [dx, dy] = DIRS[d];
    return !'#='.includes(maze[santa.y + dy]?.[santa.x + dx] ?? '#');
  });
  santa.dir = startDir;
  const w = maze[0].length - 1;
  const h = maze.length - 1;
  const corners = [
    { x: w, y: 0 },
    { x: 0, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ];
  ghosts.forEach((gh, i) => {
    gh.releaseAt = i * RELEASE_TICKS;
    gh.corner = corners[i % corners.length];
    gh.move = 0;
    gh.out = !gate || !pen.has(`${gh.x},${gh.y}`); // without a gate (small test mazes) ghosts start out
  });
  return {
    rows,
    maze,
    santa,
    start,
    startDir,
    ghosts,
    pen,
    gate,
    bonus: bonus ?? start,
    score: 0,
    lives: MAX_LIVES,
    frightened: 0,
    chain: 0,
    status: 'playing', // 'dying' and 'ready' are pauses after a lost life; 'over' ends the run
    pause: 0,
    age: 0,
    level: 1,
    deaths: 0,
    died: false, // lost a life on this level
    flawless: [], // levels cleared without losing a life
    extraLife: false,
    cookies: 0,
    powerups: 0,
    powerup: null, // { kind, x, y, ttl } waiting on the bonus spot
    effects: { shield: 0, freeze: 0, ghost: 0 },
    pickedUp: null, // powerup kind picked up this tick, for the view's loot card
  };
}

const at = (g, x, y) => g.maze[y]?.[x] ?? '#';
// The gate lets ghosts leave the pen, and lets eaten ghosts back in. Nobody else.
const passable = (g, x, y, who) =>
  at(g, x, y) !== '#' && (at(g, x, y) !== '=' || (who !== g.santa && (!who.out || who.eaten)));

// Tunnels wrap on both axes, so a transposed maze plays the same either way.
function wrap(g, x, y) {
  const w = g.maze[0].length;
  const h = g.maze.length;
  if (x < 0) return { x: w - 1, y };
  if (x >= w) return { x: 0, y };
  if (y < 0) return { x, y: h - 1 };
  if (y >= h) return { x, y: 0 };
  return { x, y };
}

// Queue the next turn; it is applied at the next tile centre where the path is open.
export function queueTurn(g, dir) {
  if (DIRS[dir]) g.santa.next = dir;
}

function stepInto(g, pos, dir) {
  const [dx, dy] = DIRS[dir];
  const n = wrap(g, pos.x + dx, pos.y + dy);
  return passable(g, n.x, n.y, pos) ? n : null;
}

function moveSanta(g) {
  const s = g.santa;
  if (s.next && stepInto(g, s, s.next)) {
    s.dir = s.next;
    s.next = null;
  }
  const n = stepInto(g, s, s.dir);
  if (n) {
    s.x = n.x;
    s.y = n.y;
  }
}

// Ghosts pick the open exit closest to their target (squared distance), never reversing
// unless at a dead end. Frightened ghosts pick the farthest exit.
function moveGhost(g, gh, target) {
  const options = Object.keys(DIRS).filter((d) => d !== OPPOSITE[gh.dir] && stepInto(g, gh, d));
  const pool = options.length ? options : [OPPOSITE[gh.dir]];
  const dist = (d) => {
    const n = stepInto(g, gh, d) ?? gh;
    const dx = n.x - target.x;
    const dy = n.y - target.y;
    return dx * dx + dy * dy;
  };
  let best = pool[0];
  for (const d of pool) {
    const better = gh.frightened ? dist(d) > dist(best) : dist(d) < dist(best);
    if (better) best = d;
  }
  gh.dir = best;
  const n = stepInto(g, gh, best);
  if (n) {
    gh.x = n.x;
    gh.y = n.y;
  }
}

export function ghostTarget(g, gh) {
  if (gh.eaten) return gh.home;
  if (!gh.out) return g.gate;
  if (gh.frightened) return gh;
  const s = g.santa;
  const sees = !g.effects.ghost && Math.abs(gh.x - s.x) + Math.abs(gh.y - s.y) <= SIGHT;
  return sees || !gh.corner ? { x: s.x, y: s.y } : gh.corner;
}

export function applyPowerup(g, kind) {
  g.effects[kind] = EFFECT_TICKS;
}

function eatAt(g) {
  const s = g.santa;
  const c = at(g, s.x, s.y);
  const p = g.powerup;
  if (p && p.x === s.x && p.y === s.y) {
    applyPowerup(g, p.kind);
    g.pickedUp = p.kind;
    g.powerup = null;
  }
  if (c === '.') {
    g.score += COOKIE;
    g.maze[s.y][s.x] = ' ';
    g.cookies += 1;
    if (g.cookies % POWERUP_EVERY === 0 && !g.powerup) {
      const kind = POWERUP_KINDS[g.powerups % POWERUP_KINDS.length];
      g.powerups += 1;
      g.powerup = { kind, x: g.bonus.x, y: g.bonus.y, ttl: POWERUP_TTL };
    }
  } else if (c === 'o') {
    g.score += CANDY;
    g.maze[s.y][s.x] = ' ';
    g.frightened = FRIGHT_TICKS;
    g.chain = 0;
    g.ghosts.forEach((gh) => {
      if (!gh.eaten) gh.frightened = true;
    });
  }
}

function collideGhosts(g) {
  const s = g.santa;
  for (const gh of g.ghosts) {
    if (gh.x !== s.x || gh.y !== s.y) continue;
    if (gh.frightened && !gh.eaten) {
      gh.eaten = true;
      gh.frightened = false;
      g.score += GHOST_CHAIN[Math.min(g.chain, GHOST_CHAIN.length - 1)];
      g.chain += 1;
    } else if (g.effects.ghost > 0) {
      continue; // in ghost form Santa passes through the monsters
    } else if (!gh.eaten && g.effects.shield > 0) {
      g.effects.shield = 0; // the frost shield takes one hit and sends the ghost home
      gh.eaten = true;
    } else if (!gh.eaten) {
      g.lives -= 1;
      g.deaths += 1;
      g.died = true;
      g.status = 'dying'; // the board resets when the animation is over
      g.pause = DEATH_TICKS;
      return;
    }
  }
}

// Santa and the ghosts back to their starts, ghosts exactly as on a new board.
function resetPositions(g) {
  g.santa = { x: g.start.x, y: g.start.y, dir: g.startDir, next: null };
  g.ghosts = createGame(g.rows).ghosts;
  g.age = 0; // pen release delays start over
  g.frightened = 0;
  g.powerup = null;
  g.effects = { shield: 0, freeze: 0, ghost: 0 };
}

// Same maze again, full of cookies. Score and lives carry over.
function nextLevel(g) {
  if (!g.died) g.flawless.push(g.level);
  const fresh = createGame(g.rows);
  g.maze = fresh.maze;
  g.level += 1;
  g.died = false;
  resetPositions(g);
  g.status = 'ready'; // a breather on the new board before play resumes
  g.pause = READY_TICKS;
}

// One fixed step. Santa and ghosts move on the same tick.
export function tick(g) {
  if (g.status === 'dying') {
    if (--g.pause > 0) return g;
    resetPositions(g);
    g.status = g.lives > 0 ? 'ready' : 'over';
    g.pause = READY_TICKS;
    return g;
  }
  if (g.status === 'ready') {
    if (--g.pause <= 0) g.status = 'playing';
    return g;
  }
  if (g.status !== 'playing') return g;
  g.pickedUp = null;
  for (const k of Object.keys(g.effects)) if (g.effects[k] > 0) g.effects[k] -= 1;
  const startLevel = g.level;
  const startDeaths = g.deaths;
  moveSanta(g);
  eatAt(g);
  collideGhosts(g);
  if (g.status !== 'playing') return g;
  if (!g.extraLife && g.score >= EXTRA_LIFE_AT) {
    g.extraLife = true;
    g.lives += 1;
  }
  if (!g.maze.some((r) => r.includes('.') || r.includes('o'))) {
    nextLevel(g);
    return g;
  }
  if (g.deaths !== startDeaths || g.level !== startLevel) return g;
  if (g.powerup && --g.powerup.ttl <= 0) g.powerup = null;
  if (g.frightened > 0) {
    g.frightened -= 1;
    if (g.frightened === 0) g.ghosts.forEach((gh) => (gh.frightened = false));
  }
  g.age += 1;
  g.ghosts.forEach((gh) => {
    if (gh.eaten && gh.x === gh.home.x && gh.y === gh.home.y) {
      gh.eaten = false;
      gh.out = false;
    }
    if (g.age < gh.releaseAt || g.effects.freeze > 0) return;
    gh.move = (gh.move ?? 0) + (gh.eaten ? 1 : gh.frightened ? FRIGHT_SPEED : GHOST_SPEED);
    if (gh.move < 1) return;
    gh.move -= 1;
    moveGhost(g, gh, ghostTarget(g, gh));
    if (!gh.out && at(g, gh.x, gh.y) !== '=' && !g.pen.has(`${gh.x},${gh.y}`)) gh.out = true;
  });
  collideGhosts(g);
  return g;
}
