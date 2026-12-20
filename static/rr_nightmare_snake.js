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
const HEAD_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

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
    this.add.rectangle(0, 0, W, H, 0x000022, 0.92).setOrigin(0);
    // Same look as the standalone snake: dark-blue grid, green body tube, rotated pixel head.
    const grid = this.add.graphics().lineStyle(1, 0x111144);
    for (let i = 0; i <= COLS; i += 1)
      grid.lineBetween(this.ox + i * this.cell, this.oy, this.ox + i * this.cell, this.oy + ROWS * this.cell);
    for (let i = 0; i <= ROWS; i += 1)
      grid.lineBetween(this.ox, this.oy + i * this.cell, this.ox + COLS * this.cell, this.oy + i * this.cell);
    this.bodyLine = this.add.graphics().setDepth(1);

    this.s = createNightmareSnake();
    const size = this.cell * 0.95;
    const { x: gx, y: gy } = this.center(this.s.gift);
    // Target: a slow glow plus a pulsing ring, so the one head to eat stands out from the coil.
    this.glow = this.add.circle(gx, gy, this.cell * 0.7, 0xffd75a, 0.35);
    this.ring = this.add
      .circle(gx, gy, this.cell * 0.55)
      .setStrokeStyle(3, 0xffe27a, 1)
      .setFillStyle();
    this.tweens.add({
      targets: this.glow,
      alpha: 0.08,
      scale: 1.25,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.tweens.add({
      targets: this.ring,
      alpha: 0.2,
      scale: 1.35,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.gift = this.add.image(gx, gy, this.headKey).setDisplaySize(size, size).setDepth(3);
    // Body joints are small Rudolph heads; the snake head is full size, rotated to face its direction.
    this.head = this.add.image(0, 0, this.headKey).setDisplaySize(size, size).setDepth(2);
    this.segs = this.s.body.slice(1).map(() =>
      this.add
        .image(0, 0, this.headKey)
        .setDisplaySize(size * 0.6, size * 0.6)
        .setTint(0x2c8a2c)
        .setDepth(1),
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
    const { body, dir } = this.s;
    // Green tube through the body cell centres, like the standalone snake's body.
    const line = this.bodyLine.clear().lineStyle(this.cell * 0.5, 0x2c8a2c, 1);
    const pts = body.map((p) => this.center(p));
    if (pts.length > 1) line.strokePoints(pts, false, false);
    this.head.setPosition(pts[0].x, pts[0].y).setRotation(HEAD_ANGLE[dir] ?? 0);
    body.slice(1).forEach((_, i) => this.segs[i].setPosition(pts[i + 1].x, pts[i + 1].y));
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
