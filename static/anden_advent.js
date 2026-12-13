// Flappy Santa view. Rules live in anden_core.js; this file draws and handles input.
import {
  createRun,
  flap,
  step,
  previewActive,
  upcomingHints,
  levelFor,
  ghostActive,
  enterBonus,
  speedFor,
  portalOpening,
  leadHitbox,
  CONFIG,
  TRAIL_LEN,
} from './anden_core.js';
import { BONUS } from './anden_bonus.js';
import { createMusic } from './anden_music.js';
import { deliveryTiersFor, andenTierName } from './anden_achievements.js';
import { showScores } from './arcade_scene.js';

const W = 400;
const H = 800;
const DEATH_PAUSE_MS = 1500;
const REINDEER_ASPECT = 148 / 109;
// Which trail entry each sprite samples: lead 0, then delayed followers.
const TRAIL_LAG = { lead: 0, second: 8, third: 16 };
const SANTA_LAG = 18;
const POWERUP_NAMES = { shield: 'Frostildstedets skjold', ghost: 'Misteltenens spøgelse' };
const POWERUP_SIZE = 28;
const BONUS_NAMES = { bottom: 'Under tagene', top: 'Over tagene' };
// Game-over lines; keep each line under ~26 chars, the canvas is 400 px wide.
// Keyed by run.deathReason from anden_core.
const DEATH_LINES = {
  chimney: [
    'Skorstenen vandt.',
    'Skorstene flytter sig\nikke. Det gør du.',
    'Rudolf kigger væk\nog lader som ingenting.',
    'Gaverne leverer\nikke sig selv.',
    'Slæden er til service.\nIgen.',
  ],
  top: [
    'For tæt på stjernerne.',
    'Rudolf fløj for højt\nog så ikke tilbage.',
    'Himlen har et loft.\nNu ved du det.',
    'Slæden er ikke\nen raket.',
  ],
  bottom: [
    'Jorden kom nærmere.',
    'Rensdyr flyver.\nNormalt.',
    'Landingen var\nikke planlagt.',
    'Gaverne ligger\ni sneen nu.',
  ],
};
const DEBRIS_MAX = 160;
const DEBRIS_PER_BREAK = 80;
const DEBRIS_GRAVITY = 900;
const DEBRIS_REST_MS = 1500; // on the floor this long, then fade
const SPARK_MAX = 140;
const POP_MS = 500;
const BANNER_W = 200;
const BANNER_H = 54;
// Attic watchers in "Under tagene": base x, y, size, horns, eye colour, phase (bob and blink).
const CREATURES = [
  { x: 60, y: 190, s: 46, horn: true, eye: 0xff3b2f, ph: 0.3 },
  { x: 250, y: 340, s: 30, horn: false, eye: 0xffb020, ph: 1.7 },
  { x: 390, y: 530, s: 56, horn: true, eye: 0xff5533, ph: 2.9 },
  { x: 150, y: 650, s: 26, horn: false, eye: 0xffc040, ph: 0.9 },
  { x: 480, y: 430, s: 38, horn: false, eye: 0xff4a3a, ph: 3.6 },
];

class FlappyScene extends Phaser.Scene {
  preload() {
    this.load.image('sleigh', '/static/sprites/santa_sleigh.png');
    this.load.image('reindeer1', '/static/sprites/reindeer1.png');
    this.load.image('reindeer2', '/static/sprites/reindeer2.png');
    this.load.image('reindeer3', '/static/sprites/reindeer3.png');
    this.load.image('pu-shield', '/static/sprites/snake/pu-shield.png');
    this.load.image('pu-ghost', '/static/sprites/snake/pu-ghost.png');
    this.load.audio('flap', '/static/sleigh-bell.mp3');
    this.load.audio('coin', '/static/coin.mp3');
    this.load.audio('explosion', '/static/explosion.mp3');
    this.load.audio('spooky', '/static/spooky.mp3');
    this.load.audio('christmas', '/static/christmas.mp3');
  }

