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
export const MAX_LIVES = 3;
export const EXTRA_LIFE_AT = 10000;
export const POWERUP_EVERY = 60; // cookies eaten between powerups
export const POWERUP_KINDS = ['shield', 'freeze', 'ghost']; // handed out in this order
export const POWERUP_TTL = 12; // seconds a powerup waits on the bonus spot
export const EFFECT_SECS = 9; // seconds a picked-up powerup lasts

// Loot cards, shown the first time a kind is picked up in a run. Same voice as Snake's cards;
// the shield and the ghost are the same items as in Snake (same name, same opening line).
export const POWERUP_CARDS = {
  shield: {
    name: 'Frostildstedets skjold',
    flavor:
      'Smedet af Nordpolens sidste varme glød. Det husker hver eneste mur, det har mødt. Murene her er ikke dets problem. Det har fundet et nyt nag: ting med tænder.',
    effect:
      'Tager ét slag for dig og sender monstret hjem til buret i skam. Skjolde stables, og de holder, til de er brugt.',
  },
  freeze: {
    name: 'Snebold med urimelig selvtillid',
    flavor: 'Pakket så hårdt, at den juridisk set er en sten. Monstrene har set den. Monstrene er bekymrede.',
    effect:
      'Alle monstre fryser fast i {s} sekunder. De kan ikke spises, og løber du ind i et, er det stadig dit problem.',
  },
  ghost: {
    name: 'Misteltenens spøgelse',
    flavor:
      'En træt nisses spøgelse, bundet til en kvist. Labyrinten er fuld af dets slags. De er ikke dine venner, men de tror, du er en af dem.',
    effect:
      'I {s} sekunder er du et spøgelse. Monstrene overser dig og går hjem til deres hjørner, og du glider lige igennem dem. Mure er stadig mure. Det er en anden kvist.',
  },
};

// Time is in seconds and speed in tiles per second, so changing the step rate changes neither.
export const STEP = 1 / 60; // one fixed logic step; the view runs as many as real time needs
export const RELEASE_SECS = 6; // ghost i leaves the pen after i * RELEASE_SECS
export const SANTA_SPEED = 1000 / 150; // one tile per 150 ms
export const GHOST_SPEED = 0.75 * SANTA_SPEED;
export const FRIGHT_SPEED = 0.5 * SANTA_SPEED;
export const EYES_SPEED = SANTA_SPEED; // an eaten ghost on its way home
export const PILE_COUNT = 6; // snow piles scattered on open floor per level
export const FLAKE_REACH_Z = 2; // a flake freezes a ghost only while it is this low (tiles above the floor)
export const FLAKE_HIT_TILES = 3; // wide hit box: a flake this close (floor distance) catches a ghost
export const FLAKE_FREEZE_SECS = 3; // how long a flake-frozen ghost stands still
export const WHIRL_SECS = 3.5; // how long whirled snow hangs in the air before it is gone
export const SIGHT = 8; // a ghost chases Santa within this many tiles (Manhattan), else patrols its corner

// Difficulty per level, like the arcade: faster ghosts, shorter scares and powerups,
// a little wider sight, an earlier Elroy and rarer powerups. Most of it caps out by level 5.
// From level 6 the hard mode starts: ghosts run at Santa's speed and see much farther.
export function levelParams(level) {
  const t = Math.min(level - 1, 4) / 4; // 0 on level 1, 1 from level 5
  const hard = level >= 6;
  return {
    ghostSpeed: hard ? SANTA_SPEED : (0.75 + 0.15 * t) * SANTA_SPEED, // A: 90% by level 5, then his speed
    frightSecs: 7 - 3 * t, // B: floors at 4 s, so the last-2-s blink is not the whole scare
    effectSecs: EFFECT_SECS - 4 * t, // B
    sight: hard ? Math.min(16 + 2 * (level - 6), 24) : SIGHT + level - 1, // C: 12 on level 5, then 16 up to 24
    elroyAt: Math.min(20 + 5 * (level - 1), 40), // D: presents left when the first ghost turns Elroy
    powerupEvery: Math.min(POWERUP_EVERY + 6 * (level - 1), 90), // E
  };
}

// Straight-line sight between two tiles: every tile on the line (Bresenham) must be open.
// Walls and the pen gate block it; the rows are the maze as strings. A diagonal step also needs
// both tiles beside it open, so sight never slips past the corner of a wall.
const blocks = (rows, x, y) => '#='.includes(rows[y]?.[x] ?? '#');
export function hasLineOfSight(rows, a, b) {
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - x);
  const dy = -Math.abs(b.y - y);
  const sx = x < b.x ? 1 : -1;
  const sy = y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    if (x === b.x && y === b.y) return true;
    const e2 = 2 * err;
    const stepX = e2 >= dy;
    const stepY = e2 <= dx;
    if (stepX) {
      err += dy;
      x += sx;
    }
    if (stepY) {
      err += dx;
      y += sy;
    }
    if (stepX && stepY && (blocks(rows, x - sx, y) || blocks(rows, x, y - sy))) return false;
    if (x === b.x && y === b.y) return true;
    if (blocks(rows, x, y)) return false;
  }
}

