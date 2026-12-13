// Pac-Santa view: draws the maze and turns keys and swipes into queued turns.
// Rules live in pac_santa_core.js.
import {
  MAZE,
  DEATH_SECS,
  READY_SECS,
  STEP,
  POWERUP_CARDS,
  cardEffect,
  createGame,
  queueTurn,
  newlyIntroduced,
  posOf,
  routeTo,
  setWaypoint,
  tick,
  visionState,
} from './pac_santa_core.js';
import { showScores } from './arcade_scene.js';

const DEATH_LINES = [
  'Julen er aflyst',
  'Spøgelserne siger tak',
  'Kagemændene sørger ikke',
  'Julen døde. Godt gået',
  'Nissehuen er ledig',
];
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)];
import { transpose, cameraFor, tileAt } from './pac_orientation.js';
import {
  santaSpriteFacing,
  ghostKeyFor,
  showShyAlert,
  showSprintStreaks,
  introCardFor,
  GUIDE_CARD,
} from './pac_sprites.js';
import { feedbackFor, flakeScreen } from './pac_feedback.js';
import { reachedPacIds, pacTierName } from './pac_achievements.js';

// The hand-made maze is tall; landscape screens play it transposed so it fills the screen.
const ROWS = window.innerWidth > window.innerHeight ? transpose(MAZE) : MAZE;
const MAZE_W = ROWS[0].length;
const MAZE_H = ROWS.length;
const TILE = 24;
const MAX_STEPS = 10; // after a stall (hidden tab), drop the backlog instead of fast-forwarding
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

const SPRITE_NAMES = [
  'snow-pile',
  'santa-open',
  'santa-closed',
  'ghost-scared',
  'ghost-eyes',
  'ghost-frozen',
  'ghost-chaser-up',
  'ghost-chaser-down',
  'ghost-chaser-left',
  'ghost-chaser-right',
  'ghost-sprinter-up',
  'ghost-sprinter-down',
  'ghost-sprinter-left',
  'ghost-sprinter-right',
  'ghost-shy-up',
  'ghost-shy-down',
  'ghost-shy-left',
  'ghost-shy-right',
  'ghost-ambusher-up',
  'ghost-ambusher-down',
  'ghost-ambusher-left',
  'ghost-ambusher-right',
  'pu-shield',
  'pu-freeze',
  'pu-ghost',
  'candy-cane',
  'cookie',
];
const EFFECT_NAMES = { shield: 'Frostskjold', freeze: 'Snebold', ghost: 'Spøgelse' };

class PacScene extends Phaser.Scene {
  preload() {
    for (const key of SPRITE_NAMES) this.load.image(key, `/static/sprites/pac/${key}.png`);
  }

