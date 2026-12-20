// Reindeer Rush nightmare: pac. Rudolph runs a slice of Pac-Santa's maze to his own glowing head
// while a pack of ghosts hunts him. Rules live in rr_nightmare_pac_core.js; contract in rr_nightmares.js.
import { STEP, posOf } from './pac_santa_core.js';
import { createChase, step, turn, TIME_LIMIT } from './rr_nightmare_pac_core.js';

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
    for (const name of GHOSTS) this.load.image(tex(name), `/static/sprites/pac/${name}.png`);
  }

  create() {
    this.s = createChase({ seed: Date.now() });
    const rows = this.s.rows;
    this.tile = Math.floor(Math.min(this.W / rows[0].length, (this.H - 4) / rows.length));
    this.ox = Math.round((this.W - this.tile * rows[0].length) / 2);
    this.oy = Math.round((this.H - this.tile * rows.length) / 2);
    this.add.rectangle(0, 0, this.W, this.H, 0x05030f, 0.94).setOrigin(0);
    this.drawMaze();
    this.glow = this.add.circle(0, 0, this.tile * 0.9, 0xff4040, 0.35);
    this.head = this.add.image(0, 0, this.headKey).setDisplaySize(this.tile * 1.1, this.tile * 1.1);
    this.place(this.glow, this.s.head);
    this.place(this.head, this.s.head);
    this.tweens.add({ targets: this.glow, scale: 1.5, alpha: 0.12, duration: 600, yoyo: true, repeat: -1 });
    this.ghosts = this.s.ghosts.map((g, i) =>
      this.add.image(0, 0, tex(GHOSTS[i % GHOSTS.length])).setDisplaySize(this.tile, this.tile),
    );
    this.player = this.add.image(0, 0, this.headKey).setDisplaySize(this.tile * 0.95, this.tile * 0.95);
    const text = (size) => ({
      fontFamily: 'monospace',
      fontSize: size,
      color: '#ffd84d',
      stroke: '#05030f',
      strokeThickness: 5,
    });
    this.clock = this.add
      .text(this.W - 6, 2, '', text('14px'))
      .setOrigin(1, 0)
      .setDepth(5);
    this.banner = this.add
      .text(this.W / 2, this.H / 2, 'Løb til lyset!', text('28px'))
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
    this.place(this.player, posOf(this.s.player));
    this.player.setFlipX(this.s.player.dir === 'left');
    this.s.ghosts.forEach((g, i) => this.place(this.ghosts[i], posOf(g)));
  }

  // Same inset-block walls as Pac-Santa, in nightmare colours.
  drawMaze() {
    const gfx = this.add.graphics();
    const t = this.tile;
    const rows = this.s.rows;
    const wall = (x, y) => (rows[y]?.[x] ?? '#') === '#';
    rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        if (c !== '#') return;
        const px = this.ox + x * t;
        const py = this.oy + y * t;
        const i = Math.max(2, Math.round(t / 6));
        gfx.fillStyle(0x1a0f33).fillRect(px, py, t, t);
        gfx.fillStyle(0x4a2a7a).fillRect(px + i, py + i, t - 2 * i, t - 2 * i);
        if (wall(x, y - 1)) gfx.fillRect(px + i, py, t - 2 * i, i);
        if (wall(x, y + 1)) gfx.fillRect(px + i, py + t - i, t - 2 * i, i);
        if (wall(x - 1, y)) gfx.fillRect(px, py + i, i, t - 2 * i);
        if (wall(x + 1, y)) gfx.fillRect(px + t - i, py + i, i, t - 2 * i);
      }),
    );
  }
}