// Sprinter: always a bit faster than Santa, everywhere. He cannot outrun it, only outsmart it.
export const SPRINTER_MULT = 1.1;
export const sprinterSpeed = () => SPRINTER_MULT * SANTA_SPEED;

// Shy: when it senses Santa it stops and shows its "!" (the wind-up), then charges at twice
// ghost speed for a short burst (a few tiles), then backs off to its corner. Back in idle it waits to sense him again.
export const SHY_WINDUP_SECS = 0.6;
export const SHY_CHARGE_MULT = 2;
export const SHY_CHARGE_SECS = 0.5; // about SHY_RANGE tiles at double speed: a burst, not a chase
export const SHY_RETREAT_SECS = 3;
export const SHY_RANGE = 7; // the Shy sees Santa this close (Manhattan) with a clear line
export const SHY_FEEL = 3; // and feels him this close even through a wall, so it still charges round tight corners
const SHY_NEXT = {
  windup: ['charge', SHY_WINDUP_SECS],
  charge: ['retreat', SHY_CHARGE_SECS],
  retreat: ['idle', SHY_RETREAT_SECS],
};
const SHY_SPEED = { idle: 1, windup: 0, charge: SHY_CHARGE_MULT, retreat: 1 };
// One step of the Shy cycle. `state` is null on the first step. Returns { mode, t, speed }.
export function shyStep(state, { seesSanta, dt }) {
  let mode = state?.mode ?? 'idle';
  let t = (state?.t ?? 0) + dt;
  if (mode === 'idle') {
    if (seesSanta) [mode, t] = ['windup', 0];
  } else if (t >= SHY_NEXT[mode][1]) [mode, t] = [SHY_NEXT[mode][0], 0];
  return { mode, t, speed: SHY_SPEED[mode] };
}

// The roster: which personality each of the four ghost slots plays on a level. Chasers chase
// within sight and otherwise patrol their corner. New personalities take a chaser's slot.
const ROSTER_JOINS = [
  { level: 1, personality: 'chaser' },
  { level: 2, personality: 'sprinter' },
  { level: 3, personality: 'shy' },
  { level: 4, personality: 'ambusher' },
];
// Personalities introduced by a level, in the order they join (one new ghost per level).
export const introducedAt = (level) => ROSTER_JOINS.filter((j) => level >= j.level).map((j) => j.personality);
// What a level introduces: the personalities new since the level before. Level 1 introduces the chaser.
export const newlyIntroduced = (level) => {
  const before = new Set(introducedAt(level - 1));
  return introducedAt(level).filter((p) => !before.has(p));
};
// The four ghost slots on a level: introduced personalities in order, and any open slot is a chaser.
export const personalitiesAt = (level) => {
  const joined = introducedAt(level);
  const slots = [...joined];
  while (slots.length < 4) slots.unshift('chaser');
  return slots.slice(-4);
};

// Elroy is 10% faster than the other ghosts, but never outruns Santa: only the Sprinter does.
// Up to level 5 he stays a step slower (95%); from level 6, when every ghost matches Santa, so does he.
export const elroySpeed = (level) => {
  const speed = levelParams(level).ghostSpeed;
  return Math.min(speed * 1.1, Math.max(speed, 0.95 * SANTA_SPEED));
};

const presentsLeft = (g) => g.maze.reduce((n, r) => n + r.filter((c) => c === '.' || c === 'o').length, 0);
const isElroy = (g, gh) => gh === g.ghosts[0] && presentsLeft(g) < levelParams(g.level).elroyAt;
export const DEATH_SECS = 1.8; // Santa's death animation
export const READY_SECS = 2.1; // pause on the reset board before play resumes
const HIT = 0.5; // Santa and a ghost touch when their centres are closer than this (tiles)

// Piles go on open floor Santa can walk to from his start (not inside the ghost pen),
// spread evenly over that area. Deterministic, so a given maze always gets the same piles.
function pickPiles(maze, santa, ghosts, bonus) {
  const reach = reachable(maze, santa);
  const open = [];
  maze.forEach((row, y) =>
    row.forEach((c, x) => {
      const isStart = santa.x === x && santa.y === y;
      const isBonus = bonus && bonus.x === x && bonus.y === y;
      if (c === '.' && reach.has(`${x},${y}`) && !isStart && !isBonus) open.push({ x, y });
    }),
  );
  const piles = [];
  if (!open.length) return piles;
  // Farthest-point sampling: each new pile goes where it is farthest from the piles so far.
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  piles.push(open[0]);
  while (piles.length < Math.min(PILE_COUNT, open.length)) {
    let best = null;
    let bestD = -1;
    for (const t of open) {
      const d = Math.min(...piles.map((p) => d2(t, p)));
      if (d > bestD) {
        bestD = d;
        best = t;
      }
    }
    piles.push(best);
  }
  return piles;
}

