// Reindeer Rush view: draws the run and turns input into core actions. Rules are in reindeer_core.js.
import {
  createRun,
  tick,
  jump,
  releaseJump,
  duck,
  dash,
  STEP,
  REINDEER_X,
  DASH_COOLDOWN,
  PRESENT_BONUS,
  SNOWMAN_BONUS,
  CAVE_DEPTH,
  floorBelow,
  swipeAction,
  HITBOX_STAND,
  enterNightmare,
  endNightmare,
} from './reindeer_core.js';
import { createMusic } from './anden_music.js';
import { reachedNightmareIds, nightmareTierName } from './reindeer_achievements.js';
import { showScores } from './arcade_scene.js';
import { worldFor, shouldRebuild } from './world_fit.js';
import { needsInstallHint, showInstallHint } from './install_hint.js';
import { frameFor, runFrameMs, RUDOLPH_FRAMES } from './reindeer_frames.js';
import { cameraTarget, followCamera, TAU } from './reindeer_camera.js';
import { NIGHTMARE_SCENES, sceneKey, HEAD_KEY } from './rr_nightmares.js';

const DESIGN_H = 260; // design height the rules are tuned for; the world fills the screen (see world_fit.js)
const MIN_W = 640; // phones play landscape, so the 640-wide level fits every screen
// Phones in portrait get the rotate overlay and a paused run. Keep in sync with .rotate-overlay in app.src.css.
const PORTRAIT_QUERY = '(orientation: portrait) and (max-width: 900px)';
const isPortraitPhone = () => window.matchMedia(PORTRAIT_QUERY).matches;
const ZOOM = 1.3; // world px per design px on screen: >1 zooms out so the player sees further ahead
const world = worldFor(window.innerWidth, window.innerHeight, DESIGN_H * ZOOM, MIN_W * ZOOM);
const W = world.width;
const H = world.height;
const SWIPE_PX = 24; // same swipe threshold as Snake
const ART = {
  'bg-sky': 'rr2/bg-sky.png',
  'bg-far': 'rr2/bg-far.png',
  'bg-near': 'rr2/bg-near.png',
  'ground-tile': 'rr2/ground-tile.png',
  'ground-left': 'rr2/ground-left.png',
  'ground-right': 'rr2/ground-right.png',
  snowman: 'rr2/snowman.png',
  icicles: 'rr2/icicles.png',
  'present-red': 'rr2/present-red.png',
  'present-green': 'rr2/present-green.png',
  'present-gold': 'rr2/present-gold.png',
  puff: 'rr2/fx-snowpuff.png',
  sparkle: 'rr2/fx-sparkle.png',
  'bg-lake': 'rr2/bg-lake.png',
  'bg-cave': 'rr2/bg-cave.png',
  star: 'rr2/star.png',
  candy: 'rr2/candy.png',
  [HEAD_KEY]: 'rudolph/head.png',
};
const SPRITE = { ...RUDOLPH_FRAMES, ...ART };
const PRESENT_KEYS = ['present-red', 'present-green', 'present-gold'];
// Parallax: fraction of world speed per layer, and where its bottom edge sits (fraction of the ground line).
const LAYERS = [
  { key: 'bg-sky', speed: 0.05 },
  { key: 'bg-far', speed: 0.2 },
  { key: 'bg-near', speed: 0.5 },
];
const GROUND_K = 0.5; // ground art scale: the 96 px tile draws 48 px tall
const CAP_PAD = 8; // px of outline/air above the snow cap in the ground art (source px)
const BODY_TOP = 56; // source rows 56..92 of the ground tile: ice body below the drips, repeated down to the bottom
const BODY_H = 36;
const FADE_H = 80; // source px over which the ground body fades to the pit colour
const CAP_H = 90; // ground tile rows kept for the top strip; 90..95 is a dark outline
const BG_K = 0.3; // far/near art scale: pines a bit taller than Rudolph
const NEAR_CUT = 668; // near layer is cropped above its snow bank, which otherwise reads as a floor to run on
const NEAR_LIFT = 14; // px the cropped tree line sits above the ground line
const PIT_TOP = -NEAR_LIFT; // pit fill starts where the tree line ends
const DEATH_LINES = {
  snowman: 'Bonk! Snemanden vandt.',
  icicle: 'Av! Husk at dukke dig.',
  fell: 'Ned i sneen!',
};
const DEATH_PAUSE_MS = 1600;
// Start guide, same arcade-card markup as the Pac-Santa guide.
const GUIDE_CARD = {
  kicker: 'Rudolph drømmer',
  title: 'Noget venter i mørket',
  flavor:
    'Kender du det, når en drøm vender tilbage? Noget venter på Rudolph i mørket. Hjælp ham med at løbe fra det...',
  rules: [
    'Swipe op for at hoppe. Hold for et højere hop.',
    'Swipe ned for at dukke dig.',
    'Swipe højre for at dashe.',
    'Mellemrum, ↓ og → virker også.',
  ],
};
const NIGHTMARE_EXIT_FADE_S = 3; // the spooky song lingers after Rudolph wakes
const DREAM_INTRO_MS = 1500; // 'Rudolph drømmer...' card before the nightmare scene starts
const WAKE_MS = 2200; // wake-up card after a nightmare, so the player sees how it ended
const WAKE_FADE_MS = 400;
const MAX_SCROLL = 250; // design px the camera may rise; backdrop layers are sized to cover it
const MAX_DROP = CAVE_DEPTH + 40; // design px the camera may sink to follow Rudolph into a cave
const BOTTOM = H + MAX_DROP + 40; // world y that ground bodies and fills reach down to
const LAKE_K = 0.55; // frozen lake strip scale
const LAKE_DEEP = 0x010e34; // colour at the bottom edge of the lake art, continued below it
const CAVE_K = 0.6; // cave backdrop tile scale
const CAVE_RIM = 10; // px of dark rock along the cave ceiling, above the icicle fringe
const ROOF_H = 40; // px of ice body under a roof platform (the forest lane over a cave)
const PICKUP_SIZE = { present: [22, 24], candy: [14, 26], star: [28, 28] };

