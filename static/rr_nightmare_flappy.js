// Reindeer Rush nightmare: flappy. Rudolph flaps alone through a dark gate sequence; only his nose lights
// the way. Grab the Rudolph head after the last gate to escape. Contract: see rr_nightmares.js.
import { createFlappy, flap, step, GATES, HEAD, GATE_W, DESIGN_H } from './rr_nightmare_flappy_core.js';

const STEP_S = 1 / 120;
const LIGHT_R = 150; // design px; gates fade in inside this distance from the nose
const END_MS = 700; // the result lingers this long before returning to the run
const RUDOLPH_W = 40; // display width in design px of 'jump-2' (351x291)
const NOSE = { x: 0.87, y: 0.61 }; // nose position as a fraction of the jump-2 frame

export class FlappyNightmare extends Phaser.Scene {
  constructor() {
    super('nightmare-flappy');
  }

  init({ width, height, headKey, onDone }) {
    Object.assign(this, { W: width, H: height, headKey, onDone });
  }

  create() {
    const { W, H } = this;
    this.k = H / DESIGN_H; // design px -> screen px
    this.sim = createFlappy();
    this.done = false;
    this.accum = 0;
    this.add.rectangle(0, 0, W, H, 0x020108, 1).setOrigin(0);
    this.light = this.add.graphics();
    this.gfx = this.add.graphics();
    this.headGlow = this.add.graphics();
    this.head = this.add
      .image(0, 0, this.headKey)
      .setDisplaySize(HEAD.r * 2.4 * this.k, HEAD.r * 2.4 * this.k);
    const rw = RUDOLPH_W * this.k;
    this.rudolph = this.add.image(0, 0, 'jump-2').setDisplaySize(rw, (rw * 291) / 351);
    this.text = this.add
      .text(W / 2, H * 0.3, 'Tryk for at flyve', {
        fontFamily: 'monospace',
        fontSize: `${Math.round(16 * this.k)}px`,
        color: '#c4b5fd',
        stroke: '#0d093a',
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.input.on('pointerdown', () => this.tap());
    this.input.keyboard.on('keydown-SPACE', (e) => !e.repeat && this.tap());
    this.input.keyboard.on('keydown-UP', (e) => !e.repeat && this.tap());
    window.__rrNightmare__ = { kind: 'flappy', win: () => this.finish(true), lose: () => this.finish(false) };
    this.events.once('shutdown', () => this.clearHook());
    this.draw();
  }

  clearHook() {
    if (window.__rrNightmare__?.kind === 'flappy') delete window.__rrNightmare__;
  }

  tap() {
    if (this.done) return;
    if (this.sim.state === 'ready') this.text.setVisible(false);
    flap(this.sim);
  }

  update(_t, delta) {
    if (this.done) return;
    this.accum += Math.min(delta, 100) / 1000;
    while (this.accum >= STEP_S) {
      step(this.sim, STEP_S);
      this.accum -= STEP_S;
    }
    this.draw();
    if (this.sim.state === 'won' || this.sim.state === 'lost') this.finish(this.sim.state === 'won');
  }

  finish(escaped) {
    if (this.done) return;
    this.done = true;
    this.clearHook();
    this.text.setText(escaped ? 'Fri!' : 'Åh nej...').setVisible(true);
    if (!escaped) this.rudolph.setTint(0x777777);
    this.time.delayedCall(END_MS, () => this.onDone(escaped));
  }

  // Rudolph sits at a fixed screen x; the world scrolls past.
  draw() {
    const { k, W, sim } = this;
    const px = W * 0.25;
    const sx = (x) => px + (x - sim.x) * k;
    const t = this.time.now / 1000;
    const tilt = Phaser.Math.Clamp(sim.vy / 600, -0.4, 0.6);
    this.rudolph.setPosition(px, sim.y * k).setRotation(tilt);
    const { displayWidth: dw, displayHeight: dh } = this.rudolph;
    const nose = new Phaser.Math.Vector2((NOSE.x - 0.5) * dw, (NOSE.y - 0.5) * dh).rotate(tilt);
    const nx = px + nose.x;
    const ny = sim.y * k + nose.y;
    const flicker = 1 + 0.06 * Math.sin(t * 9);

    const l = this.light.clear();
    for (let i = 16; i >= 1; i -= 1)
      l.fillStyle(0xff2a2a, 0.012).fillCircle(nx, ny, (LIGHT_R * k * flicker * i) / 16);
    l.fillStyle(0xffd0d0, 0.9).fillCircle(nx, ny, 2.5 * k);

    const g = this.gfx.clear();
    for (const gate of GATES) {
      const x = sx(gate.x);
      const w = GATE_W * k;
      if (x > W || x + w < 0) continue;
      const near = Math.abs(gate.x + GATE_W / 2 - sim.x) / LIGHT_R;
      const a = Phaser.Math.Clamp(1.15 - near, 0.04, 1);
      const bot = (gate.top + gate.gap) * k;
      g.fillStyle(0x3b1f2b, a)
        .fillRect(x, 0, w, gate.top * k)
        .fillRect(x, bot, w, this.H - bot);
      g.fillStyle(0xff5a5a, a * 0.8)
        .fillRect(x - 2, gate.top * k - 4, w + 4, 4)
        .fillRect(x - 2, bot, w + 4, 4);
    }

    const hx = sx(HEAD.x);
    const hy = HEAD.y * k;
    const pulse = 1 + 0.15 * Math.sin(t * 5);
    const hg = this.headGlow.clear();
    for (let i = 4; i >= 1; i -= 1)
      hg.fillStyle(0xffd166, 0.08 * (5 - i)).fillCircle(hx, hy, HEAD.r * k * (1 + i * 0.35) * pulse);
    this.head.setPosition(hx, hy).setVisible(hx < W + HEAD.r * 3 * k && sim.state !== 'won');
  }
}