  create() {
    this.cameras.main.setBackgroundColor('#0b1a33');
    this.gfx = this.add.graphics();
    this.pathGfx = this.add.graphics().setDepth(2.5); // route dots: above cookies, below Santa and ghosts
    this.sprites = [];
    this.hudBar = this.add
      .rectangle(0, 0, MAZE_W * TILE, 26, 0x06201a, 0.85)
      .setOrigin(0)
      .setDepth(9);
    this.hud = this.add.text(8, 3, '', {
      fontFamily: 'Mountains of Christmas, Georgia, serif',
      fontSize: '18px',
      color: '#ffe27a',
    });
    this.hud.setDepth(10);
    // Small touch devices zoom in and follow Santa. The HUD stays put on the screen.
    this.zoomed = Boolean(navigator.maxTouchPoints > 0 || 'ontouchstart' in window);
    if (this.zoomed) for (const o of [this.hudBar, this.hud]) o.setScrollFactor(0);
    this.banner = this.add
      .text((MAZE_W * TILE) / 2, (MAZE_H * TILE) / 2, 'Klar!', {
        fontFamily: 'monospace',
        fontSize: '40px',
        color: '#ffd84d',
        stroke: '#0b1a33',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(10)
      .setVisible(false);
    this.start();
    this.showGuide(); // once per page load, not on every replay
    this.input.keyboard.on('keydown', (e) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key; // WASD works with Shift and Caps Lock
      if (this.card) return; // the loot card handles its own keys
      if (KEYS[key]) {
        e.preventDefault(); // arrows must steer Santa, not scroll the page
        queueTurn(this.g, KEYS[key]);
      }
    });
    this.input.on('pointerdown', (p) => (this.swipeStart = { x: p.x, y: p.y }));
    this.input.on('pointerup', (p) => {
      const moved =
        this.swipeStart && Math.max(Math.abs(p.x - this.swipeStart.x), Math.abs(p.y - this.swipeStart.y));
      if (moved >= SWIPE_PX) this.onSwipe(p);
      else {
        this.swipeStart = null;
        this.onTap(p);
      }
    });
    this.acc = 0;
    this.showVision = true; // the ghosts' sight tint; the view is the only place this lives
    window.__pacDebug__ = {
      snapshot: () => this.snapshot(),
      // Test hook: put the Sprinter out of the pen behind a wall from Santa, moving at once.
      setupSprinterBoost: () => {
        const { santa, ghosts } = this.g;
        const sp = ghosts.find((gh) => gh.personality === 'sprinter');
        if (!sp) return false;
        this.g.ghosts.forEach((gh) => (gh.releaseAt = Infinity)); // keep the others in the pen
        Object.assign(sp, { x: 1, y: 1, p: 0, dir: 'right', out: true, releaseAt: 0, boosted: false });
        this.g.santa = { ...santa, x: 6, y: 3 }; // behind the wall from the Sprinter at (1,1)
        return true;
      },
      // Test hook: put the Shy in open sight of Santa on an empty stretch, so its charge starts at once.
      setupShyCharge: () => {
        const { santa, ghosts } = this.g;
        const shy = ghosts.find((gh) => gh.personality === 'shy');
        if (!shy) return false;
        this.g.ghosts.forEach((gh) => (gh.releaseAt = Infinity)); // keep the others in the pen
        Object.assign(shy, {
          x: santa.x + 2,
          y: santa.y,
          p: 0,
          dir: 'left',
          out: true,
          releaseAt: 0,
          shy: null,
        });
        return true;
      },
      // Test hook: start the board at a level (with its roster) so a personality intro can be shown.
      jumpToLevel: (level) => {
        this.g = createGame(this.rows, level);
        this.g.level = level;
        this.g.status = 'playing';
        this.g.pause = 0;
        this.g.joined = newlyIntroduced(level); // the same rule a real level-up uses
        this.seenIntros = new Set();
        this.pendingIntros = [];
      },
      // Test hook: one life left and a ghost on Santa's tile, so the next tick ends the run.
      // A score above 0 is needed for the name prompt.
      endRunNow: () => {
        const { santa, ghosts } = this.g;
        this.g.lives = 1;
        this.g.score = Math.max(this.g.score, 10);
        Object.assign(ghosts[0], { x: santa.x, y: santa.y, frightened: false, eaten: false, releaseAt: 0 });
      },
      // Test hook: a ghost on Santa while he holds a shield, so the next tick is a shield save.
      // Returns the state before that tick.
      shieldHitNow: () => {
        const { santa, ghosts } = this.g;
        this.g.shields = Math.max(1, this.g.shields);
        const before = { shields: this.g.shields, lives: this.g.lives };
        Object.assign(ghosts[0], { x: santa.x, y: santa.y, frightened: false, eaten: false, releaseAt: 0 });
        return before;
      },
      // Test hook: leave one cookie right in front of Santa, so the next tick clears the level.
      clearLevelNow: () => {
        const { maze, santa } = this.g;
        maze.forEach((r) => r.forEach((c, x) => (r[x] = c === '.' || c === 'o' ? ' ' : c)));
        this.g.ghosts.forEach((gh) => (gh.releaseAt = Infinity));
        const [x, y] = this.aheadOfSanta();
        maze[y][x] = '.';
      },
      // Test hook: a powerup right in front of Santa, so the next tick picks it up.
      powerupNow: (kind) => {
        const [x, y] = this.aheadOfSanta();
        this.g.powerup = { kind, x, y, ttl: 50 };
      },
    };
  }

  // Turn Santa towards an open neighbour tile and return it (test hooks only).
  aheadOfSanta() {
    const { maze, santa } = this.g;
    const steps = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
    const dir = Object.keys(steps).find(
      (d) => !'#='.includes(maze[santa.y + steps[d][1]]?.[santa.x + steps[d][0]] ?? '#'),
    );
    santa.dir = dir;
    return [santa.x + steps[dir][0], santa.y + steps[dir][1]];
  }

  start() {
    this.rows = ROWS;
    this.g = createGame(this.rows);
    this.g.status = 'ready'; // the same "Klar!" breather as after a lost life, before the first move
    this.g.pause = READY_SECS;
    this.ended = false;
    this.shieldSaves = 0; // counts shield hits this run; read by the e2e test
    this.sentTiers = new Set(); // each tier is posted once per run
    this.seenCards = new Set(); // each powerup's loot card shows once per run
    this.seenIntros = new Set(); // each personality's intro card shows once per run
    this.pendingIntros = []; // intro cards waiting for the open card to close
    this.ringSecs = 3; // Santa's gold ring shows for this long once play starts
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

  // A tap sets a waypoint on the nearest tile (within half a tile of the tap). Off-maze or no route: ignored.
  onTap(p) {
    // worldX/worldY: the tap in the zoomed maze, not the screen (p.x/p.y ignore the camera zoom)
    const t = tileAt({ x: p.worldX, y: p.worldY }, TILE);
    if (t.x < 0 || t.y < 0 || t.x >= MAZE_W || t.y >= MAZE_H) return;
    setWaypoint(this.g, t);
  }

  // The dotted route Santa will follow, so the player sees the path before the audible.
  drawWaypoint() {
    const route = this.g.waypoint ? routeTo(this.g, this.g.waypoint) : null;
    if (!route) return;
    this.pathGfx.fillStyle(0xffe27a, 0.9);
    for (const t of route) this.pathGfx.fillCircle(t.x * TILE + TILE / 2, t.y * TILE + TILE / 2, 3);
  }

  // Fixed-step logic, drawn every frame: rules see the same STEP whatever the frame rate.
  update(_, delta) {
    this.acc = Math.min(this.acc + delta / 1000, MAX_STEPS * STEP);
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.step();
    }
    this.draw();
  }

  step() {
    if (this.card) return; // the loot card holds the game
    if (this.g.status === 'over') {
      if (!this.ended) {
        this.ended = true;
        this.endRun();
      }
      return;
    }
    if (this.g.status === 'playing' && this.ringSecs > 0) this.ringSecs -= STEP;
    const before = { lives: this.g.lives, level: this.g.level, shields: this.g.shields };
    tick(this.g, STEP);
    const fx = feedbackFor(before, this.g);
    if (fx.lostLife) this.cameras.main.shake(300, 0.012);
    if (fx.levelUp) this.levelBanner(fx.level);
    if (fx.shieldSaved) this.shieldSaved(this.g.shieldSave);
    this.sendReachedTiers();
    const kind = this.g.pickedUp;
    if (kind && !this.seenCards.has(kind)) {
      this.seenCards.add(kind);
      this.showCard(kind);
    }
    // A new personality joins on this level: one intro card per personality per run.
    for (const p of this.g.joined ?? []) {
      if (this.seenIntros.has(p)) continue;
      this.seenIntros.add(p);
      this.pendingIntros.push(p);
    }
    // Intro cards wait for the board to be playing, so they never cover the Klar! breather.
    if (this.pendingIntros.length && !this.card && this.g.status === 'playing')
      this.showIntro(this.pendingIntros.shift());
  }

  // A frost shield took a ghost hit: the shield count drops, the HUD flashes and a burst shows where it happened.
  shieldSaved(at) {
    this.shieldSaves += 1;
    this.hudFlash?.remove();
    this.hudBar.setFillStyle(0x3d7fd9, 0.95);
    this.hudFlash = this.time.delayedCall(350, () => this.hudBar.setFillStyle(0x06201a, 0.85));
    this.tweens.add({ targets: this.hud, scale: 1.25, duration: 120, yoyo: true, ease: 'Quad.easeOut' });
    if (!at) return;
    const x = at.x * TILE + TILE / 2;
    const y = at.y * TILE + TILE / 2;
    const ring = this.add.circle(x, y, TILE / 2, 0xbfe9ff, 0.5).setDepth(4);
    const icon = this.add
      .image(x, y, 'pu-shield')
      .setDisplaySize(TILE + 6, TILE + 6)
      .setDepth(4);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.tweens.add({
        targets: [ring, icon],
        alpha: 0,
        duration: 400,
        onComplete: () => [ring, icon].forEach((o) => o.destroy()),
      });
      return;
    }
    this.tweens.add({
      targets: ring,
      scale: 2.4,
      alpha: 0,
      duration: 500,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
    this.tweens.add({
      targets: icon,
      scaleX: icon.scaleX * 1.8,
      scaleY: icon.scaleY * 1.8,
      alpha: 0,
      angle: 90,
      duration: 500,
      ease: 'Cubic.easeOut',
      onComplete: () => icon.destroy(),
    });
  }

  // "Level N" sweeps across the board once a new level starts; skipped for reduced motion.
  levelBanner(level) {
    const w = MAZE_W * TILE;
    const t = this.add
      .text(w + 200, (MAZE_H * TILE) / 2, `Bane ${level}`, {
        fontFamily: 'Mountains of Christmas, Georgia, serif',
        fontSize: '44px',
        color: '#ffe27a',
        stroke: '#06201a',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(11);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.time.delayedCall(900, () => t.destroy());
      return;
    }
    this.tweens.chain({
      targets: t,
      tweens: [
        { x: w / 2, duration: 450, ease: 'Cubic.easeOut' },
        { alpha: 0, delay: 300, duration: 300, onComplete: () => t.destroy() },
      ],
    });
  }

  // Loot card, same markup and styles as Snake's. The game waits until it is closed.
  showCard(kind) {
    const c = POWERUP_CARDS[kind];
    const panel = document.createElement('dialog');
    panel.className = 'arcade-panel arcade-card';
    panel.setAttribute('aria-labelledby', 'arcade-card-title');
    panel.innerHTML = `
      <img class="arcade-card-art" alt="">
      <header>
        <p class="arcade-kicker">Du fandt</p>
        <h2 id="arcade-card-title" class="arcade-card-title" tabindex="-1" autofocus></h2>
        <p class="arcade-card-flavor"></p>
      </header>
      <div class="arcade-card-effect"><p class="arcade-kicker">Virkning</p><p></p></div>
      <button class="arcade-action" type="button">Fortsæt</button>`;
    panel.querySelector('img').src = `/static/sprites/pac/pu-${kind}.png`;
    panel.querySelector('h2').textContent = c.name;
    panel.querySelector('.arcade-card-flavor').textContent = c.flavor;
    panel.querySelector('.arcade-card-effect p:last-child').textContent = cardEffect(kind, this.g.level);
    panel.querySelector('button').addEventListener('click', () => this.dismissCard());
    panel.addEventListener('keydown', (e) => {
      e.stopPropagation(); // keys on the card must not steer Santa
      if (![' ', 'Enter'].includes(e.key) || e.target.tagName !== 'H2') return;
      e.preventDefault();
      if (!e.repeat) this.dismissCard();
    });
    panel.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.dismissCard();
    });
    this.card = panel;
    this.cardReady = false;
    document.body.append(panel);
    panel.showModal();
    setTimeout(() => (this.cardReady = true), 250); // ignore the key or tap that was already held
  }

  // Intro card for a new personality: the loot card's markup, with the personality's own text.
  showIntro(personality) {
    const c = introCardFor(personality);
    if (!c) return;
    const panel = document.createElement('dialog');
    panel.className = 'arcade-panel arcade-card';
    panel.setAttribute('aria-labelledby', 'arcade-card-title');
    panel.innerHTML = `
      <header>
        <p class="arcade-kicker">Nyt monster</p>
        <h2 id="arcade-card-title" class="arcade-card-title" tabindex="-1" autofocus></h2>
        <p class="arcade-card-flavor"></p>
      </header>
      <div class="arcade-card-effect"><p class="arcade-kicker">Kendetegn</p><p></p></div>
      <button class="arcade-action" type="button">Fortsæt</button>`;
    panel.querySelector('h2').textContent = c.title;
    panel.querySelector('.arcade-card-flavor').textContent = c.flavor;
    panel.querySelector('.arcade-card-effect p:last-child').textContent = c.tell;
    panel.querySelector('button').addEventListener('click', () => this.dismissCard());
    panel.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (![' ', 'Enter'].includes(e.key) || e.target.tagName !== 'H2') return;
      e.preventDefault();
      if (!e.repeat) this.dismissCard();
    });
    panel.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.dismissCard();
    });
    this.card = panel;
    this.cardReady = false;
    document.body.append(panel);
    panel.showModal();
    setTimeout(() => (this.cardReady = true), 250);
  }

  // Run guide: the start of every run. Same markup and handling as the intro cards.
  showGuide() {
    const c = GUIDE_CARD;
    const panel = document.createElement('dialog');
    panel.className = 'arcade-panel arcade-card';
    panel.setAttribute('aria-labelledby', 'arcade-card-title');
    panel.innerHTML = `
      <header>
        <p class="arcade-kicker"></p>
        <h2 id="arcade-card-title" class="arcade-card-title" tabindex="-1" autofocus></h2>
        <p class="arcade-card-flavor"></p>
      </header>
      <div class="arcade-card-effect"><p class="arcade-kicker">Sådan spiller du</p><ul></ul></div>
      <button class="arcade-action" type="button">Start</button>`;
    panel.querySelector('.arcade-kicker').textContent = c.kicker;
    panel.querySelector('h2').textContent = c.title;
    panel.querySelector('.arcade-card-flavor').textContent = c.flavor;
    const list = panel.querySelector('.arcade-card-effect ul');
    for (const rule of c.rules) {
      const li = document.createElement('li');
      li.textContent = rule;
      list.append(li);
    }
    panel.querySelector('button').addEventListener('click', () => this.dismissCard());
    panel.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (![' ', 'Enter'].includes(e.key) || e.target.tagName !== 'H2') return;
      e.preventDefault();
      if (!e.repeat) this.dismissCard();
    });
    panel.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.dismissCard();
    });
    this.card = panel;
    this.cardReady = false;
    document.body.append(panel);
    panel.showModal();
    setTimeout(() => (this.cardReady = true), 250);
  }

  // Back to the board with the same "Klar!" breather as after a death or a new level.
  dismissCard() {
    if (!this.card || !this.cardReady) return;
    this.card.close();
    this.card.remove();
    this.card = null;
    this.g.status = 'ready';
    this.g.pause = READY_SECS;
    if (this.pendingIntros.length) this.showIntro(this.pendingIntros.shift());
  }

  // Same flow as Snake: post every reached tier once per run, show the name when the server has it.
  sendReachedTiers() {
    const sent = this.sentTiers;
    for (const id of reachedPacIds(this.g)) {
      if (sent.has(id)) continue;
      sent.add(id);
      fetch('/api/achievements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ achievement_id: id }),
        credentials: 'same-origin',
      })
        .then((response) => {
          if (!response.ok) throw new Error('Achievement not saved');
          const hint = document.getElementById('achievement-hint');
          if (this.sentTiers !== sent || !hint) return;
          clearTimeout(this.achievementTimer);
          hint.textContent = `✦ ${pacTierName(id)}`;
          this.achievementTimer = setTimeout(() => (hint.textContent = ''), 2800);
        })
        .catch(() => sent.delete(id)); // offline or failed: try again on the next tick
    }
  }

  async endRun() {
    this.draw();
    await new Promise((r) => setTimeout(r, 600));
    await showScores(this, {
      gameId: 'pac-santa',
      score: this.g.score,
      title: 'Pac-Santa',
      message: pick(DEATH_LINES),
    });
    this.restart();
  }

  // Camera on small devices: zoom so the screen's narrow side shows 2/3 of the maze, and follow Santa.
  followSanta() {
    if (!this.zoomed) return;
    // The camera works in game units; FIT scales the whole canvas to the screen, so this is the view.
    const { width, height } = this.scale.gameSize;
    const cam = cameraFor({
      w: MAZE_W * TILE,
      h: MAZE_H * TILE,
      viewW: width,
      viewH: height,
      santaX: posOf(this.g.santa).x * TILE + TILE / 2,
      santaY: posOf(this.g.santa).y * TILE + TILE / 2,
    });
    this.cameras.main.setZoom(cam.zoom);
    this.cameras.main.centerOn(cam.x, cam.y);
  }

  draw() {
    const g = this.g;
    this.followSanta();
    this.gfx.clear();
    const items = [];
    this.pathGfx.clear();
    this.drawWaypoint();
    // Vision cones: each live ghost tints the tiles it can see. Faint when passive, stronger when locked on.
    if (g.status === 'playing' && this.showVision)
      for (const gh of g.ghosts) {
        if (gh.eaten || gh.frightened) continue;
        const v = visionState(g, gh);
        const alpha = v.locked ? 0.3 : 0.08;
        for (const t of v.tiles)
          this.gfx
            .fillStyle(v.locked ? 0xff5a4d : 0xbfe9ff, alpha)
            .fillRect(t.x * TILE, t.y * TILE, TILE, TILE);
      }
    this.rows.forEach((row, y) =>
      [...row].forEach((c, x) => {
        const px = x * TILE;
        const py = y * TILE;
        if (c === '#') this.drawWall(x, y, px, py);
        if (c === '=') this.drawGate(px, py);
        if (g.maze[y][x] === '.') items.push({ key: 'cookie', x: px + TILE / 2, y: py + TILE / 2, s: 14 });
        if (g.maze[y][x] === 'o')
          items.push({ key: 'candy-cane', x: px + TILE / 2, y: py + TILE / 2, s: 22 });
      }),
    );
    for (const pile of g.piles)
      items.push({ key: 'snow-pile', x: pile.x * TILE + TILE / 2, y: pile.y * TILE + TILE / 2, s: TILE + 6 });
    if (g.powerup) {
      const p = g.powerup;
      this.drawGlow(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, TILE, 0xffe27a, 0.25);
      items.push({ key: `pu-${p.kind}`, x: p.x * TILE + TILE / 2, y: p.y * TILE + TILE / 2, s: TILE + 4 });
    }
    const facing = santaSpriteFacing(g.santa.dir);
    const angle = facing.angle ?? 0;
    const flip = facing.flip;
    const chomp = g.santa.p < 0.5 ? 'santa-open' : 'santa-closed'; // one chomp per tile
    const sp = posOf(g.santa);
    const sx = sp.x * TILE + TILE / 2;
    const sy = sp.y * TILE + TILE / 2;
    const dying = g.status === 'dying';
    if (!dying) {
      this.drawGlow(sx, sy, TILE * 0.75, 0xfff1a8, 0.2);
      if (this.ringSecs > 0) this.gfx.lineStyle(3, 0xffe27a, 0.95).strokeCircle(sx, sy, TILE * 0.9); // shows where Santa is, early on
    }
    // Death: Santa spins and shrinks away where he was caught; the ghosts vanish, like in Pac-Man.
    const left = dying ? Math.max(0, g.pause / DEATH_SECS) : 1;
    const spin = angle + (1 - left) * 720;
    items.push({
      actor: true,
      key: dying ? 'santa-closed' : chomp,
      x: sx,
      y: sy,
      s: (TILE + 8) * left,
      angle: spin,
      flip,
      alpha: g.effects.ghost > 0 ? 0.45 : 1, // see-through in ghost form, like Snake's ghost
    });
    if (!dying)
      g.ghosts.forEach((gh, i) => {
        const key = ghostKeyFor(gh, i, { allFrozen: g.effects.freeze > 0, scaredSecsLeft: g.frightened });
        const s = gh.eaten ? TILE - 4 : TILE + 6;
        const p = posOf(gh);
        const x = p.x * TILE + TILE / 2;
        const y = p.y * TILE + TILE / 2;
        items.push({ key, x, y, s, actor: true });
        // Overlays are drawn in code, not in the sprite: a Shy "!" before a charge, Sprinter streaks always.
        if (!gh.eaten && showShyAlert(gh.shy)) this.drawShyAlert(x, y - TILE * 1.1);
        if (!gh.eaten && showSprintStreaks(gh)) this.drawStreaks(x, y, gh.dir);
      });
    // Whirled snow: a dot near the floor, a six-armed snowflake when close to the camera.
    // Each flake fades out over its life.
    for (const w of g.whirl) {
      const f = flakeScreen(w.x * TILE + TILE / 2, w.y * TILE + TILE / 2, w.z);
      const a = 1 - w.age / w.life;
      if (!f.arms) {
        this.gfx.fillStyle(0xffffff, a).fillCircle(f.x, f.y, f.r);
        continue;
      }
      this.gfx.lineStyle(1.5, 0xffffff, a);
      for (let k = 0; k < 6; k++) {
        const t = (k / 6) * Math.PI * 2 + w.age * 2; // slow spin
        this.gfx.lineBetween(f.x, f.y, f.x + Math.cos(t) * f.r * 1.6, f.y + Math.sin(t) * f.r * 1.6);
      }
    }
    // Reuse sprite objects across frames instead of creating new ones every tick.
    items.forEach((it, i) => {
      this.sprites[i] ??= this.add.image(0, 0, it.key).setDepth(it.actor ? 3 : 2);
      this.sprites[i].setTexture(it.key).setPosition(it.x, it.y).setDisplaySize(it.s, it.s).setVisible(true);
      this.sprites[i]
        .setAngle(it.angle ?? 0)
        .setFlipX(Boolean(it.flip))
        .setAlpha(it.alpha ?? 1);
    });
    this.sprites.slice(items.length).forEach((s) => s.setVisible(false));
    const active = Object.keys(g.effects).filter((k) => g.effects[k] > 0);
    const fx = active.map((k) => EFFECT_NAMES[k]).join(' ');
    const shields = g.shields > 0 ? `${EFFECT_NAMES.shield} x${g.shields}` : '';
    this.hud.setText(`Point ${g.score}   Liv ${g.lives}   Bane ${g.level}   ${shields} ${fx}`.trimEnd());
    this.banner.setVisible(g.status === 'ready');
  }

  // Candy-cane bar across the pen gate: red and white stripes.
  drawGate(px, py) {
    const y = py + TILE / 2 - 3;
    this.gfx.fillStyle(0xffffff).fillRect(px, y, TILE, 6);
    this.gfx.fillStyle(0xd13b4a);
    for (let x = px + 3; x < px + TILE; x += 8) this.gfx.fillRect(x, y, 4, 6);
  }

  // Soft light under Santa and the powerup so they stand out against the walls.
  // The Shy's warning: a red "!" over its head, drawn in code so it stays crisp at any size.
  drawShyAlert(x, y) {
    // White halo first, so the red mark reads over the blue floor and dark walls.
    this.gfx
      .fillStyle(0xffffff)
      .fillRoundedRect(x - 5, y - 14, 10, 24, 3)
      .fillCircle(x, y + 13, 5);
    this.gfx
      .fillStyle(0xd13b4a)
      .fillRoundedRect(x - 3, y - 11, 6, 18, 2)
      .fillCircle(x, y + 11, 3.5);
  }

  // Sprinter's speed streaks: three short lines trailing behind it, opposite its facing.
  drawStreaks(x, y, dir) {
    // Trails point back the way the ghost came: opposite its facing. White under blue so they read on the floor.
    const [dx, dy] = { left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1] }[dir] ?? [-1, 0];
    for (const [color, width] of [
      [0xffffff, 4],
      [0x2b8cff, 2],
    ]) {
      this.gfx.lineStyle(width, color, 1);
      for (const off of [-6, 0, 6]) {
        const ox = dy !== 0 ? off : 0;
        const oy = dx !== 0 ? off : 0;
        const sx = x + dx * (TILE * 0.6) + ox;
        const sy = y + dy * (TILE * 0.6) + oy;
        this.gfx.lineBetween(sx, sy, sx + dx * TILE * 0.9, sy + dy * TILE * 0.9);
      }
    }
  }

  drawGlow(x, y, r, color, alpha) {
    this.gfx.fillStyle(color, alpha).fillCircle(x, y, r);
  }

  // Walls are inset blocks; a side that touches another wall is filled so the maze reads as one shape.
  drawWall(x, y, px, py) {
    const open = (dx, dy) => !'#='.includes(this.rows[y + dy]?.[x + dx] ?? ' ');
    const inset = 3;
    this.gfx.fillStyle(0x1f4d7a).fillRect(px, py, TILE, TILE);
    this.gfx.fillStyle(0x3b6ea5);
    this.gfx.fillRect(px + inset, py + inset, TILE - inset * 2, TILE - inset * 2);
    if (!open(0, -1)) this.gfx.fillRect(px + inset, py, TILE - inset * 2, inset);
    if (!open(0, 1)) this.gfx.fillRect(px + inset, py + TILE - inset, TILE - inset * 2, inset);
    if (!open(-1, 0)) this.gfx.fillRect(px, py + inset, inset, TILE - inset * 2);
    if (!open(1, 0)) this.gfx.fillRect(px + TILE - inset, py + inset, inset, TILE - inset * 2);
    // Snow on the top edge where the wall faces open floor.
    if (open(0, -1)) this.gfx.fillStyle(0xf4fbff).fillRect(px, py, TILE, 4);
  }

  snapshot() {
    const g = this.g;
    const cam = this.cameras.main;
    return {
      camera: {
        zoom: cam.zoom,
        zoomed: this.zoomed,
        view: [this.scale.gameSize.width, this.scale.gameSize.height],
      },
      status: g.status,
      waypoint: g.waypoint,
      score: g.score,
      lives: g.lives,
      level: g.level,
      flawless: g.flawless,
      powerup: g.powerup,
      effects: g.effects,
      shields: g.shields,
      shieldSaves: this.shieldSaves,
      santa: { x: g.santa.x, y: g.santa.y },
      frightened: g.frightened,
      ghosts: g.ghosts.map((gh, i) => ({
        personality: gh.personality,
        mode: gh.shy?.mode ?? null,
        boosted: Boolean(gh.boosted),
      })),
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