// Tiles reachable from `from` without passing a wall or the pen gate, tunnels included.
function reachable(maze, from) {
  const h = maze.length;
  const w = maze[0].length;
  const seen = new Set([`${from.x},${from.y}`]);
  const queue = [from];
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
      if ('#='.includes(maze[ny][nx]) || seen.has(`${nx},${ny}`)) continue;
      seen.add(`${nx},${ny}`);
      queue.push({ x: nx, y: ny });
    }
  }
  return seen;
}

export function createGame(rows = MAZE, level = 1) {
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
        santa = { x, y, dir: null, next: null, p: 0 };
        start = { x, y };
        row[x] = ' ';
      }
      if (c === 'G') {
        ghosts.push({
          x,
          y,
          p: 0,
          dir: 'up',
          home: { x, y },
          frightened: false,
          eaten: false,
          frozen: 0,
          personality: 'chaser',
        });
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
  // The level's newcomer leaves the pen second (swapping with slot 1), so it shows up early.
  const newcomer = personalitiesAt(level).lastIndexOf(newlyIntroduced(level)[0]);
  const releaseRank = (i) => (newcomer > 1 && i === newcomer ? 1 : newcomer > 1 && i === 1 ? newcomer : i);
  ghosts.forEach((gh, i) => {
    gh.releaseAt = releaseRank(i) * RELEASE_SECS;
    gh.corner = corners[i % corners.length];
    gh.personality = personalitiesAt(level)[i];
    gh.out = !gate || !pen.has(`${gh.x},${gh.y}`); // without a gate (small test mazes) ghosts start out
  });
  const piles = pickPiles(maze, santa, ghosts, bonus);
  return {
    rows,
    maze,
    piles,
    whirl: [], // snow thrown up by a pile: { x, y, vy, age, life }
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
    age: 0, // seconds of play since the board was (re)set
    level: 1,
    deaths: 0,
    died: false, // lost a life on this level
    flawless: [], // levels cleared without losing a life
    extraLife: false,
    cookies: 0,
    powerups: 0,
    powerup: null, // { kind, x, y, ttl } waiting on the bonus spot
    shields: 0, // stacked frost shields, each absorbs one ghost hit
    effects: { freeze: 0, ghost: 0 },
    joined: newlyIntroduced(level), // personalities that first appear on this level, for the intro card
    pickedUp: null, // powerup kind picked up this tick, for the view's loot card
    shieldSave: null, // { x, y } where a shield just blocked a ghost this tick, for the view
    waypoint: null, // { x, y } tile Santa is routing to on a tap, until a swipe or arrival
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

// Shortest open route from Santa to a tile, as the tiles after his own (ghosts ignored, tunnels
// used like Santa does). Null for a wall, the pen, or a tile he cannot reach.
export function routeTo(g, target) {
  const key = (p) => `${p.x},${p.y}`;
  if ('#=-'.includes(at(g, target.x, target.y)) || g.pen.has(key(target))) return null;
  const from = { x: g.santa.x, y: g.santa.y };
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    if (p.x === target.x && p.y === target.y) break;
    for (const d of Object.keys(DIRS)) {
      const n = stepInto(g, p, d, g.santa);
      if (!n || prev.has(key(n)) || g.pen.has(key(n))) continue;
      prev.set(key(n), p);
      queue.push(n);
    }
  }
  if (!prev.has(key(target))) return null;
  const route = [];
  for (let p = { x: target.x, y: target.y }; p && key(p) !== key(from); p = prev.get(key(p)))
    route.unshift(p);
  return route;
}

// The direction that takes `from` onto the neighbouring tile `to`, through a tunnel too.
const dirTo = (g, from, to) =>
  Object.keys(DIRS).find((d) => {
    const n = wrap(g, from.x + DIRS[d][0], from.y + DIRS[d][1]);
    return n.x === to.x && n.y === to.y;
  });

// Tap a tile: Santa follows the shortest route there until a swipe, a reached tile or a new board.
export function setWaypoint(g, target) {
  const route = routeTo(g, target);
  g.waypoint = route && route.length ? target : null;
}

export function clearWaypoint(g) {
  g.waypoint = null;
}

// Queue the next turn; it is applied at the next tile centre where the path is open.
// A reverse applies at once, mid-tile, like in Pac-Man.
export function queueTurn(g, dir) {
  if (!DIRS[dir]) return;
  const s = g.santa;
  g.waypoint = null; // a swipe is an audible: it overrides the route for good
  if (s.p > 0 && dir === OPPOSITE[s.dir]) {
    Object.assign(s, ahead(g, s), { dir, p: 1 - s.p, next: null });
    return;
  }
  s.next = dir;
}

// Tile a mover would step into. Only Santa uses the tunnels, on either axis; ghosts never leave the edge.
export function stepIntoFor(g, pos, dir) {
  const [dx, dy] = DIRS[dir];
  const off =
    pos.x + dx < 0 || pos.x + dx >= g.maze[0].length || pos.y + dy < 0 || pos.y + dy >= g.maze.length;
  const isGhost = g.ghosts.includes(pos) || (pos.personality && pos.personality !== 'santa');
  if (off && isGhost) return null;
  const n = wrap(g, pos.x + dx, pos.y + dy);
  return passable(g, n.x, n.y, pos) ? n : null;
}

function stepInto(g, pos, dir, mover = pos) {
  const [dx, dy] = DIRS[dir];
  const n = wrap(g, pos.x + dx, pos.y + dy);
  return passable(g, n.x, n.y, mover) ? n : null;
}

// The tile a mover is heading into.
function ahead(g, m) {
  const [dx, dy] = DIRS[m.dir];
  return wrap(g, m.x + dx, m.y + dy);
}

// Where a mover is drawn: its tile plus the way it has come towards the next one.
export function posOf(m) {
  const [dx, dy] = DIRS[m.dir] ?? [0, 0];
  const p = m.p ?? 0;
  return { x: m.x + dx * p, y: m.y + dy * p };
}

// Move `dist` tiles. At each tile centre `decide` picks a direction (false = stay put)
// and `arrive` runs, so turns and eating happen exactly on tiles.
function advance(g, m, dist, decide, arrive) {
  m.p ??= 0;
  while (dist > 1e-9) {
    if (m.p === 0 && !decide()) return;
    const need = 1 - m.p;
    if (dist < need - 1e-9) {
      m.p += dist;
      return;
    }
    dist -= need;
    Object.assign(m, ahead(g, m), { p: 0 });
    arrive();
  }
}

function moveSanta(g, dt) {
  const s = g.santa;
  const decide = () => {
    if (!s.next && g.waypoint) {
      const route = routeTo(g, g.waypoint);
      if (!route || !route.length) g.waypoint = null;
      else {
        s.next = dirTo(g, s, route[0]);
        if (route.length === 1) g.waypoint = null; // reached: the last step is taken, nothing more to follow
      }
    }
    if (s.next && stepInto(g, s, s.next)) {
      s.dir = s.next;
      s.next = null;
    }
    return Boolean(stepInto(g, s, s.dir));
  };
  advance(g, s, SANTA_SPEED * dt, decide, () => eatAt(g));
}

// Ghosts pick the open exit closest to their target (squared distance), never reversing
// unless at a dead end. A hunter that is chasing Santa may turn round to reach him.
// Frightened ghosts pick the farthest exit.
function chooseDir(g, gh) {
  const target = ghostTarget(g, gh);
  // An Ambusher on the hunt walks by real walking distance and may turn round, so it never gets lost.
  const ambushing =
    gh.personality === 'ambusher' && gh.out && !gh.eaten && !gh.frightened && Boolean(ambushIntel(g, gh));
  const hunting = isChasing(g, gh, target) || ambushing;
  const options = Object.keys(DIRS).filter(
    (d) => (hunting || d !== OPPOSITE[gh.dir]) && stepIntoFor(g, gh, d),
  );
  const pool = options.length ? options : [OPPOSITE[gh.dir]];
  const walk = ambushing ? walkMap(g, target) : null;
  const dist = (d) => {
    if (gh.eaten) return homeDistance(g, gh)(stepIntoFor(g, gh, d) ?? gh);
    const n = stepIntoFor(g, gh, d) ?? gh;
    if (walk) return walk(n);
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
  return Boolean(stepIntoFor(g, gh, best));
}

// Walking distance from every tile to the ghost's home, for eyes. Greedy steps circle round walls,
// so eyes follow this map instead. Gate and pen are open to eyes, so home is always reached.
const homeMaps = new WeakMap(); // maze rows -> Map of home key -> distance map (walls never change)
function homeDistance(g, gh) {
  const key = (p) => `${p.x},${p.y}`;
  if (!homeMaps.has(g.rows)) homeMaps.set(g.rows, new Map());
  const cache = homeMaps.get(g.rows);
  if (!cache.has(key(gh.home))) {
    const mover = { personality: 'chaser', eaten: true, out: true };
    const dist = new Map([[key(gh.home), 0]]);
    const queue = [gh.home];
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i];
      for (const d of Object.keys(DIRS)) {
        const n = stepIntoFor(g, { ...mover, x: p.x, y: p.y }, d);
        if (!n || dist.has(key(n))) continue;
        dist.set(key(n), dist.get(key(p)) + 1);
        queue.push(n);
      }
    }
    cache.set(key(gh.home), dist);
  }
  const dist = cache.get(key(gh.home));
  return (p) => dist.get(key(p)) ?? Infinity;
}