class ReindeerScene extends Phaser.Scene {
  preload() {
    for (const [key, file] of Object.entries(SPRITE)) this.load.image(key, `/static/sprites/${file}`);
    this.load.audio('jump', '/static/jump.mp3');
    this.load.audio('coin', '/static/coin.mp3');
    this.load.audio('death', '/static/explosion.mp3');
    this.load.audio('spooky', '/static/spooky.mp3');
  }

  create() {
    this.makeBackdrop();
    this.textures.get('ground-tile').add('body', 0, 0, BODY_TOP, 256, BODY_H);
    this.textures.get('ground-tile').add('cap', 0, 0, 0, 256, CAP_H); // without the bottom outline
    this.textures.get('ground-tile').add('lip', 0, 0, 0, 256, BODY_TOP + 8); // snow only: thin floating ledges
    // End caps: only the snow part; the body tiles under them so their rounded bottom does not show.
    this.textures.get('ground-left').add('snow', 0, 0, 0, 87, BODY_TOP);
    this.textures.get('ground-right').add('snow', 0, 0, 0, 87, BODY_TOP);
    this.flakes = Array.from({ length: 40 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      v: 20 + Math.random() * 40,
      depth: 0.6 + Math.random() * 0.8, // parallax: nearer flakes whisk past faster
    }));
    this.snowGfx = this.add.graphics().setDepth(8).setScrollFactor(0);
    // Built hidden up front and reused: creating sprites mid-run made frames hitch at high speed.
    // Sizes cover the most seen on screen at once in long simulated runs; the pools still grow if needed.
    const fill = (n, make) => Array.from({ length: n }, make);
    this.platformParts = fill(24, () => this.newPlatformParts());
    this.snowmanImgs = fill(6, () => this.newPoolItem('snowman'));
    this.icicleImgs = fill(8, () => this.newPoolItem(null));
    this.presentImgs = fill(44, () => this.newPoolItem(PRESENT_KEYS[0]));
    this.signTexts = fill(4, () => this.newSign());
    this.caveImgs = fill(3, () => this.newCave());
    this.ghosts = fill(8, () => this.add.image(0, 0, 'run-1').setVisible(false)); // dash trail, 220 ms / 35 ms
    this.ghostI = 0;
    this.presentColour = new WeakMap();
    this.presentCount = 0;
    this.reindeer = this.add.image(REINDEER_X, 0, 'run-1').setOrigin(0.5, 1).setDepth(5);
    this.puffs = this.add
      .particles(0, 0, 'puff', {
        speed: { min: 20, max: 70 },
        angle: { min: 180, max: 360 },
        scale: { start: 0.45, end: 0.1 },
        alpha: { start: 0.9, end: 0 },
        lifespan: 380,
        gravityY: 120,
        emitting: false,
      })
      .setDepth(6);
    this.sparkles = this.add
      .particles(0, 0, 'sparkle', {
        speed: { min: 40, max: 140 },
        scale: { start: 0.6, end: 0 },
        lifespan: 500,
        emitting: false,
      })
      .setDepth(6);
    this.makeHud();
    this.portalGfx = this.add.graphics().setDepth(4);
    this.iceGlow = this.add.graphics().setDepth(3.9); // danger halo behind obstacle icicles
    this.music = { model: createMusic(), track: this.sound.add('spooky') };
    this.nightmareOverlay = this.add
      .rectangle(0, 0, W, H, 0x05030f, 0.85)
      .setOrigin(0)
      .setDepth(20)
      .setScrollFactor(0)
      .setVisible(false);
    this.nightmareText = this.add
      .text(W / 2, H / 2, 'Rudolph drømmer...', {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#c4b5fd',
        stroke: '#0d093a',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(21)
      .setScrollFactor(0)
      .setVisible(false);

    this.busy = false;
    this.legPhase = 0; // run frames elapsed, see reindeer_frames.js
    this.airMs = 0; // time since leaving the ground, for the takeoff crouch
    this.drag = null;
    this.squash = { x: 1, y: 1 }; // eases back to 1, see easeSquash
    for (const k of ['SPACE', 'UP']) {
      this.input.keyboard.on(`keydown-${k}`, (e) => !e.repeat && this.pressJump());
      this.input.keyboard.on(`keyup-${k}`, () => this.letGo());
    }
    this.input.keyboard.on('keydown-DOWN', (e) => !e.repeat && this.slide());
    this.input.keyboard.on('keydown-RIGHT', () => this.dashNow());
    this.input.on('pointerdown', (p) => {
      this.drag = { x: p.x, y: p.y };
    });
    this.input.on('pointermove', (p) => this.onDrag(p));
    this.input.on('pointerup', () => this.onRelease());
    window.__rrDebug__ = {
      scene: this,
      snapshot: () => ({
        state: this.run.state,
        score: this.run.score,
        y: this.run.y,
        grounded: this.run.grounded,
        ducking: this.run.ducking,
        speed: this.run.speed,
        platforms: this.run.platforms.map((p) => ({ x: p.x, y: p.y, w: p.w })),
        snowmen: this.run.snowmen.length,
        snowmanX: this.run.snowmen.map((s) => s.x),
        icicles: this.run.icicles.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })),
        presents: this.run.presents.map((g) => ({ x: g.x, y: g.y })),
        presentsCollected: this.run.presentsCollected,
        secrets: this.run.secrets,
        chunks: this.run.chunks.map((c) => c.name),
        deathReason: this.run.deathReason,
        camY: this.cameras.main.scrollY,
        nightmareQueue: [...this.run.nightmareQueue],
        escapes: this.run.escapes,
        portals: this.run.presents.filter((g) => g.kind === 'nightmare').map((g) => ({ x: g.x, y: g.y })),
      }),
      // Test hook: enter the queue head (or a named kind) right now, as if a portal was touched.
      enterNightmare: (kind) => enterNightmare(this.run, kind),
    };
    this.newRun();
    this.showGuide(); // once per page load, not on every replay
  }

  // Start guide: the Pac-Santa guide card. The run is held (busy) until it closes.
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
    const close = () => {
      if (!ready) return;
      panel.close();
      panel.remove();
      this.busy = false;
      // After the guide, so its Start tap does not clear the tip before it is read.
      showInstallHint(
        document.getElementById('status'),
        needsInstallHint({
          ua: navigator.userAgent,
          touchPoints: navigator.maxTouchPoints,
          installed:
            navigator.standalone === true ||
            window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches,
        }),
      );
    };
    let ready = false;
    panel.querySelector('button').addEventListener('click', close);
    panel.addEventListener('keydown', (e) => {
      e.stopPropagation(); // keys on the card must not reach the run
      if (![' ', 'Enter'].includes(e.key) || e.target.tagName !== 'H2') return;
      e.preventDefault();
      if (!e.repeat) close();
    });
    panel.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });
    this.busy = true;
    document.body.append(panel);
    panel.showModal();
    setTimeout(() => (ready = true), 250);
  }

  // Three tiling layers. The sky fills the screen; mountains and pines are scaled to Rudolph (physics stay at
  // design px) so the pines' snow bank lines up with the ground. Below it a dark fill makes gaps read as pits.
  makeBackdrop() {
    // Vertical fade to the pit colour, laid over each platform body below its first tile row.
    const fade = this.textures.createCanvas('ground-fade', 1, 64);
    const grad = fade.context.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(10, 21, 64, 0)');
    grad.addColorStop(1, 'rgba(10, 21, 64, 1)');
    fade.context.fillStyle = grad;
    fade.context.fillRect(0, 0, 1, 64);
    fade.refresh();
    const groundY = H * 0.7;
    this.textures.get('bg-near').add('trees', 0, 0, 0, 1024, NEAR_CUT);
    this.layers = LAYERS.map((l, i) => {
      // The sky covers the width (one moon on screen) and hangs from the top; its bottom hides behind the hills.
      const skyPad = MAX_SCROLL * l.speed; // the sky shifts down this far at full scroll
      const k = i === 0 ? Math.max((H + skyPad) / 762, W / 1024) : BG_K;
      const bottom = [762 * k - skyPad, groundY - 30, groundY - NEAR_LIFT][i];
      // WebGL wraps the tile vertically too, so the top edge would sample the opaque bottom row as a thin
      // line. Hills and pines start a few transparent rows down: skip SEAM rows so the edge blends with air.
      const seam = i === 0 ? 0 : 2;
      const srcH = (i === 2 ? NEAR_CUT : 762) - seam;
      const ts = this.add
        .tileSprite(0, bottom, W, srcH * k, l.key, i === 2 ? 'trees' : undefined)
        .setOrigin(0, 1)
        .setDepth(i * 0.1)
        .setScrollFactor(0, l.speed);
      ts.setTileScale(k, k);
      ts.tilePositionY = seam;
      return { ...l, ts, k };
    });
    // Frozen lake under the tree line, moving with the near layer; its dark bottom colour continues below.
    const lakeTop = groundY + PIT_TOP;
    this.lake = this.add
      .tileSprite(0, lakeTop, W, 752 * LAKE_K, 'bg-lake')
      .setOrigin(0, 0)
      .setDepth(0.3)
      .setScrollFactor(0, LAYERS[2].speed);
    this.lake.setTileScale(LAKE_K, LAKE_K);
    this.add
      .rectangle(0, lakeTop + 752 * LAKE_K - 1, W, BOTTOM, LAKE_DEEP)
      .setOrigin(0, 0)
      .setDepth(0.3)
      .setScrollFactor(0, LAYERS[2].speed);
  }

  makeHud() {
    const style = {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#fff3b0',
      stroke: '#0d093a',
      strokeThickness: 3,
    };
    this.label = this.add
      .text(W - 12, 10, '', style)
      .setOrigin(1, 0)
      .setDepth(9)
      .setScrollFactor(0);
    this.presentIcon = this.add
      .image(W - 12, 34, 'present-red')
      .setOrigin(1, 0)
      .setDisplaySize(16, 18)
      .setDepth(9)
      .setScrollFactor(0);
    this.presentLabel = this.add
      .text(W - 34, 34, '', style)
      .setOrigin(1, 0)
      .setDepth(9)
      .setScrollFactor(0);
    this.starIcon = this.add
      .image(W - 12, 70, 'star')
      .setOrigin(1, 0)
      .setDisplaySize(18, 18)
      .setDepth(9)
      .setScrollFactor(0)
      .setVisible(false);
    this.starLabel = this.add
      .text(W - 34, 70, '', style)
      .setOrigin(1, 0)
      .setDepth(9)
      .setScrollFactor(0);
    this.dashBar = this.add.graphics().setDepth(9).setScrollFactor(0);
    this.hint = this.add
      .text(W / 2, H * 0.3, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#fde68a',
        stroke: '#0d093a',
        strokeThickness: 3,
        align: 'center',
        wordWrap: { width: W - 40 },
      })
      .setOrigin(0.5)
      .setDepth(9)
      .setScrollFactor(0);
  }

  newRun() {
    if (rebuildPending) return location.reload(); // a rotation during the score dialog waits until it closes
    this.run = createRun({ width: W, height: H, scale: 1 }); // physics stay at design size; the taller world only shows more sky
    this.busy = false;
    this.accum = 0;
    this.wasGrounded = true;
    this.ghostMs = 0;
    this.squash = { x: 1, y: 1 };
    this.tweens.killTweensOf(this.reindeer);
    this.reindeer.setRotation(0).setAlpha(1);
    this.hint.setVisible(false);
    this.sentTiers = new Set();
    this.inNightmare = false;
    this.hideDream();
    this.stopMusic();
    this.cameras.main.setScroll(0, 0);
    this.drawRun();
  }

  pressJump() {
    if (this.busy || isPortraitPhone()) return;
    if (this.run.state === 'dead') return this.newRun();
    const vy = this.run.vy;
    jump(this.run, true);
    if (this.run.state === 'running') this.hint.setVisible(false);
    if (this.run.vy !== vy) this.sound.play('jump', { volume: 0.4 });
  }

  letGo() {
    if (this.busy || this.run.state !== 'running') return;
    releaseJump(this.run);
  }

  slide() {
    if (this.busy || isPortraitPhone()) return;
    duck(this.run);
  }

  dashNow() {
    if (this.busy || isPortraitPhone() || this.run.state === 'dead') return;
    dash(this.run);
  }

  // One action per touch, picked once the finger has moved SWIPE_PX. A swipe up stays held until release.
  onDrag(p) {
    if (!this.drag || this.drag.used) return;
    const action = swipeAction(p.x - this.drag.x, p.y - this.drag.y, SWIPE_PX);
    if (!action) return;
    this.drag.used = action;
    if (action === 'jump') this.pressJump();
    else if (action === 'duck') this.slide();
    else this.dashNow();
  }

  // A tap that never became a swipe is a short hop.
  onRelease() {
    if (this.drag && !this.drag.used) this.pressJump();
    this.letGo();
    this.drag = null;
  }

  update(_t, delta) {
    this.drawSnow(delta);
    this.driveMusic(Math.min(delta, 100) / 1000);
    if (this.busy || isPortraitPhone()) return;
    const r = this.run;
    this.handleEvents();
    if (r.state === 'nightmare') return;
    const snowmen = r.snowmen.slice();
    const presents = r.presents.slice();
    // Fixed-step simulation: the same rules whatever the frame rate.
    this.accum += Math.min(delta, 100) / 1000;
    while (this.accum >= STEP) {
      tick(r, STEP);
      this.accum -= STEP;
      if (r.state === 'dead') break;
    }
    for (const s of snowmen) if (!s.alive) this.smash(s);
    for (const g of presents) if (g.collected && g.kind !== 'nightmare') this.collect(g);
    this.handleEvents();
    if (r.state === 'dead') return this.die();
    if (r.state === 'nightmare') return this.drawRun();
    this.scrollLayers(delta);
    this.followRudolph(delta);
    // Render the time left in the accumulator: shift the view by the scroll it stands for, so the world moves
    // evenly every frame instead of 0 or 2 ticks' worth on displays that are not exactly 60 Hz.
    this.cameras.main.scrollX = r.speed * this.accum;
    this.legPhase += delta / runFrameMs(r.speed);
    this.airMs = r.grounded ? 0 : this.airMs + delta;
    if (r.grounded && !this.wasGrounded) this.land();
    if (!r.grounded && this.wasGrounded && r.vy < 0) this.squash = { x: 0.85, y: 1.18 };
    this.wasGrounded = r.grounded;
    this.easeSquash(delta);
    this.dashTrail(delta);
    this.drawRun();
  }

  handleEvents() {
    const m = this.music.model;
    for (const e of this.run.events.splice(0)) {
      if (e.type === 'nightmareWarn') {
        this.music.track.stop();
        m.warn(e.leadS);
        this.music.track.play({ volume: 0, loop: true });
      }
      if (e.type === 'nightmareMiss') m.miss();
      if (e.type === 'nightmareEnter') {
        if (!m.isPlaying()) {
          // Entered without a warning (test hook): start the song quickly.
          m.warn(0.5);
          this.music.track.play({ volume: 0, loop: true });
        }
        m.enter();
      }
    }
    if (this.run.state === 'nightmare' && !this.inNightmare) {
      this.inNightmare = true;
      this.startNightmare(this.run.nightmare.kind, (escaped) => this.finishNightmare(escaped));
    }
  }

  // The one place a nightmare mini game plugs in: run it for `kind`, then call onDone(escaped).
  startNightmare(kind, onDone) {
    this.nightmareOverlay.setVisible(true);
    this.nightmareText.setVisible(true);
    this.time.delayedCall(DREAM_INTRO_MS, () => {
      this.nightmareText.setVisible(false);
      const key = sceneKey(kind);
      this.scene.launch(key, {
        width: W,
        height: H,
        headKey: HEAD_KEY,
        onDone: (escaped) => {
          this.scene.stop(key);
          onDone(escaped);
        },
      });
    });
  }

  // Rudolph wakes up: a card says how the dream ended, then the run resumes. `busy` holds the run still meanwhile.
  finishNightmare(escaped) {
    this.inNightmare = false;
    const run = this.run;
    if (run.state !== 'nightmare') return this.hideDream(); // a new run started meanwhile
    endNightmare(run, escaped);
    this.music.model.exit(NIGHTMARE_EXIT_FADE_S);
    this.accum = 0;
    this.busy = true;
    const n = run.escapes;
    const text = escaped
      ? `Rudolph vågner udhvilet ✦\nMareridt overvundet: ${n}`
      : 'Rudolph vågner med et skrig!\nHjertet hamrer... men han løber videre.';
    this.nightmareOverlay
      .setFillStyle(escaped ? 0x3a2a05 : 0x3a0508, 0.85)
      .setAlpha(1)
      .setVisible(true);
    this.nightmareText
      .setText(text)
      .setColor(escaped ? '#ffe27a' : '#fca5a5')
      .setAlpha(1)
      .setVisible(true);
    if (escaped) {
      this.nightmareText.setScale(0.6);
      this.tweens.add({ targets: this.nightmareText, scale: 1, duration: 400, ease: 'Back.Out' });
      this.sendTiers(reachedNightmareIds(n));
    } else {
      this.cameras.main.shake(300, 0.012);
    }
    this.time.delayedCall(WAKE_MS, () => {
      if (this.run !== run) return;
      this.tweens.add({
        targets: [this.nightmareOverlay, this.nightmareText],
        alpha: 0,
        duration: WAKE_FADE_MS,
        onComplete: () => this.hideDream(),
      });
      this.busy = false;
    });
  }

  hideDream() {
    this.nightmareOverlay.setVisible(false).setAlpha(1).setFillStyle(0x05030f, 0.85);
    this.nightmareText.setVisible(false).setAlpha(1).setColor('#c4b5fd').setText('Rudolph drømmer...');
  }

  // Same flow as Flappy Santa: post each tier once, show the name when saved, retry on failure.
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
          hint.textContent = `✦ ${nightmareTierName(id)}`;
          this.achievementTimer = setTimeout(() => (hint.textContent = ''), 2800);
        })
        .catch(() => this.sentTiers.delete(id));
    }
  }

  driveMusic(dt) {
    const { model, track } = this.music;
    if (!model.isPlaying()) return;
    const v = model.tick(dt);
    if (model.isPlaying()) track.setVolume(v);
    else track.stop();
  }

  stopMusic() {
    this.music.model.stop();
    this.music.track.stop();
  }

  // Vertical follow: Rudolph rises on screen at takeoff and the camera catches up. On death it holds still.
  followRudolph(delta) {
    const cam = this.cameras.main;
    const r = this.run;
    const target = Math.min(MAX_DROP, Math.max(-MAX_SCROLL, cameraTarget(r.y, r.groundY, floorBelow(r))));
    cam.scrollY = followCamera(cam.scrollY, target, Math.min(delta, 100) / 1000, TAU);
  }

  scrollLayers(delta) {
    for (const l of this.layers) l.ts.tilePositionX += (this.run.speed * l.speed * delta) / 1000 / l.k;
    this.lake.tilePositionX += (this.run.speed * LAYERS[2].speed * delta) / 1000 / LAKE_K;
  }

  land() {
    this.squash = { x: 1.2, y: 0.8 };
    this.puffs.explode(6, REINDEER_X, this.run.y);
  }

  easeSquash(delta) {
    const t = Math.min(1, delta / 90);
    this.squash.x += (1 - this.squash.x) * t;
    this.squash.y += (1 - this.squash.y) * t;
  }

  // Fading copies of Rudolph left behind while dashing.
  dashTrail(delta) {
    if (this.run.dashTimer <= 0) return;
    this.ghostMs -= delta;
    if (this.ghostMs > 0) return;
    this.ghostMs = 35;
    const g = this.ghosts[this.ghostI++ % this.ghosts.length];
    this.tweens.killTweensOf(g);
    g.setPosition(this.reindeer.x, this.reindeer.y)
      .setTexture(this.reindeer.texture.key)
      .setVisible(true)
      .setOrigin(0.5, 1)
      .setDisplaySize(this.reindeer.displayWidth, this.reindeer.displayHeight)
      .setTint(0xff6b6b)
      .setAlpha(0.5)
      .setDepth(4.5);
    this.tweens.add({
      targets: g,
      alpha: 0,
      x: g.x - 40,
      duration: 220,
      onComplete: () => g.setVisible(false),
    });
  }

  smash(s) {
    this.puffs.explode(14, s.x + s.w / 2, s.y - s.h / 2);
    this.popText(`+${SNOWMAN_BONUS}`, s.x + s.w / 2, s.y - s.h);
  }

  collect(g) {
    this.sparkles.explode(8, g.x, g.y);
    this.popText(g.kind === 'star' ? `Hemmelighed! +${g.bonus}` : `+${g.bonus}`, g.x, g.y - 14);
    if (g.kind === 'star') this.sparkles.explode(24, g.x, g.y);
    this.sound.play('coin', { volume: 0.3, rate: g.kind === 'star' ? 1.5 : 1 });
  }

  popText(text, x, y) {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#fff3b0',
        stroke: '#0d093a',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(9);
    this.tweens.add({ targets: t, y: y - 30, alpha: 0, duration: 650, onComplete: () => t.destroy() });
  }

  async die() {
    this.busy = true;
    this.stopMusic();
    this.drawRun();
    this.hint.setText(DEATH_LINES[this.run.deathReason] ?? 'Av!').setVisible(true);
    this.sound.play('death', { volume: 0.5 });
    await new Promise((r) => this.time.delayedCall(100, r)); // hit-stop
    this.cameras.main.shake(220, 0.01);
    this.tweens.add({
      targets: this.reindeer,
      angle: -200,
      y: this.reindeer.y + H * 0.5,
      duration: 900,
      ease: 'Quad.easeIn',
    });
    await new Promise((r) => this.time.delayedCall(DEATH_PAUSE_MS, r));
    await showScores(this, { gameId: 'reindeer-rush', score: this.run.score, title: 'Reindeer Rush' });
    this.newRun();
  }

  drawRun() {
    const r = this.run;
    this.label.setText(`Score ${r.score}`);
    this.presentLabel.setText(String(r.presentsCollected));
    this.starIcon.setVisible(r.secrets > 0);
    this.starLabel.setText(r.secrets > 0 ? String(r.secrets) : '');
    // Cave backdrops sit under the course, from the ground line down: tiled at a fixed scale (not stretched),
    // with an icicle fringe as the ceiling so the cut against the sky reads as a cave mouth.
    r.zones.forEach((z, i) => {
      const c = (this.caveImgs[i] ??= this.newCave());
      const k = CAVE_K;
      c.bg
        .setVisible(true)
        .setPosition(z.x, z.y)
        .setSize(z.w, BOTTOM - z.y)
        .setTileScale(k, k);
      c.bg.tilePositionX = 0;
      c.rim.setVisible(true).setPosition(z.x, z.y).setSize(z.w, CAVE_RIM);
      const fk = 0.35;
      c.fringe
        .setVisible(true)
        .setPosition(z.x, z.y + CAVE_RIM - 2)
        .setSize(z.w, 128 * fk)
        .setTileScale(fk, fk);
    });
    for (let i = r.zones.length; i < this.caveImgs.length; i += 1)
      for (const part of Object.values(this.caveImgs[i])) part.setVisible(false);
    r.signs.forEach((sg, i) => {
      this.signTexts[i] ??= this.newSign();
      this.signTexts[i].setText(sg.text).setPosition(sg.x, sg.y).setVisible(true);
    });
    for (let i = r.signs.length; i < this.signTexts.length; i += 1) this.signTexts[i].setVisible(false);
    this.drawDashBar();
    r.platforms.forEach((p, i) => this.placePlatform(i, p));
    for (let i = r.platforms.length; i < this.platformParts.length; i += 1)
      for (const part of Object.values(this.platformParts[i])) part.setVisible(false);
    // Drawn at its box height so the hat top is the hit line; a bit wider than the art aspect so it reads.
    this.placeAll(
      this.snowmanImgs,
      () => 'snowman',
      r.snowmen,
      (img, s) => {
        img
          .setOrigin(0.5, 1)
          .setPosition(s.x + s.w / 2, s.y)
          .setDisplaySize(s.h * (86 / 128) * 1.15, s.h)
          .setDepth(4);
      },
    );
    // The cluster's tip is the bottom of its box; the art hangs taller than the box above it.
    // The cave fringe uses the same art as scenery, so deadly icicles get a red tint and a pulsing red halo.
    const glow = this.iceGlow.clear();
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 140);
    this.placeAll(this.icicleImgs, null, r.icicles, (ts, c) => {
      const h = c.h * 1.8;
      const k = h / 128;
      ts.setOrigin(0, 1)
        .setPosition(c.x, c.y + c.h)
        .setSize(c.w, h)
        .setTileScale(k, k)
        .setTint(0xff9a9a)
        .setDepth(4);
      ts.tilePositionX = 0;
      glow
        .fillStyle(0xff2d2d, 0.25 + 0.25 * pulse)
        .fillRoundedRect(c.x - 6, c.y + c.h - h - 4, c.w + 12, h + 10, 8);
      glow
        .lineStyle(2, 0xff4d4d, 0.6 + 0.4 * pulse)
        .strokeRoundedRect(c.x - 6, c.y + c.h - h - 4, c.w + 12, h + 10, 8);
    });
    const pickups = r.presents.filter((g) => g.kind !== 'nightmare');
    this.drawPortals(r.presents.filter((g) => g.kind === 'nightmare'));
    this.placeAll(
      this.presentImgs,
      (i) => this.colourFor(pickups[i]),
      pickups,
      (img, g) => {
        const [w, h] = PICKUP_SIZE[g.kind ?? 'present'];
        const pulse = g.kind === 'star' ? 1 + 0.12 * Math.sin(this.time.now / 120) : 1;
        img
          .setOrigin(0.5)
          .setPosition(g.x, g.y)
          .setDisplaySize(w * pulse, h * pulse)
          .setDepth(4);
      },
    );

    // Reindeer frame by state. All frames share one canvas, so draw them at the standing size: the slide art
    // already sits low in its canvas, and scaling it to the duck hitbox made Rudolph shrink.
    const key = frameFor(r, this.legPhase, this.airMs);
    const baseH = HITBOX_STAND.h * r.scale * 1.8;
    this.reindeer.setTexture(key).setPosition(REINDEER_X + this.cameras.main.scrollX, r.y);
    const baseW = baseH * (this.reindeer.width / this.reindeer.height);
    this.reindeer.setDisplaySize(baseW * this.squash.x, baseH * this.squash.y);
  }

  // A dark pulsing swirl with a red glow: graphics only, no art.
  drawPortals(portals) {
    const g = this.portalGfx.clear();
    const t = this.time.now / 1000;
    for (const p of portals) {
      const pulse = 1 + 0.15 * Math.sin(t * 4);
      g.fillStyle(0xb91c1c, 0.25).fillCircle(p.x, p.y, 24 * pulse);
      g.fillStyle(0x1e0b2e, 0.95).fillCircle(p.x, p.y, 16 * pulse);
      g.lineStyle(2, 0xef4444, 0.8);
      for (let k = 0; k < 3; k++) {
        const a = t * 3 + (k * 2 * Math.PI) / 3;
        g.beginPath();
        g.arc(p.x, p.y, 10 * pulse, a, a + 1.6);
        g.strokePath();
      }
    }
  }

  colourFor(g) {
    if (g.kind && g.kind !== 'present') return g.kind;
    if (!this.presentColour.has(g))
      this.presentColour.set(g, PRESENT_KEYS[this.presentCount++ % PRESENT_KEYS.length]);
    return this.presentColour.get(g);
  }

  drawDashBar() {
    const g = this.dashBar.clear();
    const w = 60;
    const ready = 1 - this.run.dashCooldown / DASH_COOLDOWN;
    g.fillStyle(0x0d093a, 0.7).fillRect(W - 12 - w, 58, w, 6);
    g.fillStyle(ready >= 1 ? 0xff6b6b : 0x94a3b8, 1).fillRect(W - 12 - w, 58, w * ready, 6);
  }

  // A platform: snow-capped strip on top (caps at both ends), ice body tiled down to the bottom of the screen.
  // Only the on-screen part is drawn, with the pattern anchored to the platform so it does not crawl.
  placePlatform(i, p) {
    const k = GROUND_K;
    const parts = (this.platformParts[i] ??= this.newPlatformParts());
    const capW = Math.min(87 * k, p.w / 2);
    const top = p.y - CAP_PAD * k;
    const ledge = p.look === 'ledge';
    parts.top.setFrame(ledge ? 'lip' : 'cap');
    const x0 = Math.max(p.x + capW, -10);
    const x1 = Math.min(p.x + p.w - capW, W + 30);
    parts.top.setVisible(x1 - x0 >= 1); // a sub-pixel tileSprite has a 0-size canvas and breaks drawImage
    if (x1 - x0 >= 1) {
      parts.top
        .setPosition(x0, top)
        .setSize(x1 - x0, (ledge ? BODY_TOP + 8 : CAP_H) * k)
        .setTileScale(k, k);
      parts.top.tilePositionX = (x0 - p.x) / k;
    }
    const bx0 = Math.max(p.x + 3 * k, -10);
    const bx1 = Math.min(p.x + p.w - 3 * k, W + 30);
    // Roofs (forest lane over a cave) are thick slabs; cave platforms are pillars with no fade to the pit colour.
    const by = top + BODY_TOP * k - 1; // starts under the caps' snow; the cap strip covers it in the middle
    const bottom = p.look === 'roof' ? by + ROOF_H : BOTTOM;
    parts.body.setVisible(!ledge && bx1 - bx0 >= 1);
    if (!ledge && bx1 - bx0 >= 1) {
      parts.body
        .setPosition(bx0, by)
        .setSize(bx1 - bx0, Math.max(1, bottom - by))
        .setTileScale(k, k);
      parts.body.tilePositionX = (bx0 - p.x) / k;
    }
    // Darken the body below the first tile row so tall platforms do not read as a wall of ice.
    const fadeH = p.look === 'roof' ? ROOF_H / 2 : FADE_H * k;
    const fy = p.look === 'roof' ? bottom - fadeH : top + (BODY_TOP + 36) * k;
    const showFade = !ledge && p.look !== 'cave' && bx1 - bx0 >= 1 && fy < BOTTOM;
    parts.fade.setVisible(showFade);
    parts.deep.setVisible(showFade && p.look !== 'roof' && fy + fadeH < BOTTOM);
    if (showFade) {
      parts.fade.setPosition(bx0, fy).setDisplaySize(bx1 - bx0, fadeH);
      parts.deep.setPosition(bx0, fy + fadeH).setSize(bx1 - bx0, Math.max(1, BOTTOM - fy - fadeH));
    }
    parts.left
      .setVisible(true)
      .setPosition(p.x, top)
      .setDisplaySize(capW, BODY_TOP * k);
    parts.right
      .setVisible(true)
      .setPosition(p.x + p.w, top)
      .setDisplaySize(capW, BODY_TOP * k);
  }

  // Flakes hang in the world and fall; the camera runs right through them, so on screen they slide
  // left at the run speed (scaled by depth for parallax). New flakes enter from the right and the top.
  drawSnow(delta) {
    const g = this.snowGfx.clear();
    g.fillStyle(0xffffff, 0.8);
    const speed = this.run?.state === 'running' ? this.run.speed : 0;
    const dt = delta / 1000;
    for (const f of this.flakes) {
      f.y += f.v * dt;
      f.x -= speed * f.depth * dt;
      if (f.x < -4) {
        f.x = W + Math.random() * 40;
        f.y = Math.random() * H;
      } else if (f.y > H + 4) {
        f.x = Math.random() * W;
        f.y = -4;
      }
      g.fillCircle(f.x, f.y, 1.4);
    }
  }

  // Show one object per item from a pool, hiding unused ones. keyFor null means a tiling icicle sprite.
  placeAll(pool, keyFor, items, place) {
    items.forEach((item, i) => {
      pool[i] ??= this.newPoolItem(keyFor && keyFor(i));
      if (keyFor) pool[i].setTexture(keyFor(i));
      pool[i].setVisible(true);
      place(pool[i], item, i);
    });
    for (let i = items.length; i < pool.length; i += 1) pool[i].setVisible(false);
  }

  // Pool factories: objects start hidden; the draw code shows and places them.
  newPoolItem(key) {
    const o = key ? this.add.image(0, 0, key) : this.add.tileSprite(0, 0, 1, 1, 'icicles');
    return o.setVisible(false);
  }

  newSign() {
    return this.add
      .text(0, 0, '', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: '#fff3b0',
        backgroundColor: '#3b2414',
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0.5, 1)
      .setDepth(3)
      .setVisible(false);
  }

  newCave() {
    return {
      bg: this.add
        .tileSprite(0, 0, 1, 1, 'bg-cave')
        .setOrigin(0)
        .setDepth(1)
        .setTint(0xb0c4ff)
        .setVisible(false),
      rim: this.add.rectangle(0, 0, 1, 1, LAKE_DEEP).setOrigin(0).setDepth(1.1).setVisible(false),
      fringe: this.add.tileSprite(0, 0, 1, 1, 'icicles').setOrigin(0).setDepth(1.1).setVisible(false),
    };
  }

  newPlatformParts() {
    const parts = {
      body: this.add.tileSprite(0, 0, 1, 1, 'ground-tile', 'body').setOrigin(0).setDepth(2),
      top: this.add.tileSprite(0, 0, 1, 1, 'ground-tile', 'cap').setOrigin(0).setDepth(2.1),
      left: this.add.image(0, 0, 'ground-left', 'snow').setOrigin(0).setDepth(2.2),
      right: this.add.image(0, 0, 'ground-right', 'snow').setOrigin(1, 0).setDepth(2.2),
      fade: this.add.image(0, 0, 'ground-fade').setOrigin(0).setDepth(2.05),
      deep: this.add.rectangle(0, 0, 1, 1, 0x0a1540).setOrigin(0).setDepth(2.05),
    };
    for (const p of Object.values(parts)) p.setVisible(false);
    return parts;
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO, // WebGL where available: the big scrolling tile layers are much cheaper on the GPU
  parent: 'reindeer-canvas',
  width: W,
  height: H,
  backgroundColor: '#0d093a',
  dom: { createContainer: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [ReindeerScene, ...Object.values(NIGHTMARE_SCENES)], // only the first autostarts
});

