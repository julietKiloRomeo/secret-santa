// Pac-Santa view: draws the maze and turns keys and swipes into queued turns.
// Rules live in pac_santa_core.js.
import { createGame, queueTurn, tick } from './pac_santa_core.js';
import { showScores } from './arcade_scene.js';
import { generateMaze } from './pac_maze_gen.js';
import { transpose, mazeSizeFor } from './pac_orientation.js';

// The maze size follows the screen: portrait is 30 wide by 40 tall, landscape is the same maze transposed.
const SIZE = mazeSizeFor(window.innerWidth, window.innerHeight);
const LANDSCAPE = SIZE.cols > SIZE.rows;
const newMaze = () => {
  const tall = generateMaze(30, 40); // always generated tall, then transposed for landscape
  return LANDSCAPE ? transpose(tall) : tall;
};
const MAZE_W = SIZE.cols;
const MAZE_H = SIZE.rows;
const TILE = 24;
const STEP_MS = 120; // one tick per step: Santa moves a tile every 120 ms
const SWIPE_PX = 24;
const KEYS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
};

const SPRITE_FILES = {
  santa: 'pac/santa.png',
  ghost: 'pac/ghost-red.png',
  ghostPink: 'pac/ghost-pink.png',
  ghostCyan: 'pac/ghost-cyan.png',
  frightened: 'pac/ghost-frightened.png',
  candy: 'pac/candy-cane.png',
  cookie: 'pac/cookie.png',
};
const GHOST_KEYS = ['ghost', 'ghostPink', 'ghostCyan'];

class PacScene extends Phaser.Scene {
  preload() {
    for (const [key, file] of Object.entries(SPRITE_FILES)) this.load.image(key, `/static/sprites/${file}`);
  }

  create() {
    this.cameras.main.setBackgroundColor('#0b1a33');
    this.gfx = this.add.graphics();
    this.sprites = [];
    this.hud = this.add.text(8, 4, '', { fontFamily: 'monospace', fontSize: '16px', color: '#f0f8ff' });
    this.hud.setDepth(10);
    this.start();
    this.input.keyboard.on('keydown', (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key; // WASD works with Shift and Caps Lock
      if (KEYS[key]) {
        e.preventDefault(); // arrows must steer Santa, not scroll the page
        queueTurn(this.g, KEYS[key]);
      }
      if (this.g.status !== 'playing' && key === ' ') this.restart();
    });
    this.input.on('pointerdown', (p) => (this.swipeStart = { x: p.x, y: p.y }));
    this.input.on('pointerup', (p) => this.onSwipe(p));
    this.timer = this.time.addEvent({ delay: STEP_MS, loop: true, callback: () => this.step() });
    window.__pacDebug__ = {
      snapshot: () => this.snapshot(),
      // Test hook: one life left and a ghost on Santa's tile, so the next tick ends the run.
      endRunNow: () => {
        const { santa, ghosts } = this.g;
        this.g.lives = 1;
        Object.assign(ghosts[0], { x: santa.x, y: santa.y, frightened: false, eaten: false, releaseAt: 0 });
      },
    };
  }

  start() {
    this.rows = newMaze();
    this.g = createGame(this.rows);
    this.ended = false;
  }

  restart() {
    this.start();
  }

  onSwipe(p) {
    if (!this.swipeStart) return;
    const dx = p.x - this.swipeStart.x;
    const dy = p.y - this.swipeStart.y;
    this.swipeStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    queueTurn(this.g, dir);
  }

  step() {
    if (this.g.status !== 'playing') {
      if (!this.ended) {
        this.ended = true;
        this.endRun();
      }
      return;
    }
    tick(this.g);
    this.draw();
  }

  async endRun() {
    this.draw();
    await new Promise((r) => setTimeout(r, 600));
    await showScores(this, { gameId: 'advent-5', score: this.g.score, title: 'Pac-Santa' });
    this.restart();
  }

  draw() {
    const g = this.g;
    this.gfx.clear();
    const items = [];
    this.rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        const px = x * TILE;
        const py = y * TILE;
        if (c === '#') this.drawWall(x, y, px, py);
        if (g.maze[y][x] === '.') items.push({ key: 'cookie', x: px + TILE / 2, y: py + TILE / 2, s: 14 });
        if (g.maze[y][x] === 'o') items.push({ key: 'candy', x: px + TILE / 2, y: py + TILE / 2, s: 22 });
      }),
    );
    items.push({ key: 'santa', x: g.santa.x * TILE + TILE / 2, y: g.santa.y * TILE + TILE / 2, s: TILE + 8 });
    g.ghosts.forEach((gh, i) => {
      if (gh.eaten) return;
      const key = gh.frightened ? 'frightened' : GHOST_KEYS[i % GHOST_KEYS.length];
      items.push({ key, x: gh.x * TILE + TILE / 2, y: gh.y * TILE + TILE / 2, s: TILE + 6 });
    });
    // Reuse sprite objects across frames instead of creating new ones every tick.
    items.forEach((it, i) => {
      this.sprites[i] ??= this.add.image(0, 0, it.key).setDepth(2);
      this.sprites[i].setTexture(it.key).setPosition(it.x, it.y).setDisplaySize(it.s, it.s).setVisible(true);
    });
    this.sprites.slice(items.length).forEach((s) => s.setVisible(false));
    this.hud.setText(`Score ${g.score}   Lives ${g.lives}`);
  }

  // Walls are inset blocks; a side that touches another wall is filled so the maze reads as one shape.
  drawWall(x, y, px, py) {
    const open = (dx, dy) => this.rows[y + dy]?.[x + dx] !== '#';
    const inset = 3;
    this.gfx.fillStyle(0x1f4d7a).fillRect(px, py, TILE, TILE);
    this.gfx.fillStyle(0x3b6ea5);
    this.gfx.fillRect(px + inset, py + inset, TILE - inset * 2, TILE - inset * 2);
    if (!open(0, -1)) this.gfx.fillRect(px + inset, py, TILE - inset * 2, inset);
    if (!open(0, 1)) this.gfx.fillRect(px + inset, py + TILE - inset, TILE - inset * 2, inset);
    if (!open(-1, 0)) this.gfx.fillRect(px, py + inset, inset, TILE - inset * 2);
    if (!open(1, 0)) this.gfx.fillRect(px + TILE - inset, py + inset, inset, TILE - inset * 2);
  }

  snapshot() {
    const g = this.g;
    return {
      status: g.status,
      score: g.score,
      lives: g.lives,
      santa: { x: g.santa.x, y: g.santa.y },
      frightened: g.frightened,
    };
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'pac-santa-canvas-wrap',
  width: MAZE_W * TILE,
  height: MAZE_H * TILE,
  backgroundColor: '#0b1a33',
  dom: { createContainer: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [PacScene],
});