function ghostArrives(g, gh) {
  if (gh.eaten && gh.x === gh.home.x && gh.y === gh.home.y) {
    gh.eaten = false;
    gh.out = false;
  }
  if (!gh.out && at(g, gh.x, gh.y) !== '=' && !g.pen.has(`${gh.x},${gh.y}`)) gh.out = true;
}

// Sprinter speed for this step, and whether it is boosted past Santa (drives its speed streaks).
const sprinterBase = (g, gh) => {
  const speed = sprinterSpeed();
  gh.boosted = speed > levelParams(g.level).ghostSpeed;
  return speed;
};

// Advances a Shy's cycle on the ghost and returns its speed multiplier for this step.
const shyMultiplier = (gh, sees, dt) => {
  gh.shy = shyStep(gh.shy ?? null, { seesSanta: sees, dt });
  return gh.shy.speed;
};

// Hunters see Santa within sight range with the walls not in between. Elroy has no range limit.
const seesSanta = (g, gh) =>
  Math.abs(gh.x - g.santa.x) + Math.abs(gh.y - g.santa.y) <= levelParams(g.level).sight &&
  hasLineOfSight(g.rows, gh, g.santa);
const SHY_OR_AMBUSH = ['shy', 'ambusher'];
// A chaser (chaser, Sprinter, Elroy) that is hunting Santa right now, not fleeing or going home.
const isChasing = (g, gh, target) =>
  !gh.frightened &&
  !gh.eaten &&
  !SHY_OR_AMBUSH.includes(gh.personality) &&
  target.x === g.santa.x &&
  target.y === g.santa.y;

