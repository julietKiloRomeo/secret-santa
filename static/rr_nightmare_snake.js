// Reindeer Rush nightmare: snake. A long coil of Rudolph heads must eat the one glowing head.
// Contract: see rr_nightmares.js. Setup and rules live in rr_nightmare_snake_core.js and snake_core.js.
import { step, turn, swipeDir, shouldStepNow } from './snake_core.js';
import {
  COLS,
  ROWS,
  TICK_MS,
  START_DELAY_MS,
  TIME_LIMIT_MS,
  createNightmareSnake,
} from './rr_nightmare_snake_core.js';

const KEY_DIR = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const MAX_FRAME_MS = 250; // a stalled tab must not queue a burst of ticks

export class SnakeNightmare extends Phaser.Scene {
  constructor() {
    super('nightmare-snake');
  }

  init({ width, height, headKey, onDone }) {
    Object.assign(this, { W: width, H: height, headKey, onDone, finished: false });
  }

  create() {
    const { W, H } = this;
    this.cell = Math.floor(Math.min((W - 20) / COLS, (H - 36) / ROWS));
    this.ox = Math.round((W - COLS * this.cell) / 2);
    this.oy = Math.round(H - 6 - ROWS * this.cell);
    this.add.rectangle(0, 0, W, H, 0x05030f, 0.92).setOrigin(0);
    this.add
      .rectangle(this.ox, this.oy, COLS * this.cell, ROWS * this.cell, 0x120a24)
      .setOrigin(0)
      .setStrokeStyle(2, 0x5a2a7a);

    this.s = createNightmareSnake();
    const size = this.cell * 0.95;
    const { x: gx, y: gy } = this.center(this.s.gift);
    this.glow = this.add.circle(gx, gy, this.cell * 0.62, 0xffd75a, 0.45);
    this.tweens.add({ targets: this.glow, alpha: 0.1, scale: 1.3, duration: 600, yoyo: true, repeat: -1 });
    this.gift = this.add.image(gx, gy, this.headKey).setDisplaySize(size, size);
    // Dimmed heads for the body so the bright one reads as the target; the leading head stays bright.
    this.segs = this.s.body.map((_, i) =>
      this.add
        .image(0, 0, this.headKey)
        .setDisplaySize(size, size)
        .setTint(i === 0 ? 0xffffff : 0x8a7fa8),
    );

    const textStyle = { fontFamily: 'sans-serif', fontSize: '18px', color: '#ffe9a8' };
    this.timerText = this.add.text(W - 10, 6, '', textStyle).setOrigin(1, 0);
    this.banner = this.add
      .text(W / 2, H / 2, 'Spis hovedet!', {
        ...textStyle,
        fontSize: '32px',
        stroke: '#000',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(5);

    this.acc = 0;
    this.left = TIME_LIMIT_MS;
    this.waitLeft = START_DELAY_MS;

    this.input.keyboard.on('keydown', (e) => KEY_DIR[e.key] && turn(this.s, KEY_DIR[e.key]));
    this.input.on('pointerdown', (p) => (this.swipe = { id: p.id, x: p.x, y: p.y }));
    this.input.on('pointermove', (p) => p.isDown && this.readSwipe(p));
    this.input.on('pointerup', (p) => {
      this.readSwipe(p);
      this.swipe = null;
    });

    window.__rrNightmare__ = { kind: 'snake', win: () => this.finish(true), lose: () => this.finish(false) };
    this.events.once('shutdown', () => this.clearHook());
    this.draw();
  }

  readSwipe(p) {
    if (this.swipe?.id !== p.id) return;
    const scale = this.scale.displayScale; // threshold is in screen px, pointer coords in game px
    const dir = swipeDir((p.x - this.swipe.x) / (scale.x || 1), (p.y - this.swipe.y) / (scale.y || 1));
    if (!dir) return;
    this.swipe = null;
    turn(this.s, dir);
  }

  update(_time, delta) {
    if (this.finished) return;
    const dt = Math.min(delta, MAX_FRAME_MS);
    if (this.waitLeft > 0) {
      this.waitLeft -= dt;
      if (this.waitLeft <= 0) this.banner.setVisible(false);
      return;
    }
    this.left -= dt;
    this.timerText.setText(`${Math.max(0, Math.ceil(this.left / 1000))}`);
    if (this.left <= 0) return this.finish(false);
    this.acc += dt;
    if (shouldStepNow({ acc: this.acc, tick: TICK_MS, queued: this.s.queue.length })) this.acc = TICK_MS;
    while (this.acc >= TICK_MS && !this.finished) {
      this.acc -= TICK_MS;
      const r = step(this.s, Math.random);
      if (r === 'dead') return this.finish(false);
      if (r === 'ate') return this.finish(true);
      this.draw();
    }
  }

  center({ x, y }) {
    return { x: this.ox + (x + 0.5) * this.cell, y: this.oy + (y + 0.5) * this.cell };
  }

  draw() {
    this.s.body.forEach((p, i) => {
      const c = this.center(p);
      this.segs[i].setPosition(c.x, c.y).setDepth(i === 0 ? 2 : 1);
    });
  }

  clearHook() {
    if (window.__rrNightmare__?.kind === 'snake') delete window.__rrNightmare__;
  }

  // The single exit: report once, whatever ended the game (eat, crash, timeout or test hook).
  finish(escaped) {
    if (this.finished) return;
    this.finished = true;
    this.clearHook();
    this.onDone(escaped);
  }
}
