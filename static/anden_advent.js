// Flappy Santa view. Rules live in anden_core.js; this file draws and handles input.
import {
  createRun,
  flap,
  step,
  previewActive,
  levelFor,
  ghostActive,
  enterBonus,
  speedFor,
  portalOpening,
  CONFIG,
  TRAIL_LEN,
} from './anden_core.js';
import { BONUS } from './anden_bonus.js';
import { deliveryTiersFor, andenTierName } from './anden_achievements.js';
import { showScores } from './arcade_scene.js';

const W = 400;
const H = 800;
const DEATH_PAUSE_MS = 1000;
const REINDEER_ASPECT = 148 / 109;
// Which trail entry each sprite samples: lead 0, then delayed followers.
const TRAIL_LAG = { lead: 0, second: 8, third: 16 };
const SANTA_LAG = 18;
const POWERUP_NAMES = { shield: 'Frostildstedets skjold', ghost: 'Misteltenens spøgelse' };
const POWERUP_SIZE = 28;
const BONUS_NAMES = { bottom: 'Under tagene', top: 'Over tagene' };

class FlappyScene extends Phaser.Scene {
  preload() {
    this.load.image('sleigh', '/static/sprites/santa_sleigh.png');
    this.load.image('reindeer1', '/static/sprites/reindeer1.png');
    this.load.image('reindeer2', '/static/sprites/reindeer2.png');
    this.load.image('reindeer3', '/static/sprites/reindeer3.png');
    this.load.image('pu-shield', '/static/sprites/snake/pu-shield.png');
    this.load.image('pu-ghost', '/static/sprites/snake/pu-ghost.png');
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
    this.puImgs = ['shield', 'ghost'].map((k) =>
      this.add.image(0, 0, `pu-${k}`).setDepth(3).setVisible(false),
    );

    this.input.on('pointerdown', () => this.onTap());
    this.input.keyboard.on('keydown-SPACE', () => this.onTap());
    this.sentTiers = new Set();
    window.__andenScene = this;
    this.newRun();
  }

  newRun() {
    this.run = createRun({ width: W, height: H });
    this.mode = 'main';
    this.drawSky();
    this.lastScore = 0;
    this.deathUntil = 0;
    this.busy = false;
    this.statusText.setText('');
    this.pickupText.setText('');
  }

  update() {
    if (this.busy) return;
    const dt = Math.min(this.game.loop.delta, 50) / 1000; // a backgrounded tab must not teleport the bird
    step(this.run, dt);
    for (const e of this.run.events.splice(0)) {
      if (e.type === 'pickup') this.flashPickup(POWERUP_NAMES[e.kind]);
      if (e.type === 'shieldBreak') this.cameras.main.shake(120, 0.005);
      if (e.type === 'portalEnter') this.flashPickup(BONUS_NAMES[e.side]);
      if (e.type === 'deliveryHit') this.cameras.main.flash(120, 255, 240, 200);
      if (e.type === 'delivery') {
        this.flashPickup(`${e.hits}/3 skorstene ramt`);
        this.sendTiers(deliveryTiersFor(e.hits));
      }
    }
    if (this.run.mode !== this.mode) {
      this.mode = this.run.mode;
      this.drawSky();
    }
    if (this.run.score > this.lastScore) {
      this.lastScore = this.run.score;
      if (this.run.score === CONFIG.levelTwoScore || this.run.score === CONFIG.levelThreeScore) {
        this.flash(`Level ${levelFor(this.run.score)}!`);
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

  async die() {
    this.busy = true;
    this.render();
    this.statusText.setText('Game Over! Try igen 🎅');
    this.deathUntil = this.time.now + DEATH_PAUSE_MS;
    // Wait on the browser clock: showScores pauses this scene, which would also freeze its timers.
    await new Promise((resolve) => setTimeout(resolve, DEATH_PAUSE_MS));
    await showScores(this, { gameId: 'flappy-santa', score: this.run.score, title: 'Ny high score!' });
    this.newRun();
  }

  drawSky() {
    this.sky.clear();
    if (this.mode === 'main') {
      this.sky.fillGradientStyle(0x7ec0ff, 0x7ec0ff, 0x5aa0d8, 0x5aa0d8, 1).fillRect(0, 0, W, H);
      return;
    }
    // Solid fills: the Canvas renderer ignores gradient fills.
    this.sky.fillStyle(this.mode === 'bottom' ? 0x2a1d14 : 0x0f1838).fillRect(0, 0, W, H);
    if (this.mode === 'top') {
      this.sky.fillStyle(0xffffff, 0.8);
      for (let i = 0; i < 40; i += 1) this.sky.fillRect((i * 97) % W, (i * 53) % (H / 2), 2, 2);
    }
  }

  render() {
    const r = this.run;
    const g = this.gfx.clear();
    this.scoreText.setText(`Score ${r.score}`);
    this.shieldText.setText(r.shields > 0 ? `🛡 ${r.shields}` : '');
    if (r.mode !== 'main') {
      this.puImgs.forEach((img) => img.setVisible(false));
      this.renderBonus(g, r);
      this.renderSleigh(r, false);
      return;
    }
    for (const c of r.chimneys) {
      if (c.broken) continue;
      g.fillStyle(0x88bb33).fillRect(c.x, 0, CONFIG.chimneyWidth, c.top);
      g.fillRect(c.x, c.top + r.gap, CONFIG.chimneyWidth, H - c.top - r.gap);
      g.fillStyle(0xaa3333).fillRect(c.x - 4, c.top - 8, CONFIG.chimneyWidth + 8, 8);
      g.fillRect(c.x - 4, c.top + r.gap, CONFIG.chimneyWidth + 8, 8);
    }
    if (previewActive(r)) g.lineStyle(2, 0xffffff, 0.8).strokeRect(W - 30, r.gapPlan, 14, r.gap);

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
    const w = portalOpening(r);
    for (const p of r.portals) {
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

  renderBonus(g, r) {
    const b = r.bonus;
    if (b.side === 'bottom') {
      for (const beam of b.beams) g.fillStyle(0x6b4a2f).fillRect(beam.x, beam.y, beam.w, beam.h);
      for (const p of b.presents) if (!p.taken) drawPresent(g, p.x, p.y, BONUS.presentSize);
    } else {
      const cw = BONUS.topChimneyWidth;
      g.fillStyle(0x2a1d3a).fillRect(0, b.chimneyY + 40, W, H - b.chimneyY - 40);
      for (const c of b.chimneys) {
        g.fillStyle(c.hit ? 0x88bb33 : 0xaa3333).fillRect(c.x, b.chimneyY, cw, H - b.chimneyY);
        g.fillStyle(0x222222).fillRect(c.x + 4, b.chimneyY, cw - 8, 6);
      }
      for (const d of b.drops) drawPresent(g, d.x, d.y, BONUS.presentSize);
    }
    const total = b.side === 'bottom' ? BONUS.bottomDurationMs : BONUS.topDurationMs;
    g.fillStyle(0xfde68a).fillRect(0, 0, (W * Math.max(0, b.timeLeft)) / total, 5);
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