const AMBUSH_LEAD = 4; // tiles ahead of Santa it aims at when it has nothing better
const AMBUSH_LOOKAHEAD = 12; // how far along Santa's escape route it looks for a tile to cut him off
const AMBUSH_STRIKE = 4; // walking tiles: this close it stops scheming and goes straight for him
export const AMBUSH_ALERT_SECS = 6; // how long the Ambusher works with the others after it saw Santa itself

// Santa's likely route, tile by tile: he keeps his facing, takes a queued turn when it is open,
// and at a wall guesses the one open turn (the route ends when there are two or none).
function santaRoute(g, s, steps) {
  let pos = { x: s.x, y: s.y };
  let dir = s.dir;
  let next = s.next;
  const route = [];
  // Walk as Santa would: the pen gate is passable only for Santa's own rule, so pass him as the mover.
  const open = (p, d) => stepInto(g, p, d, g.santa);
  for (let i = 0; i < steps; i++) {
    if (next && open(pos, next)) {
      dir = next;
      next = null;
    } else if (!open(pos, dir)) {
      const turns = ['up', 'down', 'left', 'right'].filter(
        (d) => d !== dir && d !== OPPOSITE[dir] && open(pos, d),
      );
      if (turns.length !== 1) break;
      dir = turns[0];
    }
    pos = open(pos, dir);
    route.push(pos);
  }
  return route;
}

// Where Santa will be AMBUSH_LEAD tiles on.
const guessSantaPath = (g, s) => santaRoute(g, s, AMBUSH_LEAD).at(-1) ?? { x: s.x, y: s.y };

// Walking distance (tiles) from a ghost outside the pen to every tile it can reach, no tunnels.
function walkMap(g, from) {
  const key = (p) => `${p.x},${p.y}`;
  const mover = { personality: 'ambusher', out: true };
  const dist = new Map([[key(from), 0]]);
  const queue = [{ x: from.x, y: from.y }];
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const d of Object.keys(DIRS)) {
      const n = stepIntoFor(g, { ...mover, x: p.x, y: p.y }, d);
      if (!n || dist.has(key(n))) continue;
      dist.set(key(n), dist.get(key(p)) + 1);
      queue.push(n);
    }
  }
  return (p) => dist.get(key(p)) ?? Infinity;
}

// The first tile on Santa's route the Ambusher reaches before he does: it waits there, head-on.
function cutOff(g, gh, s, route) {
  const walk = walkMap(g, gh);
  const ratio = levelParams(g.level).ghostSpeed / SANTA_SPEED;
  return route.find((t, i) => walk(t) / ratio <= i + 1) ?? route.at(-1) ?? { x: s.x, y: s.y };
}

const huntsWithOthers = (o, gh) => o !== gh && o.out && !o.eaten && !o.frightened;

// Where the Ambusher believes Santa is: its own sight; once activated, also what the other ghosts
// see now or remember (the freshest memory). Null when it knows nothing.
function ambushIntel(g, gh) {
  const s = g.santa;
  if (sightRule(g, gh)(s)) return s;
  if (!(gh.alert > 0)) return null;
  if (g.ghosts.some((o) => huntsWithOthers(o, gh) && sightRule(g, o)(s))) return s;
  const mem = g.ghosts
    .filter((o) => huntsWithOthers(o, gh) && o.memory?.t > 0)
    .sort((a, b) => b.memory.t - a.memory.t)[0]?.memory;
  return mem ? { x: mem.x, y: mem.y, dir: mem.dir, next: null } : null;
}

