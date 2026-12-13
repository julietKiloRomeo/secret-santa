// Flappy Santa bonus rounds, no rendering. "Under tagene" (bottom) fills the sled,
// "Over tagene" (top) drops presents into chimneys. Nothing here kills: edges and beams bump.
import { CONFIG, leadHitbox } from './anden_core.js';

export const BONUS = {
  bottomDurationMs: 17000, // 2x: the round is stretched with its spacing
  bottomSpeed: 120, // px/s scroll
  presentXs: [220, 1040, 1860], // px ahead of the lead at the start; 2x the old spacing
  presentEdge: 265, // present centre, px from the top/bottom edge; near the middle so 3 taps/s can climb between them
  presentSize: 30,
  presentPoints: 2,
  batBobH: 0.14, // bats bob this fraction of the screen height either side of home
  batBobHz: 2,
  batWeaveW: 0.175, // bats weave this fraction of the screen width either side of their present
  batWeaveS: 2, // weave period
  batSize: 36,
  maxPresents: 3,
  topDurationMs: 14000, // 2x
  topSpeed: 150, // px/s scroll
  topY: 80, // santa's fixed height
  topTapGraceMs: 700, // players arrive tapping frantically; ignore drops this long after entering
  topChimneyFirstX: 880, // 2x
  topChimneySpacing: 440, // 2x
  topChimneyWidth: 50,
  topChimneyRise: 160, // opening height above the bottom edge
  hitPoints: 5,
};

export function createBonus(run, side) {
  const s = run.scale;
  if (side === 'bottom') {
    const flip = run.rand() < 0.5;
    const presents = [];
    const bats = [];
    BONUS.presentXs.forEach((px, i) => {
      const top = (i % 2 === 0) !== flip;
      const x = run.leadX + px * s;
      const y = top ? BONUS.presentEdge * s : run.height - BONUS.presentEdge * s;
      presents.push({ x, y, taken: false });
      // The bat flies on the far side of the screen from its present.
      const homeY = top ? run.height - BONUS.presentEdge * s : BONUS.presentEdge * s;
      bats.push({ homeX: x, homeY, x, y: homeY, t: 0, scrollX: 0 });
    });
    return { side, timeLeft: BONUS.bottomDurationMs, presents, bats };
  }
  return {
    side,
    timeLeft: BONUS.topDurationMs,
    chimneyY: run.height - BONUS.topChimneyRise * s,
    chimneys: [0, 1, 2].map((i) => ({
      x: (BONUS.topChimneyFirstX + i * BONUS.topChimneySpacing) * s,
      hit: false,
    })),
    drops: [],
    hits: 0,
  };
}

// A tap in the top round drops a present straight down from the sleigh.
export function bonusTap(run) {
  if (run.presents <= 0 || BONUS.topDurationMs - run.bonus.timeLeft < BONUS.topTapGraceMs) return;
  run.presents -= 1;
  run.bonus.drops.push({ x: run.playerX, y: run.y, vy: 0 });
}

// Advance the bonus round; true once it is over.
export function stepBonus(run, dt) {
  const b = run.bonus;
  b.timeLeft -= dt * 1000;
  const done = b.side === 'bottom' ? stepBottom(run, dt) : stepTop(run, dt);
  return done || b.timeLeft <= 0;
}

function stepBottom(run, dt) {
  const b = run.bonus;
  const { half, halfH } = leadHitbox(run);
  run.vy += CONFIG.gravity * run.scale * dt;
  run.y += run.vy * dt;
  if (run.y - halfH < 0 || run.y + halfH > run.height) {
    run.y = Math.min(Math.max(run.y, halfH), run.height - halfH);
    run.vy = 0;
  }
  const scroll = BONUS.bottomSpeed * run.scale * dt;
  for (const o of b.presents) o.x -= scroll;
  // Bats scroll with the presents; bob and weave are pure functions of time around the scrolled home.
  for (const bat of b.bats) {
    bat.t += dt;
    bat.homeX -= scroll;
    bat.x = bat.homeX + Math.sin((bat.t * 2 * Math.PI) / BONUS.batWeaveS) * BONUS.batWeaveW * run.width;
    bat.y = bat.homeY + Math.sin(bat.t * 2 * Math.PI * BONUS.batBobHz) * BONUS.batBobH * run.height;
  }
  for (const bat of b.bats) {
    if (Math.abs(bat.x - run.leadX) < half + BONUS.batSize / 2 * run.scale && Math.abs(bat.y - run.y) < halfH + BONUS.batSize / 2 * run.scale) {
      run.events.push({ type: 'batHit' });
      return true;
    }
  }
  const pr = (BONUS.presentSize / 2) * run.scale;
  for (const p of b.presents) {
    if (p.taken || Math.abs(p.x - run.leadX) >= half + pr || Math.abs(p.y - run.y) >= halfH + pr) continue;
    p.taken = true;
    run.presents = Math.min(BONUS.maxPresents, run.presents + 1);
    run.score += BONUS.presentPoints;
    run.events.push({ type: 'present' });
  }
  return false;
}

function stepTop(run, dt) {
  const b = run.bonus;
  const cw = BONUS.topChimneyWidth * run.scale;
  for (const c of b.chimneys) c.x -= BONUS.topSpeed * run.scale * dt;
  for (const d of b.drops) {
    d.vy += CONFIG.gravity * run.scale * dt;
    d.y += d.vy * dt;
    if (d.y < b.chimneyY) continue;
    d.done = true;
    const c = b.chimneys.find((ch) => !ch.hit && d.x >= ch.x && d.x <= ch.x + cw);
    if (!c) continue;
    c.hit = true;
    b.hits += 1;
    run.score += BONUS.hitPoints;
    run.events.push({ type: 'deliveryHit', hits: b.hits, x: c.x });
  }
  b.drops = b.drops.filter((d) => !d.done);
  return b.chimneys.every((c) => c.x + cw < 0) && !b.drops.length;
}
