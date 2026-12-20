// Flappy nightmare rules, no rendering. Rudolph flaps through a fixed gate sequence and grabs a head.
// World px at DESIGN_H tall; x is Rudolph's progress, y grows downward. Physics come from Flappy Santa.
import { CONFIG } from './anden_core.js';

export const DESIGN_H = 260;
// Flappy Santa tunes px for a ~700 px tall portrait field; shrink distances (not timing) to fit 260 px.
export const SCALE = 0.6;
export const GRAVITY = CONFIG.gravity * SCALE;
export const FLAP_VY = CONFIG.flapVy * SCALE;
export const SPEED = 140; // px/s, faster than Flappy Santa's start on purpose
export const GATE_W = 26;
export const HALF_W = 12; // Rudolph hitbox half extents
export const HALF_H = 9;
export const START_Y = DESIGN_H / 2;

// Gap top and height per gate. High/low alternation, gaps narrowing, a quick double at 5-6.
export const GATES = [
  { x: 260, top: 40, gap: 110 },
  { x: 440, top: 125, gap: 102 },
  { x: 620, top: 35, gap: 96 },
  { x: 800, top: 140, gap: 90 },
  { x: 930, top: 110, gap: 86 }, // quick double: low...
  { x: 1020, top: 60, gap: 84 }, // ...then straight back up
  { x: 1200, top: 150, gap: 80 },
  { x: 1380, top: 55, gap: 78 },
];
const LAST = GATES[GATES.length - 1];
// Right after the last gate, at its gap centre.
export const HEAD = { x: LAST.x + GATE_W + 70, y: LAST.top + LAST.gap / 2, r: 18 };

export const gapAt = (g) => ({ top: g.top, bottom: g.top + g.gap, centre: g.top + g.gap / 2 });

// state: ready -> playing -> won | lost
export const createFlappy = () => ({ state: 'ready', x: 0, y: START_Y, vy: 0, passed: 0 });

export function flap(s) {
  if (s.state === 'ready') s.state = 'playing';
  if (s.state === 'playing') s.vy = FLAP_VY;
}

const hitsGate = (s, g) =>
  s.x + HALF_W > g.x && s.x - HALF_W < g.x + GATE_W && (s.y - HALF_H < g.top || s.y + HALF_H > g.top + g.gap);

export function step(s, dt) {
  if (s.state !== 'playing') return s;
  s.vy += GRAVITY * dt;
  s.y += s.vy * dt;
  s.x += SPEED * dt;
  s.passed = GATES.filter((g) => g.x + GATE_W < s.x - HALF_W).length;
  if (Math.hypot(s.x - HEAD.x, s.y - HEAD.y) < HEAD.r + HALF_W) s.state = 'won';
  else if (s.y - HALF_H < 0 || s.y + HALF_H > DESIGN_H || GATES.some((g) => hitsGate(s, g))) s.state = 'lost';
  else if (s.x - HALF_W > HEAD.x + HEAD.r) s.state = 'lost'; // flew past the head
  return s;
}