// Pincer: Santa is guessed to run away from the nearest other ghost (or on along his facing when
// it is alone), and the Ambusher heads for the first tile on that route it reaches before him.
// Close to him it drops the plan and goes straight for him.
function ambushTarget(g, gh) {
  const s = ambushIntel(g, gh);
  if (!s) return gh.corner ?? aheadOf(g, g.santa, AMBUSH_LEAD);
  if (gh.out && walkMap(g, gh)(s) <= AMBUSH_STRIKE) return { x: s.x, y: s.y };
  const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  const threat = g.ghosts.filter((o) => huntsWithOthers(o, gh)).sort((a, b) => d2(a, s) - d2(b, s))[0];
  let run = s;
  if (threat) {
    const exits = Object.keys(DIRS).filter((d) => stepInto(g, s, d, g.santa));
    if (!exits.length) return { x: s.x, y: s.y };
    const flee = exits.reduce((best, d) =>
      d2(stepInto(g, s, d, g.santa), threat) > d2(stepInto(g, s, best, g.santa), threat) ? d : best,
    );
    run = { x: s.x, y: s.y, dir: flee, next: null };
  }
  const route = santaRoute(g, run, AMBUSH_LOOKAHEAD);
  return gh.out ? cutOff(g, gh, s, route) : (route[AMBUSH_LEAD - 1] ?? route.at(-1) ?? { x: s.x, y: s.y });
}

// The Ambusher activates only when it sees Santa itself. Once active, any other ghost seeing him
// keeps it active too: Santa must break sight with every ghost before its AMBUSH_ALERT_SECS run down.
function updateAlert(g, gh) {
  if (gh.personality !== 'ambusher') return;
  const sees = (o) => sightRule(g, o)(g.santa);
  if (gh.eaten || gh.frightened || g.effects.ghost) gh.alert = 0;
  else if (sees(gh) || (gh.alert > 0 && g.ghosts.some((o) => huntsWithOthers(o, gh) && sees(o))))
    gh.alert = AMBUSH_ALERT_SECS;
  else gh.alert = Math.max(0, (gh.alert ?? 0) - STEP);
}

export function ghostTarget(g, gh) {
  if (gh.eaten) return gh.home;
  if (!gh.out && g.gate) return g.gate;
  if (gh.frightened) return gh;
  const s = g.santa;
  if (g.effects.ghost) return gh.corner ?? { x: s.x, y: s.y };
  if (gh.personality === 'shy' && gh.shy?.mode === 'retreat' && gh.corner) return gh.corner;
  if (gh.personality === 'ambusher') return ambushTarget(g, gh);
  if (sightRule(g, gh)(s) || !gh.corner) return { x: s.x, y: s.y };
  // A hunter that lost sight heads for where it last saw Santa, until the memory runs out.
  if (gh.memory && gh.memory.t > 0) return rememberedAhead(g, gh.memory);
  return gh.corner;
}

// Where a hunter heads from its memory: the last tile it saw Santa on, then on in the direction
// he was going, as far as the floor is open (so the hunter takes the corner he took). Stops at a wall.
function rememberedAhead(g, mem) {
  const [dx, dy] = DIRS[mem.dir] ?? [0, 0];
  let { x, y } = mem;
  for (let i = 0; i < HUNT_REACH; i++) {
    const nx = x + dx;
    const ny = y + dy;
    if (at(g, nx, ny) === '#' || at(g, nx, ny) === '=') break;
    x = nx;
    y = ny;
  }
  return { x, y };
}

const HUNT_REACH = 4; // tiles a hunter carries on past the point it last saw Santa

// Which tiles a ghost sees, by its personality: the hunt and the vision overlay both use this.
// The Shy sees within SHY_RANGE and feels through walls within SHY_FEEL. Elroy sees with line of sight at any range.
function sightRule(g, gh) {
  const dist = (t) => Math.abs(gh.x - t.x) + Math.abs(gh.y - t.y);
  if (gh.personality === 'shy')
    return (t) => dist(t) <= SHY_FEEL || (dist(t) <= SHY_RANGE && hasLineOfSight(g.rows, gh, t));
  const range = isElroy(g, gh) ? Infinity : levelParams(g.level).sight;
  return (t) => dist(t) <= range && hasLineOfSight(g.rows, gh, t);
}

// Hunters remember where they last saw Santa for this long (seconds) before going back to their corner.
export const HUNT_MEMORY_SECS = 4;
const isHunter = (gh) => gh.personality !== 'shy' && gh.personality !== 'ambusher';