  create() {
    this.gfx = this.add.graphics().setDepth(1);
    this.sky = this.add.graphics().setDepth(0);
    this.sleigh = this.add.image(0, 0, 'sleigh').setDepth(5);
    this.sledGfx = this.add.graphics().setDepth(6);
    this.reindeer = ['reindeer1', 'reindeer2', 'reindeer3'].map((k) => this.add.image(0, 0, k).setDepth(4));
    this.scoreText = this.add
      .text(W - 16, 16, '', { fontFamily: 'monospace', fontSize: '26px', color: '#f0f8ff' })
      .setOrigin(1, 0)
      .setDepth(10);
    this.statusText = this.add
      .text(W / 2, H * 0.4, '', {
        fontFamily: 'monospace',
        fontSize: '24px',
        color: '#fde68a',
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(10);
    this.pickupText = this.add
      .text(W / 2, H - 60, '', { fontFamily: 'monospace', fontSize: '20px', color: '#fde68a' })
      .setOrigin(0.5)
      .setDepth(10);
    this.shieldText = this.add
      .text(16, 16, '', { fontFamily: 'monospace', fontSize: '22px', color: '#f0f8ff' })
      .setDepth(10);
    makeBrickTexture(this);
    this.bricks = [];
    this.puImgs = ['shield', 'ghost'].map((k) =>
      this.add.image(0, 0, `pu-${k}`).setDepth(3).setVisible(false),
    );
    this.back = this.add.graphics().setDepth(0.3); // roofs and attic creatures, behind the brick TileSprites
    this.fx = this.add.graphics().setDepth(2);
    this.shieldFx = this.add.image(0, 0, 'pu-shield').setDepth(7).setVisible(false);
    this.debris = []; // pooled {img, x, y, vx, vy, spin, hw, hh, rest, alive}; vx is world-relative
    this.debrisNext = 0;
    this.sparks = Array.from({ length: SPARK_MAX }, () => ({ alive: false }));
    this.pops = new WeakMap(); // top-round chimney -> {k} squash-and-stretch amount
    this.plusTexts = [0, 1, 2].map(() =>
      this.add
        .text(0, 0, `+${BONUS.hitPoints}`, {
          fontFamily: 'monospace',
          fontSize: '26px',
          color: '#fff3b0',
          stroke: '#7a4a00',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(9)
        .setVisible(false),
    );
    this.plusNext = 0;
    this.makeBanner();
    this.titleText = this.add
      .text(W / 2, H * 0.3, 'Flappy\nSanta', {
        fontFamily: '"Mountains of Christmas", Georgia, serif',
        fontStyle: 'bold',
        fontSize: '84px',
        color: '#ffe27a',
        stroke: '#8b1a1a',
        strokeThickness: 10,
        align: 'center',
        lineSpacing: -18,
        shadow: { offsetX: 0, offsetY: 6, color: '#06201a', blur: 12, fill: true, stroke: true },
      })
      .setOrigin(0.5)
      .setDepth(11);
    // The canvas does not wait for web fonts; redraw once it has loaded.
    document.fonts?.load('700 84px "Mountains of Christmas"').then(() => this.titleText.updateText());

    this.input.on('pointerdown', () => this.onTap());
    this.input.keyboard.on('keydown-SPACE', () => this.onTap());
    this.sentTiers = new Set();
    // One timing model and one song per portal side: under-roof spooky, over-roof Last Christmas.
    this.portalMusic = {
      bottom: { model: createMusic(), track: this.sound.add('spooky') },
      top: { model: createMusic(), track: this.sound.add('christmas') },
    };
    window.__andenScene = this;
    this.newRun();
  }

  newRun() {
    this.run = createRun({ width: W, height: H });
    this.mode = 'main';
    this.drawSky();
    this.clearFx();
    this.lastScore = 0;
    this.stopPortalMusic();
    this.deathUntil = 0;
    this.busy = false;
    this.statusText.setText('');
    this.pickupText.setText('');
    this.tweens.killTweensOf(this.titleText);
    this.titleText
      .setPosition(W / 2, H * 0.3)
      .setAlpha(1)
      .setScale(1)
      .setAngle(-4);
    this.titleTween = this.tweens.add({
      targets: this.titleText,
      angle: 4,
      yoyo: true,
      repeat: -1,
      duration: 1400,
      ease: 'Sine.inOut',
    });
    this.titleShown = true;
  }

  // Big title over the first frames; it drifts up and fades once the first tap starts the run.
  fadeTitle() {
    this.titleShown = false;
    this.titleTween.stop();
    this.tweens.add({
      targets: this.titleText,
      alpha: 0,
      scale: 1.3,
      y: H * 0.22,
      duration: 900,
      ease: 'Cubic.out',
    });
  }

  update() {
    if (this.busy) return;
    const dt = Math.min(this.game.loop.delta, 50) / 1000; // a backgrounded tab must not teleport the bird
    step(this.run, dt);
    if (this.titleShown && this.run.state !== 'grace') this.fadeTitle();
    for (const e of this.run.events.splice(0)) {
      if (e.type === 'pickup') {
        this.flashPickup(POWERUP_NAMES[e.kind]);
        this.sound.play('coin', { volume: 0.5 });
      }
      if (e.type === 'shieldBreak') {
        this.onShieldBreak(e);
        this.sound.play('explosion', { volume: 0.5 });
      }
      if (e.type === 'portalWarn') this.startPortalMusic(e.side);
      if (e.type === 'portalMiss') this.portalMusic[e.side].model.miss();
      if (e.type === 'portalExit') this.portalMusic[e.side].model.exit();
      if (e.type === 'portalEnter') {
        this.flashPickup(BONUS_NAMES[e.side]);
        this.portalMusic[e.side].model.enter();
      }
      if (e.type === 'deliveryHit') {
        this.onDeliveryHit(e);
        this.sound.play('coin', { volume: 0.5 });
      }
      if (e.type === 'delivery') {
        this.flashPickup(`${e.hits}/3 skorstene ramt`);
        this.sendTiers(deliveryTiersFor(e.hits));
      }
    }
    if (this.run.mode !== this.mode) {
      this.mode = this.run.mode;
      this.drawSky();
      if (this.mode !== 'main') this.clearDebris();
    }
    this.stepFx(dt);
    this.driveMusic(dt);
    if (this.run.score > this.lastScore) {
      this.lastScore = this.run.score;
      if (this.run.score === CONFIG.levelTwoScore || this.run.score === CONFIG.levelThreeScore) {
        this.flash(`Bane ${levelFor(this.run.score)}!`);
      }
    }
    if (this.run.state === 'dead') {
      this.die();
      return;
    }
    this.render();
  }

  onTap() {
    if (this.busy) return;
    if (this.run.state === 'dead') {
      if (this.time.now >= this.deathUntil) this.newRun();
      return;
    }
    if (this.run.mode === 'main') this.sound.play('flap', { volume: 0.4 });
    flap(this.run);
  }

  flash(text) {
    this.statusText.setText(text);
    this.time.delayedCall(2000, () => {
      if (this.statusText.text === text) this.statusText.setText('');
    });
  }

  // Same flow as Snake and Pac-Santa: post each tier once, show the name when the server has it.
  // Failed posts stay pending and retry on the next delivery round.
  sendTiers(ids) {
    for (const id of ids) {
      if (this.sentTiers.has(id)) continue;
      this.sentTiers.add(id);
      fetch('/api/achievements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ achievement_id: id }),
        credentials: 'same-origin',
      })
        .then((response) => {
          if (!response.ok) throw new Error('Achievement not saved');
          const hint = document.getElementById('achievement-hint');
          if (!hint) return;
          clearTimeout(this.achievementTimer);
          hint.textContent = `✦ ${andenTierName(id)}`;
          this.achievementTimer = setTimeout(() => (hint.textContent = ''), 2800);
        })
        .catch(() => this.sentTiers.delete(id));
    }
  }

  flashPickup(text) {
    this.pickupText.setText(text);
    this.time.delayedCall(1200, () => {
      if (this.pickupText.text === text) this.pickupText.setText('');
    });
  }

  startPortalMusic(side) {
    const { model, track } = this.portalMusic[side];
    track.stop();
    model.warn(CONFIG.portalWarnLeadS);
    track.play({ volume: 0 });
  }

  stopPortalMusic(side) {
    for (const { model, track } of side ? [this.portalMusic[side]] : Object.values(this.portalMusic)) {
      model.stop();
      track.stop();
    }
  }

  // Volume follows the timing rules; a song stops when its model does.
  driveMusic(dt) {
    for (const { model, track } of Object.values(this.portalMusic)) {
      if (!model.isPlaying()) continue;
      const v = model.tick(dt);
      if (model.isPlaying()) track.setVolume(v);
      else track.stop();
    }
  }

  async die() {
    this.busy = true;
    this.stopPortalMusic();
    this.render();
    const lines = DEATH_LINES[this.run.deathReason] ?? DEATH_LINES.chimney;
    this.statusText.setText(`${lines[Math.floor(Math.random() * lines.length)]}\nPrøv igen 🎅`);
    this.deathUntil = this.time.now + DEATH_PAUSE_MS;
    // Wait on the browser clock: showScores pauses this scene, which would also freeze its timers.
    await new Promise((resolve) => setTimeout(resolve, DEATH_PAUSE_MS));
    await showScores(this, { gameId: 'flappy-santa', score: this.run.score, title: 'Søde Børn' });
    this.newRun();
  }

  drawSky() {
    this.sky.clear();
    if (this.mode === 'main') {
      this.sky.fillGradientStyle(0x7ec0ff, 0x7ec0ff, 0x5aa0d8, 0x5aa0d8, 1).fillRect(0, 0, W, H);
      return;
    }
    // Solid fills: the Canvas renderer ignores gradient fills.
    if (this.mode === 'bottom') {
      drawAttic(this.sky);
      return;
    }
    this.sky.fillStyle(0x0f1838).fillRect(0, 0, W, H);
    this.sky.fillStyle(0xffffff, 0.8);
    for (let i = 0; i < 40; i += 1) this.sky.fillRect((i * 97) % W, (i * 53) % (H / 2), 2, 2);
  }

  render() {
    const r = this.run;
    const g = this.gfx.clear();
    this.scoreText.setText(`Point ${r.score}`);
    this.shieldText.setText(r.shields > 0 ? `🛡 ${r.shields}` : '');
    this.back.clear();
    if (r.mode !== 'main') {
      this.puImgs.forEach((img) => img.setVisible(false));
      const usedBonus = this.renderBonus(g, r);
      this.bricks.forEach((b, i) => b.setVisible(i < usedBonus));
      this.renderSleigh(r, false);
      return;
    }
    let used = 0;
    for (const c of r.chimneys) {
      if (c.broken) continue;
      drawChimney(g, this.brickAt(used++), c.x, 0, c.top, 'down');
      drawChimney(g, this.brickAt(used++), c.x, c.top + r.gap, H - c.top - r.gap, 'up');
    }
    this.bricks.forEach((b, i) => b.setVisible(i < used));
    if (previewActive(r)) g.lineStyle(2, 0xffffff, 0.8).strokeRect(W - 30, r.gapPlan, 14, r.gap);
    // Slow flash at the right edge for powerups and portals still off-screen (level 2+).
    if (Math.floor(this.time.now / 600) % 2 === 0) {
      const hints = upcomingHints(r);
      for (const p of hints.powerups) g.fillStyle(0xfde68a, 0.9).fillCircle(W - 10, p.y, 6);
      for (const p of hints.portals) {
        const [tip, base] = p.side === 'top' ? [12, 34] : [H - 12, H - 34];
        g.fillStyle(0xfde68a, 0.9).fillTriangle(W - 20, base, W - 2, base, W - 11, tip);
      }
    }

    this.renderPortals(g, r);
    const t = this.time.now / 1000;
    this.puImgs.forEach((img) => img.setVisible(false));
    for (const p of r.powerups) {
      const img = this.puImgs[p.kind === 'shield' ? 0 : 1];
      const size = POWERUP_SIZE * (1 + 0.08 * Math.sin(t * 6));
      img
        .setVisible(true)
        .setPosition(p.x, p.y + 4 * Math.sin(t * 3))
        .setDisplaySize(size, size);
    }
    this.renderSleigh(r, ghostActive(r));
  }

  // A glowing gap in the edge with a blinking arrow pointing out of the screen.
  renderPortals(g, r) {
    const on = Math.floor(this.time.now / 300) % 2 === 0;
    for (const p of r.portals) {
      const w = portalOpening(r, p.side);
      const top = p.side === 'top';
      const ey = top ? 0 : H - 14;
      g.fillStyle(0xfde68a, 0.25).fillRect(p.x - w / 2, top ? 0 : H - 40, w, 40);
      g.fillStyle(0x223355, 0.9).fillRect(p.x - w / 2, ey, w, 14);
      g.fillStyle(0xfde68a)
        .fillRect(p.x - w / 2 - 6, ey, 6, 14)
        .fillRect(p.x + w / 2, ey, 6, 14);
      if (!on) continue;
      const tip = top ? 20 : H - 20;
      const base = top ? 48 : H - 48;
      g.fillStyle(0xfde68a, 0.95).fillTriangle(p.x - 14, base, p.x + 14, base, p.x, tip);
    }
  }

  // Draws the bonus round; returns how many pooled brick TileSprites it used.
  renderBonus(g, r) {
    const b = r.bonus;
    let used = 0;
    if (b.side === 'bottom') {
      this.renderCreatures(r);
      for (const beam of b.beams) drawRafter(g, beam);
      for (const p of b.presents) if (!p.taken) drawPresent(g, p.x, p.y, BONUS.presentSize);
    } else {
      const cw = BONUS.topChimneyWidth * r.scale;
      drawRoofs(this.back, b.chimneyY, b.chimneys[0]?.x ?? 0);
      const t = this.time.now / 1000;
      for (const c of b.chimneys) {
        const p = this.pops.get(c)?.p ?? 1;
        const k = Math.sin(p * Math.PI * 3) * (1 - p); // decaying stretch (+) and squash (-)
        const w = cw * (1 - 0.14 * k);
        const x = c.x + (cw - w) / 2;
        const y = b.chimneyY - 16 * k;
        if (x > W + 20 || x + w < -20) continue;
        drawChimney(g, this.brickAt(used++), x, y, H - y, 'up', w);
        g.fillStyle(c.hit ? 0xffb347 : 0x1a1412).fillRect(x + 3, y + 1, w - 6, 5); // the opening
        if (!c.hit) continue;
        const glow = 0.75 + 0.25 * Math.sin(t * 7 + c.x * 0.05);
        for (let i = 3; i >= 1; i -= 1)
          g.fillStyle(0xffc860, 0.1 * glow).fillCircle(x + w / 2, y, w * 0.3 * i);
        g.fillStyle(0xfff1c4, 0.9 * glow).fillRect(x + 6, y + 2, w - 12, 2);
      }
      for (const d of b.drops) drawPresent(g, d.x, d.y, BONUS.presentSize);
    }
    const total = b.side === 'bottom' ? BONUS.bottomDurationMs : BONUS.topDurationMs;
    g.fillStyle(0xfde68a).fillRect(0, 0, (W * Math.max(0, b.timeLeft)) / total, 5);
    return used;
  }

  // Shadow watchers drifting behind the rafters; their eyes follow the lead.
  renderCreatures(r) {
    const g = this.back;
    const t = this.time.now / 1000;
    const span = W + 160;
    const drift = t * BONUS.bottomSpeed * r.scale * 0.25;
    for (const c of CREATURES) {
      const x = ((((c.x - drift) % span) + span) % span) - 80;
      const y = c.y + 6 * Math.sin(t * 0.8 + c.ph);
      const s = c.s;
      g.fillStyle(0x000000, 0.45).fillEllipse(x, y + s * 0.15, s * 1.5, s * 1.9);
      g.fillStyle(0x050302, 0.5).fillEllipse(x, y - s * 0.25, s * 1.1, s * 0.9);
      if (c.horn) {
        g.fillTriangle(x - s * 0.45, y - s * 0.4, x - s * 0.2, y - s * 0.55, x - s * 0.55, y - s * 1.05);
        g.fillTriangle(x + s * 0.45, y - s * 0.4, x + s * 0.2, y - s * 0.55, x + s * 0.55, y - s * 1.05);
      }
      const blink = (t + c.ph * 1.7) % 4.3 < 0.14;
      const er = s * 0.11;
      for (const side of [-1, 1]) {
        const ex = x + side * s * 0.22;
        const ey = y - s * 0.25;
        if (blink) {
          g.fillStyle(c.eye, 0.6).fillRect(ex - er, ey, er * 2, 1.5);
          continue;
        }
        const dx = r.leadX - ex;
        const dy = r.y - ey;
        const d = Math.hypot(dx, dy) || 1;
        g.fillStyle(c.eye, 0.18).fillCircle(ex, ey, er * 2.2);
        g.fillStyle(c.eye, 0.9).fillCircle(ex, ey, er);
        g.fillStyle(0x140000).fillCircle(ex + (dx / d) * er * 0.45, ey + (dy / d) * er * 0.45, er * 0.45);
      }
    }
  }

  makeBanner() {
    const panel = this.add.graphics();
    panel.fillStyle(0x000000, 0.35).fillRoundedRect(3, 4, BANNER_W, BANNER_H, 10);
    panel.fillStyle(0x1b1424, 0.94).fillRoundedRect(0, 0, BANNER_W, BANNER_H, 10);
    panel.lineStyle(2, 0xfde68a, 0.9).strokeRoundedRect(0, 0, BANNER_W, BANNER_H, 10);
    this.bannerGlint = this.add.graphics();
    this.bannerGlint.fillStyle(0xffffff, 0.22).fillPoints(
      [
        { x: 10, y: 3 },
        { x: 22, y: 3 },
        { x: 12, y: BANNER_H - 3 },
        { x: 0, y: BANNER_H - 3 },
      ],
      true,
    );
    const label = this.add
      .text(BANNER_W - 12, 8, 'Nyt badge', { fontFamily: 'monospace', fontSize: '12px', color: '#c9b37a' })
      .setOrigin(1, 0);
    this.bannerName = this.add
      .text(BANNER_W - 12, 34, '', { fontFamily: 'monospace', fontSize: '20px', color: '#fde68a' })
      .setOrigin(1, 0.5);
    this.banner = this.add
      .container(W + 10, H - 110 - BANNER_H / 2, [panel, this.bannerGlint, label, this.bannerName])
      .setDepth(11)
      .setVisible(false);
  }

  showBanner(name) {
    const target = W - 10 - BANNER_W;
    this.tweens.killTweensOf([this.banner, this.bannerGlint, this.bannerName]);
    this.bannerName.setText(`✦ ${name}`).setScale(1);
    this.banner.setVisible(true).setX(W + 10);
    this.bannerGlint.setX(4).setAlpha(0);
    this.tweens.add({ targets: this.banner, x: target, duration: 380, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: this.bannerGlint,
      x: BANNER_W - 26, // stays inside the panel: canvas has no cheap clip for a container child
      alpha: { from: 1, to: 0.6 },
      delay: 380,
      duration: 650,
      repeat: 1,
      repeatDelay: 450,
      onComplete: () => this.bannerGlint.setAlpha(0),
    });
    this.tweens.add({
      targets: this.bannerName,
      scale: 1.12,
      delay: 380,
      duration: 160,
      yoyo: true,
      ease: 'Sine.easeInOut',
    });
    this.tweens.add({
      targets: this.banner,
      x: W + 10,
      delay: 380 + 1800,
      duration: 300,
      ease: 'Back.easeIn',
      onComplete: () => this.banner.setVisible(false),
    });
  }

  onShieldBreak(e) {
    const r = this.run;
    this.cameras.main.shake(120, 0.005);
    const img = this.shieldFx;
    this.tweens.killTweensOf(img);
    img.setVisible(true).setAlpha(1).setAngle(0).setPosition(r.leadX, r.y);
    img.setDisplaySize(POWERUP_SIZE * 1.4, POWERUP_SIZE * 1.4);
    this.tweens.add({
      targets: img,
      scaleX: img.scaleX * 2.2,
      scaleY: img.scaleY * 2.2,
      angle: 720,
      alpha: 0,
      duration: 600,
      ease: 'Cubic.easeOut',
      onComplete: () => img.setVisible(false),
    });
    if (e.x === undefined || e.top === undefined) return; // older events carry no geometry
    this.spawnDebris(e);
  }

  // Bricks over both chimney segments, every k-th cell so one break stays near DEBRIS_PER_BREAK.
  spawnDebris(e) {
    const r = this.run;
    const cw = CONFIG.chimneyWidth * r.scale;
    const cols = Math.max(1, Math.round(cw / BRICK_W));
    const segs = [
      [0, e.top],
      [e.top + e.gap, H],
    ];
    let cells = 0;
    for (const [y0, y1] of segs) cells += cols * Math.max(0, Math.ceil((y1 - y0) / BRICK_H));
    const every = Math.max(1, Math.ceil(cells / (DEBRIS_PER_BREAK - 2)));
    const hx = e.hitX ?? r.leadX;
    const hy = e.hitY ?? r.y;
    const svy = e.vy ?? r.vy;
    const speed = speedFor(r.score, r.scale);
    let i = 0;
    const launch = (key, x, y) => {
      const dx = x - hx;
      const dy = y - hy;
      const d = Math.hypot(dx, dy) || 1;
      const near = Math.exp(-d / 110);
      const f = 650 * Math.exp(-d / 160);
      this.addDebris(
        key,
        x,
        y,
        (dx / d) * f + speed * 0.5 * near + (Math.random() - 0.5) * 60,
        (dy / d) * f + svy * 0.6 * near - Math.random() * 80,
      );
    };
    for (const [y0, y1] of segs) {
      for (let y = y0; y < y1; y += BRICK_H) {
        const row = Math.round(y / BRICK_H);
        for (let c = 0; c < cols; c += 1) {
          if (i++ % every !== 0) continue;
          const off = row % 2 ? BRICK_W / 2 : 0; // staggered like the wall
          launch(
            'brick1',
            e.x + Math.min(cw - BRICK_W / 2, c * BRICK_W + BRICK_W / 2 + off),
            y + BRICK_H / 2,
          );
        }
      }
    }
    launch('cap1', e.x + cw / 2, e.top - 5);
    launch('cap1', e.x + cw / 2, e.top + e.gap + 5);
  }

  addDebris(key, x, y, vx, vy) {
    if (this.debris.length < DEBRIS_MAX) {
      this.debris.push({ img: this.add.image(0, 0, key).setDepth(2.5) });
    }
    const d = this.debris[this.debrisNext];
    this.debrisNext = (this.debrisNext + 1) % DEBRIS_MAX;
    d.img.setTexture(key).setVisible(true).setAlpha(1).setPosition(x, y).setAngle(0);
    Object.assign(d, {
      x,
      y,
      vx,
      vy,
      angle: 0,
      spin: (Math.random() - 0.5) * 720,
      hw: d.img.width / 2,
      hh: d.img.height / 2,
      rest: 0,
      age: 0,
      alive: true,
    });
  }

  onDeliveryHit(e) {
    const r = this.run;
    const b = r.bonus;
    this.cameras.main.flash(120, 255, 240, 200);
    this.cameras.main.shake(90, 0.004);
    if (!b || b.side !== 'top') return;
    const c =
      b.chimneys.find((ch) => ch.hit && e.x !== undefined && Math.abs(ch.x - e.x) < 1) ??
      b.chimneys.find((ch) => ch.hit && !this.pops.has(ch));
    if (!c) return;
    const pop = { p: 0 };
    this.pops.set(c, pop);
    this.tweens.add({ targets: pop, p: 1, duration: POP_MS });
    const ox = c.x + (BONUS.topChimneyWidth * r.scale) / 2;
    const oy = b.chimneyY;
    for (let i = 0; i < 40; i += 1) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const v = 220 + Math.random() * 320;
      const gold = Math.random() < 0.65;
      this.addSpark(ox, oy, Math.cos(a) * v, Math.sin(a) * v, 0.7 + Math.random() * 0.5, {
        color: gold ? 0xffd54a : 0xffffff,
        size: 2 + Math.random() * 2.5,
        grav: 900,
        star: i % 6 === 0,
      });
    }
    for (let i = 0; i < 7; i += 1) {
      this.addSpark(
        ox + (Math.random() - 0.5) * 20,
        oy - 4,
        (Math.random() - 0.5) * 50,
        -40 - Math.random() * 50,
        0.9,
        {
          color: 0xe8e2d8,
          size: 7 + Math.random() * 5,
          grav: -30,
          grow: 14,
          alpha: 0.45,
        },
      );
    }
    const txt = this.plusTexts[this.plusNext];
    this.plusNext = (this.plusNext + 1) % this.plusTexts.length;
    this.tweens.killTweensOf(txt);
    txt
      .setVisible(true)
      .setAlpha(1)
      .setPosition(ox, oy - 30)
      .setScale(0.6);
    this.tweens.add({ targets: txt, scale: 1, duration: 180, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: txt,
      y: oy - 110,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
      onComplete: () => txt.setVisible(false),
    });
    const ids = deliveryTiersFor(e.hits ?? b.hits);
    const name = ids.length ? andenTierName(ids[ids.length - 1]) : null;
    if (name) this.showBanner(name);
  }

  addSpark(x, y, vx, vy, life, o) {
    const s = this.sparks.find((p) => !p.alive);
    if (!s) return;
    Object.assign(s, { x, y, vx, vy, life, max: life, alive: true, star: false, grow: 0, alpha: 1 }, o);
  }

  // Visual-only physics for sparks and chimney debris; never touches the run.
  stepFx(dt) {
    const r = this.run;
    const g = this.fx.clear();
    const scroll = r.mode === 'top' ? BONUS.topSpeed * r.scale : 0;
    for (const s of this.sparks) {
      if (!s.alive) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.alive = false;
        continue;
      }
      s.vy += s.grav * dt;
      s.x += (s.vx - scroll) * dt;
      s.y += s.vy * dt;
      s.size += s.grow * dt;
      const a = s.alpha * Math.min(1, (s.life / s.max) * 2);
      g.fillStyle(s.color, a);
      if (s.star)
        g.fillRect(s.x - s.size * 2, s.y - 0.75, s.size * 4, 1.5).fillRect(
          s.x - 0.75,
          s.y - s.size * 2,
          1.5,
          s.size * 4,
        );
      else if (s.grow) g.fillCircle(s.x, s.y, s.size);
      else g.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
    if (!this.debris.length) return;
    const speed = r.mode === 'main' ? speedFor(r.score, r.scale) : 0;
    const { half, halfH } = leadHitbox(r);
    for (const d of this.debris) {
      if (!d.alive) continue;
      d.age += dt;
      d.vy += DEBRIS_GRAVITY * dt;
      d.x += (d.vx - speed) * dt;
      d.y += d.vy * dt;
      d.angle += d.spin * dt;
      // Shove bricks out of the lead's hitbox along the shallow axis and fling them off him.
      const px = half + d.hw - Math.abs(d.x - r.leadX);
      const py = halfH + d.hh - Math.abs(d.y - r.y);
      if (px > 0 && py > 0) {
        if (px < py) {
          const sx = d.x < r.leadX ? -1 : 1;
          d.x += sx * px;
          d.vx = speed + sx * Math.max(Math.abs(d.vx - speed) * 0.5, 140);
        } else {
          const sy = d.y < r.y ? -1 : 1;
          d.y += sy * py;
          d.vy = r.vy + sy * Math.max(Math.abs(d.vy - r.vy) * 0.4, 90);
        }
        d.spin += (Math.random() - 0.5) * 400;
      }
      if (d.y + d.hh > H) {
        d.y = H - d.hh;
        d.vy = d.vy > 60 ? -d.vy * 0.3 : 0;
        d.vx *= 0.75;
        d.spin *= 0.5;
      }
      if (d.vy === 0 && d.y + d.hh >= H - 0.5) d.rest += dt * 1000;
      const fade = Math.min(1, Math.max(0, 1 - (d.rest - DEBRIS_REST_MS) / 400));
      if (fade <= 0 || d.x < -40 || d.x > W + 80 || d.age > 6) {
        d.alive = false;
        d.img.setVisible(false);
        continue;
      }
      d.img.setPosition(d.x, d.y).setAngle(d.angle).setAlpha(fade);
    }
  }

  clearDebris() {
    for (const d of this.debris) {
      d.alive = false;
      d.img.setVisible(false);
    }
  }

  clearFx() {
    this.clearDebris();
    for (const s of this.sparks) s.alive = false;
    this.fx.clear();
    this.tweens.killTweensOf([
      this.shieldFx,
      this.banner,
      this.bannerGlint,
      this.bannerName,
      ...this.plusTexts,
    ]);
    this.shieldFx.setVisible(false);
    this.banner.setVisible(false);
    this.plusTexts.forEach((t) => t.setVisible(false));
  }

  // Pooled brick TileSprites, one per chimney segment on screen.
  brickAt(i) {
    if (!this.bricks[i]) this.bricks[i] = this.add.tileSprite(0, 0, 1, 1, 'brick').setOrigin(0).setDepth(0.5);
    return this.bricks[i];
  }

  renderSleigh(r, ghost) {
    const alpha = ghost ? 0.45 : 1;
    this.sleigh.setAlpha(alpha);
    this.reindeer.forEach((img) => img.setAlpha(alpha));
    const reW = r.birdW * 0.55;
    const reH = reW * REINDEER_ASPECT;
    const xs = [
      r.leadX,
      r.playerX + Math.round(W * CONFIG.secondOffsetRatio),
      r.playerX + Math.round(W * CONFIG.thirdOffsetRatio),
    ];
    const lags = [TRAIL_LAG.lead, TRAIL_LAG.second, TRAIL_LAG.third];
    this.reindeer.forEach((img, i) => place(img, xs[i], r.trail[lags[i]], reW, reH));
    const sy = r.trail[Math.min(TRAIL_LEN - 1, SANTA_LAG)];
    place(this.sleigh, r.playerX, sy, r.birdW * 1.8, r.birdH * 1.4);
    // Presents in the sled, drawn above the sleigh.
    const sled = this.sledGfx.clear();
    for (let i = 0; i < r.presents; i += 1)
      drawPresent(sled, r.playerX - 14 + i * 12, sy - r.birdH * 0.45, 10);
  }
}

const BRICK_W = 20;
const BRICK_H = 10;

// One brick tile, staggered rows, mortar lines; drawn once and repeated by TileSprites.
function makeBrickTexture(scene) {
  const t = scene.make.graphics({ add: false });
  t.fillStyle(0x8a3b2c).fillRect(0, 0, BRICK_W, BRICK_H * 2);
  t.fillStyle(0xa04634)
    .fillRect(1, 1, BRICK_W - 2, BRICK_H - 2)
    .fillRect(0, BRICK_H + 1, BRICK_W / 2 - 1, BRICK_H - 2)
    .fillRect(BRICK_W / 2 + 1, BRICK_H + 1, BRICK_W / 2 - 1, BRICK_H - 2);
  t.fillStyle(0xb85a45, 0.6)
    .fillRect(1, 1, BRICK_W - 2, 2)
    .fillRect(0, BRICK_H + 1, BRICK_W / 2 - 1, 2)
    .fillRect(BRICK_W / 2 + 1, BRICK_H + 1, BRICK_W / 2 - 1, 2);
  t.generateTexture('brick', BRICK_W, BRICK_H * 2);
  // Loose debris: one brick and one cap stone, same palette.
  t.clear().fillStyle(0x8a3b2c).fillRect(0, 0, BRICK_W, BRICK_H);
  t.fillStyle(0xa04634).fillRect(1, 1, BRICK_W - 2, BRICK_H - 2);
  t.fillStyle(0xb85a45, 0.6).fillRect(1, 1, BRICK_W - 2, 2);
  t.generateTexture('brick1', BRICK_W, BRICK_H);
  t.clear().fillStyle(0x6f6a66).fillRect(0, 0, 24, 10);
  t.fillStyle(0x9a948e).fillRect(0, 0, 24, 3);
  t.fillStyle(0x4a4643).fillRect(0, 8, 24, 2);
  t.generateTexture('cap1', 24, 10);
  t.destroy();
}

// Brick shaft with side shading, a drop shadow and a stone cap on the open end ('down' hangs from the top).
function drawChimney(g, bricks, x, y, h, open, w = CONFIG.chimneyWidth) {
  const capH = 10;
  const capY = open === 'down' ? y + h - capH : y;
  g.fillStyle(0x0a1a33, 0.25).fillRect(x + w, y, 6, h); // shadow cast on the sky
  bricks.setPosition(x, y).setSize(w, h);
  bricks.tilePositionY = open === 'down' ? -h : 0; // anchor the pattern to the open end so it does not crawl
  g.fillStyle(0xffffff, 0.12).fillRect(x, y, 6, h);
  g.fillStyle(0x000000, 0.28).fillRect(x + w - 10, y, 10, h);
  g.fillStyle(0x000000, 0.3).fillRect(x, open === 'down' ? capY - 5 : capY + capH, w, 5); // cap shadow on the bricks
  g.fillStyle(0x0a1a33, 0.25).fillRect(x + w + 4, capY + 4, 6, capH);
  g.fillStyle(0x6f6a66).fillRect(x - 4, capY, w + 8, capH);
  g.fillStyle(0x9a948e).fillRect(x - 4, capY, w + 8, 3);
  g.fillStyle(0x4a4643).fillRect(x - 4, capY + capH - 2, w + 8, 2);
  if (open === 'up') g.fillStyle(0xf4f8ff).fillRect(x - 4, capY - 3, w + 8, 4); // snow on the lower chimney
}

// Gabled rooftops scrolling with the chimneys, dark with a snow line on each slope.
function drawRoofs(g, chimneyY, scrollX) {
  const base = chimneyY + 46;
  const step = 110;
  const off = ((scrollX % step) + step) % step;
  g.fillStyle(0x161026).fillRect(0, base, W, H - base);
  for (let x = off - step; x < W + step; x += step) {
    const peak = base - 34 - (Math.abs(Math.round((x - scrollX) / step)) % 2) * 10; // world index keeps heights stable
    g.fillStyle(0x221833).fillTriangle(x - step / 2 - 6, base, x + step / 2 + 6, base, x, peak);
    g.lineStyle(3, 0xeaf2ff, 0.85).beginPath();
    g.moveTo(x - step / 2 - 6, base)
      .lineTo(x, peak)
      .lineTo(x + step / 2 + 6, base)
      .strokePath();
    g.fillStyle(0xffd27a, 0.55).fillRect(x - 6, base + 30, 10, 12); // lit window
  }
  g.fillStyle(0xeaf2ff, 0.9).fillRect(0, base - 2, W, 3);
}

// An old wooden rafter: dark edges, grain lines, nails and a loose cobweb strand.
function drawRafter(g, beam) {
  const { x, y, w, h } = beam;
  const top = y === 0;
  g.fillStyle(0x000000, 0.35).fillRect(x + w, y, 6, h);
  g.fillStyle(0x4e3421).fillRect(x, y, w, h);
  g.fillStyle(0x6b4a2f).fillRect(x + 3, y, w - 7, h);
  g.fillStyle(0x2c1d12)
    .fillRect(x, y, 3, h)
    .fillRect(x + w - 4, y, 4, h);
  g.fillStyle(0x3b2817, 0.8);
  for (let i = 0; i < 3; i += 1) g.fillRect(x + 6 + i * ((w - 12) / 3), y, 1, h);
  g.fillStyle(0x2c1d12).fillEllipse(x + w * 0.55, y + h * 0.45, 6, 14); // knot
  const end = top ? y + h : y;
  g.fillStyle(0x2c1d12).fillRect(x, top ? end - 5 : end, w, 5);
  g.fillStyle(0xb9b3a8)
    .fillCircle(x + w / 2, top ? end - 14 : end + 14, 2)
    .fillCircle(x + w / 2, top ? 24 : H - 24, 2);
  if (top) {
    g.lineStyle(1, 0xd8d4cc, 0.35).beginPath();
    g.moveTo(x + w - 3, end)
      .lineTo(x + w + 4, end + 38)
      .strokePath();
    g.fillStyle(0x111111, 0.8).fillCircle(x + w + 4, end + 40, 2.5);
  }
}

// Corner cobweb: radial threads with sagging rings.
function drawCobweb(g, cx, cy, sx, sy, r) {
  g.lineStyle(1, 0xcfc8bc, 0.28);
  const angles = [0, 0.4, 0.8, 1.2, 1.57];
  for (const a of angles) {
    g.beginPath()
      .moveTo(cx, cy)
      .lineTo(cx + sx * Math.cos(a) * r, cy + sy * Math.sin(a) * r)
      .strokePath();
  }
  for (const k of [0.35, 0.6, 0.85]) {
    g.beginPath();
    angles.forEach((a, i) => {
      const px = cx + sx * Math.cos(a) * r * k;
      const py = cy + sy * Math.sin(a) * r * k;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.strokePath();
  }
}

function drawAttic(g) {
  g.fillStyle(0x0e0907).fillRect(0, 0, W, H);
  // Diagonal roof rafters in the far back, meeting at a ridge above the screen.
  g.fillStyle(0x1a110b);
  for (let i = -3; i <= 3; i += 1) {
    const x = W / 2 + i * 130;
    g.fillPoints(
      [
        { x: W / 2 - 8, y: -40 },
        { x: W / 2 + 8, y: -40 },
        { x: x + 12, y: H },
        { x: x - 12, y: H },
      ],
      true,
    );
  }
  g.fillStyle(0x20150d).fillRect(0, 210, W, 14).fillRect(0, 590, W, 14); // cross beams
  g.fillStyle(0x000000, 0.4).fillRect(0, 224, W, 5).fillRect(0, 604, W, 5);
  g.fillStyle(0x3a332c);
  for (const [nx, ny] of [
    [34, 216],
    [212, 217],
    [356, 596],
    [120, 597],
  ])
    g.fillCircle(nx, ny, 1.6);
  g.lineStyle(1, 0x050302, 0.9).beginPath();
  g.moveTo(300, 224).lineTo(306, 260).lineTo(301, 290).lineTo(309, 330).strokePath(); // crack
  g.beginPath().moveTo(70, 604).lineTo(64, 640).lineTo(72, 668).strokePath();
  drawCobweb(g, 0, 0, 1, 1, 90);
  drawCobweb(g, W, 0, -1, 1, 70);
  drawCobweb(g, 0, H, 1, -1, 60);
  drawCobweb(g, W, H, -1, -1, 80);
}

function drawPresent(g, x, y, size) {
  const h = size / 2;
  g.fillStyle(0xd23a3a).fillRect(x - h, y - h, size, size);
  g.fillStyle(0xfde68a)
    .fillRect(x - 1.5, y - h, 3, size)
    .fillRect(x - h, y - 1.5, size, 3);
}

// Hooks for Playwright: read-only snapshot of the run.
window.__andenDebug__ = {
  snapshot: () => {
    const r = window.__andenScene?.run;
    return (
      r && {
        state: r.state,
        y: r.y,
        score: r.score,
        chimneys: r.chimneys.length,
        scale: r.scale,
        shields: r.shields,
        ghost: ghostActive(r),
        powerups: r.powerups.length,
        mode: r.mode,
        presents: r.presents,
        portals: r.portals.length,
      }
    );
  },
  // Spawns a powerup just ahead of the lead at its current height.
  forcePowerup: (kind) => {
    const r = window.__andenScene?.run;
    if (r) r.powerups = [{ x: r.leadX + 40 * r.scale, y: r.y, kind, taken: false }];
  },
  // Opens a portal in the edge just ahead of the lead.
  forcePortal: (side) => {
    const r = window.__andenScene?.run;
    if (r) r.portals = [{ x: r.leadX + speedFor(r.score, r.scale) * 0.3, side }];
  },
  // Enters a bonus round at once.
  enterBonus: (side) => {
    const r = window.__andenScene?.run;
    if (!r) return;
    r.state = 'playing';
    r.graceLeft = 0;
    enterBonus(r, side);
  },
};

function place(img, x, y, w, h) {
  img.setPosition(x, y).setDisplaySize(w, h);
}

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'santa-canvas-wrap',
  width: W,
  height: H,
  backgroundColor: '#68b',
  dom: { createContainer: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: FlappyScene,
});
