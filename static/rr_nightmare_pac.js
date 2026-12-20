// Reindeer Rush nightmare: pac. Rudolph runs a dark slice of Pac-Santa's maze to his own glowing head
// while ghosts hunt him. Only his nose lights the way, like the flappy nightmare. Rules live in rr_nightmare_pac_core.js; contract in rr_nightmares.js.
import { STEP, posOf } from './pac_santa_core.js';
import { createChase, step, turn, lightAt, TIME_LIMIT } from './rr_nightmare_pac_core.js';

const START_MS = 1000;
const SWIPE_PX = 24;
const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const GHOSTS = [
  'ghost-chaser-left',
  'ghost-ambusher',
  'ghost-shy',
  'ghost-sprinter',
  'ghost-grinch',
  'ghost-krampus',
];
const tex = (name) => `pacn-${name}`;

export class PacNightmare extends Phaser.Scene {
  constructor() {
    super('nightmare-pac');
  }

  init({ width, height, headKey, onDone }) {
    Object.assign(this, { W: width, H: height, headKey, onDone, done: false, playing: false, acc: 0 });
  }

  preload() {
    for (const name of [...GHOSTS, 'cookie']) this.load.image(tex(name), `/static/sprites/pac/${name}.png`);
  }

  create() {
    this.s = createChase({ seed: Date.now() });
    const rows = this.s.rows;
    this.tile = Math.floor(Math.min(this.W / rows[0].length, (this.H - 4) / rows.length));
    this.ox = Math.round((this.W - this.tile * rows[0].length) / 2);
    this.oy = Math.round((this.H - this.tile * rows.length) / 2);
    this.add.rectangle(0, 0, this.W, this.H, 0x02050c, 1).setOrigin(0);
    this.drawMaze();
    // Depths: maze 0, ghosts 1, darkness 2, nose light 3, head/eyes/Rudolph 4, text 5.
    this.ghosts = this.s.ghosts.map((g, i) =>
      this.add
        .image(0, 0, tex(GHOSTS[i % GHOSTS.length]))
        .setDisplaySize(this.tile, this.tile)
        .setDepth(1),
    );
    this.dark = this.add.graphics().setDepth(2);
    this.light = this.add.graphics().setDepth(3);
    this.headGlow = this.add.graphics().setDepth(4);
    this.eyes = this.add.graphics().setDepth(4);
    this.head = this.add
      .image(0, 0, this.headKey)
      .setDisplaySize(this.tile * 1.1, this.tile * 1.1)
      .setDepth(4);
    this.place(this.head, this.s.head);
    this.player = this.add
      .image(0, 0, this.headKey)
      .setDisplaySize(this.tile * 0.95, this.tile * 0.95)
      .setDepth(4);
    const text = (size, font = 'monospace') => ({
      fontFamily: font,
      fontSize: size,
      color: '#ffe27a',
      stroke: '#02050c',
      strokeThickness: 5,
    });
    this.clock = this.add
      .text(this.W - 6, 2, '', text('14px'))
      .setOrigin(1, 0)
      .setDepth(5);
    this.banner = this.add
      .text(this.W / 2, this.H / 2, 'Løb til lyset!', text('34px', 'Mountains of Christmas, Georgia, serif'))
      .setOrigin(0.5)
      .setDepth(5);
    this.drawMovers();
    this.time.delayedCall(START_MS, () => {
      this.banner.setVisible(false);
      this.playing = true;
    });
    this.input.keyboard.on('keydown', (e) => {
      if (!KEYS[e.key]) return;
      e.preventDefault();
      turn(this.s, KEYS[e.key]);
    });
    this.input.on('pointerdown', (p) => (this.swipe = { x: p.x, y: p.y }));
    this.input.on('pointerup', (p) => {
      if (!this.swipe) return;
      const dx = p.x - this.swipe.x;
      const dy = p.y - this.swipe.y;
      this.swipe = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return;
      turn(this.s, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
    });
    window.__rrNightmare__ = { kind: 'pac', win: () => this.finish(true), lose: () => this.finish(false) };
    this.events.once('shutdown', () => delete window.__rrNightmare__);
  }

  update(_, delta) {
    if (!this.playing || this.done) return;
    this.acc += Math.min(delta, 100) / 1000;
    while (this.acc >= STEP && this.s.status === 'playing') {
      step(this.s);
      this.acc -= STEP;
    }
    this.drawMovers();
    this.clock.setText(`${Math.max(0, Math.ceil(TIME_LIMIT - this.s.t))} s`);
    if (this.s.status !== 'playing') this.finish(this.s.status === 'won');
  }

  finish(escaped) {
    if (this.done) return;
    this.done = true;
    delete window.__rrNightmare__;
    this.onDone(escaped);
  }

  place(obj, p) {
    obj.setPosition(this.ox + (p.x + 0.5) * this.tile, this.oy + (p.y + 0.5) * this.tile);
  }

  drawMovers() {
    const { s, tile: t } = this;
    const me = posOf(s.player);
    this.place(this.player, me);
    this.player.setFlipX(s.player.dir === 'left');
    s.ghosts.forEach((g, i) => this.place(this.ghosts[i], posOf(g)));

    // Darkness per tile, so ghosts (drawn below it) only show inside the light.
    const d = this.dark.clear();
    s.rows.forEach((row, y) =>
      [...row].forEach((_, x) =>
        d.fillStyle(0x02050c, 1 - lightAt(s, x, y)).fillRect(this.ox + x * t, this.oy + y * t, t, t),
      ),
    );

    const time = this.time.now / 1000;
    const cx = (p) => this.ox + (p.x + 0.5) * t;
    const cy = (p) => this.oy + (p.y + 0.5) * t;
    const flicker = 1 + 0.06 * Math.sin(time * 9);
    const l = this.light.clear();
    for (let i = 12; i >= 1; i -= 1)
      l.fillStyle(0xff2a2a, 0.012).fillCircle(cx(me), cy(me), (3.5 * t * flicker * i) / 12);

    // The head glows slowly all the time, so the goal is findable without lighting the maze.
    const pulse = 1 + 0.15 * Math.sin(time * 2);
    const hg = this.headGlow.clear();
    for (let i = 4; i >= 1; i -= 1)
      hg.fillStyle(0xffd166, 0.07 * (5 - i)).fillCircle(
        cx(s.head),
        cy(s.head),
        0.6 * t * (1 + i * 0.35) * pulse,
      );

    // Faint red eyes give a ghost away in the dark, but never its sprite.
    const e = this.eyes.clear();
    for (const g of s.ghosts) {
      const p = posOf(g);
      const a = 0.45 * (1 - lightAt(s, p.x, p.y));
      if (a < 0.02) continue;
      e.fillStyle(0xff3030, a)
        .fillCircle(cx(p) - t * 0.15, cy(p) - t * 0.05, Math.max(1.5, t * 0.07))
        .fillCircle(cx(p) + t * 0.15, cy(p) - t * 0.05, Math.max(1.5, t * 0.07));
    }
  }

  // Pac-Santa's inset-block walls with snow on top, in a darker nightmare blue, plus its cookies.
  drawMaze() {
    const gfx = this.add.graphics();
    const t = this.tile;
    const rows = this.s.rows;
    const wall = (x, y) => (rows[y]?.[x] ?? '#') === '#';
    const i = Math.max(2, Math.round(t / 8));
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        const px = this.ox + x * t;
        const py = this.oy + y * t;
        if (c !== '#') {
          const head = x === this.s.head.x && y === this.s.head.y;
          if (!head) this.add.image(px + t / 2, py + t / 2, tex('cookie')).setDisplaySize(t * 0.45, t * 0.45);
          return;
        }
        gfx.fillStyle(0x15304f).fillRect(px, py, t, t);
        gfx.fillStyle(0x284d75).fillRect(px + i, py + i, t - 2 * i, t - 2 * i);
        if (wall(x, y - 1)) gfx.fillRect(px + i, py, t - 2 * i, i);
        if (wall(x, y + 1)) gfx.fillRect(px + i, py + t - i, t - 2 * i, i);
        if (wall(x - 1, y)) gfx.fillRect(px, py + i, i, t - 2 * i);
        if (wall(x + 1, y)) gfx.fillRect(px + t - i, py + i, i, t - 2 * i);
        if (!wall(x, y - 1)) gfx.fillStyle(0xb8c8da).fillRect(px, py, t, Math.max(2, Math.round(t / 6)));
      }),
    );
  }
}