// Tiles a ghost can see: open floor it sees by its own sight rule, so the overlay shows what it hunts by.
export function visionTiles(g, gh) {
  const sees = sightRule(g, gh);
  const tiles = [];
  g.rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== '#' && sees({ x, y })) tiles.push({ x, y });
    }),
  );
  return tiles;
}

// Whether a ghost is locked on Santa (it heads for him because it sees him), and the tiles it sees.
export function visionState(g, gh) {
  const s = g.santa;
  const target = ghostTarget(g, gh);
  const active = !gh.eaten && !gh.frightened && !g.effects.ghost;
  // The Ambusher aims ahead of Santa, not at him: it is locked on whenever it is acting on what it knows.
  const locked =
    gh.personality === 'ambusher'
      ? active && Boolean(ambushIntel(g, gh))
      : active && target.x === s.x && target.y === s.y && sightRule(g, gh)(s);
  return { locked, tiles: visionTiles(g, gh) };
}

// Keeps a hunter's memory of Santa up to date: seeing him refreshes it, losing him lets it run down.
function updateMemory(g, gh) {
  if (!isHunter(gh) || gh.eaten || gh.frightened || g.effects.ghost) {
    gh.memory = null;
    return;
  }
  if (isChasing(g, gh, { x: g.santa.x, y: g.santa.y }) && seesSanta(g, gh)) {
    gh.memory = { x: g.santa.x, y: g.santa.y, t: HUNT_MEMORY_SECS, dir: g.santa.dir };
  } else if (gh.memory) {
    gh.memory.t -= STEP;
    if (gh.memory.t <= 0) gh.memory = null;
  }
}

// The tile n steps ahead of Santa in his facing direction (not wrapped: the target only steers).
const aheadOf = (g, s, n) => {
  const [dx, dy] = DIRS[s.dir] ?? [0, 0];
  return { x: s.x + dx * n, y: s.y + dy * n };
};

// A card's effect text with this level's duration filled in.
export const cardEffect = (kind, level) =>
  POWERUP_CARDS[kind].effect.replace('{s}', String(levelParams(level).effectSecs));

export function applyPowerup(g, kind) {
  if (kind !== 'shield') {
    g.effects[kind] = levelParams(g.level).effectSecs;
    return;
  }
  g.shields += 1; // stacks until used, never times out
}

// Santa runs into a pile: snow is thrown up around the pile. Each flake has a floor position
// (x, y), a height z above the floor, and drifts sideways as it rises (see stepWhirl).
function whirlSnow(g, x, y) {
  const n = 12; // evenly spaced ring of flakes, 30 degrees apart
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    g.whirl.push({
      x,
      y,
      z: 0,
      vx: Math.cos(a) * 7,
      vy: Math.sin(a) * 7,
      vz: 13,
      age: 0,
      life: WHIRL_SECS,
    });
  }
}

// Flakes shoot up, drag sideways and slow under a gravity pull, then fall back. They go
// out at the end of their life.
// Low snow flakes that land near a ghost freeze it for a few seconds and are used up.
function stepFrozen(g, dt) {
  for (const gh of g.ghosts) {
    if (gh.frozen > 0) gh.frozen = Math.max(0, gh.frozen - dt);
    if (gh.eaten) continue;
    const hit = g.whirl.findIndex(
      (w) => w.z < FLAKE_REACH_Z && Math.hypot(w.x - gh.x, w.y - gh.y) < FLAKE_HIT_TILES,
    );
    if (hit >= 0) {
      gh.frozen = FLAKE_FREEZE_SECS;
      g.whirl.splice(hit, 1);
    }
  }
}

function stepWhirl(g, dt) {
  g.whirl = g.whirl.filter((w) => {
    w.age += dt;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.vx *= 1 - 0.6 * dt; // light sideways drag: the flakes travel across the maze
    w.vy *= 1 - 0.6 * dt;
    w.vz -= 5 * dt; // gravity: slow enough to float down
    w.z = Math.max(0, w.z + w.vz * dt);
    return w.age < w.life;
  });
}

function eatAt(g) {
  const s = g.santa;
  const c = at(g, s.x, s.y);
  const pile = g.piles.findIndex((q) => q.x === s.x && q.y === s.y);
  if (pile >= 0) {
    g.piles.splice(pile, 1);
    whirlSnow(g, s.x, s.y);
  }
  const p = g.powerup;
  if (p && p.x === s.x && p.y === s.y) {
    applyPowerup(g, p.kind);
    g.pickedUp = p.kind;
    g.powerup = null;
  }
  if (c === '.') {
    g.score += COOKIE;
    g.maze[s.y][s.x] = ' ';
    g.cookies += 1; // since the last powerup
    if (g.cookies >= levelParams(g.level).powerupEvery && !g.powerup) {
      g.cookies = 0;
      const kind = POWERUP_KINDS[g.powerups % POWERUP_KINDS.length];
      g.powerups += 1;
      g.powerup = { kind, x: g.bonus.x, y: g.bonus.y, ttl: POWERUP_TTL };
    }
  } else if (c === 'o') {
    g.score += CANDY;
    g.maze[s.y][s.x] = ' ';
    g.frightened = levelParams(g.level).frightSecs;
    g.chain = 0;
    g.ghosts.forEach((gh) => {
      if (!gh.eaten) gh.frightened = true;
    });
  }
}