// Rotating or resizing changes the world size, so rebuild with a fresh worldFor. A reload is the simplest
// full rebuild; it waits while the score dialog is open (see newRun).
let rebuildPending = false;
let resizeTimer = 0;
const builtLandscape = window.innerWidth > window.innerHeight;
let builtFullscreen = Boolean(document.fullscreenElement);
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const next = worldFor(window.innerWidth, window.innerHeight, DESIGN_H * ZOOM, MIN_W * ZOOM);
    const fullscreenNow = Boolean(document.fullscreenElement);
    const rebuild = shouldRebuild({
      sizeChanged: next.width !== W || next.height !== H,
      fullscreenToggled: fullscreenNow !== builtFullscreen,
      landscapeBuilt: builtLandscape,
      landscapeNow: window.innerWidth > window.innerHeight,
    });
    builtFullscreen = fullscreenNow;
    if (!rebuild) return;
    rebuildPending = true;
    if (!game.scene.getScenes(true)[0]?.busy) location.reload();
  }, 200);
});

// Android: the first tap goes fullscreen and locks landscape. iOS has neither API, so rejections are ignored.
if (navigator.maxTouchPoints > 0) {
  document.addEventListener(
    'pointerdown',
    async () => {
      try {
        await document.documentElement.requestFullscreen?.();
        await screen.orientation?.lock?.('landscape');
      } catch {
        // not supported (iOS) or refused
      }
    },
    { once: true },
  );
}