// Distance between two movers, the short way round through the tunnels.
function gap(g, a, b) {
  const w = g.maze[0].length;
  const h = g.maze.length;
  const pa = posOf(a);
  const pb = posOf(b);
  const dx = Math.abs(pa.x - pb.x) % w;
  const dy = Math.abs(pa.y - pb.y) % h;
  return Math.hypot(Math.min(dx, w - dx), Math.min(dy, h - dy));
}

function collideGhosts(g) {
  const s = g.santa;
  for (const gh of g.ghosts) {
    if (gap(g, s, gh) >= HIT) continue;
    if (gh.frightened && !gh.eaten) {
      gh.eaten = true;
      gh.frightened = false;
      g.score += GHOST_CHAIN[Math.min(g.chain, GHOST_CHAIN.length - 1)];
      g.chain += 1;
    } else if (g.effects.ghost > 0) {
      continue; // in ghost form Santa passes through the monsters
    } else if (!gh.eaten && g.shields > 0) {
      g.shields -= 1; // one shield takes one hit and sends the ghost home
      gh.eaten = true;
      g.shieldSave = posOf(gh);
    } else if (!gh.eaten) {
      g.lives -= 1;
      g.deaths += 1;
      g.died = true;
      g.status = 'dying'; // the board resets when the animation is over
      g.pause = DEATH_SECS;
      return;
    }
  }
}

// Santa and the ghosts back to their starts, ghosts exactly as on a new board.
function resetPositions(g) {
  g.santa = { x: g.start.x, y: g.start.y, dir: g.startDir, next: null, p: 0 };
  g.ghosts = createGame(g.rows, g.level).ghosts;
  g.age = 0; // pen release delays start over
  g.frightened = 0;
  g.powerup = null;
  g.waypoint = null;
  g.whirl = [];
  g.effects = { freeze: 0, ghost: 0 }; // shields are kept across lives and levels
}

// Same maze again, full of cookies. Score and lives carry over.
function nextLevel(g) {
  if (!g.died) g.flawless.push(g.level);
  const fresh = createGame(g.rows, g.level + 1);
  g.maze = fresh.maze;
  g.level += 1;
  g.died = false;
  resetPositions(g);
  g.status = 'ready'; // a breather on the new board before play resumes
  g.pause = READY_SECS;
  g.joined = newlyIntroduced(g.level);
}

// One fixed step of dt seconds. Santa moves first, then the ghosts.
export function tick(g, dt = STEP) {
  if (g.status === 'dying') {
    if ((g.pause -= dt) > 1e-9) return g;
    resetPositions(g);
    g.status = g.lives > 0 ? 'ready' : 'over';
    g.pause = READY_SECS;
    return g;
  }
  if (g.status === 'ready') {
    if ((g.pause -= dt) <= 1e-9) {
      g.status = 'playing';
      g.joined = []; // the intro is shown on the breather, then not again
    }
    return g;
  }
  if (g.status !== 'playing') return g;
  g.pickedUp = null;
  g.shieldSave = null;
  stepWhirl(g, dt);
  for (const k of Object.keys(g.effects)) g.effects[k] = Math.max(0, g.effects[k] - dt);
  const startLevel = g.level;
  const startDeaths = g.deaths;
  moveSanta(g, dt);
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
  if (g.powerup && (g.powerup.ttl -= dt) <= 0) g.powerup = null;
  if (g.frightened > 0) {
    g.frightened = Math.max(0, g.frightened - dt);
    if (g.frightened === 0) g.ghosts.forEach((gh) => (gh.frightened = false));
  }
  g.age += dt;
  stepFrozen(g, dt);
  g.ghosts.forEach((gh) => {
    updateMemory(g, gh);
    updateAlert(g, gh);
    if (g.age < gh.releaseAt || g.effects.freeze > 0 || gh.frozen > 0) return;
    const base =
      gh.personality === 'sprinter'
        ? sprinterBase(g, gh)
        : gh.personality === 'shy'
          ? levelParams(g.level).ghostSpeed * shyMultiplier(gh, sightRule(g, gh)(g.santa), dt)
          : isElroy(g, gh)
            ? elroySpeed(g.level)
            : levelParams(g.level).ghostSpeed;
    const speed = gh.eaten ? EYES_SPEED : gh.frightened ? FRIGHT_SPEED : base;
    advance(
      g,
      gh,
      speed * dt,
      () => chooseDir(g, gh),
      () => ghostArrives(g, gh),
    );
  });
  collideGhosts(g);
  return g;
}
