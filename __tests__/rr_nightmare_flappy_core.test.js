import {
  createFlappy,
  flap,
  step,
  gapAt,
  GATES,
  HEAD,
  GATE_W,
  HALF_W,
  HALF_H,
  DESIGN_H,
  GRAVITY,
  FLAP_VY,
  SCALE,
} from '../static/rr_nightmare_flappy_core.js';
import { CONFIG } from '../static/anden_core.js';

const DT = 1 / 60;

// Flap when below the centre of the next gap (or the head) and not already rising.
function autopilot(s) {
  const target = GATES.find((g) => g.x + GATE_W + HALF_W >= s.x);
  const centre = target ? gapAt(target).centre : HEAD.y;
  if (s.y > centre && s.vy >= 0) flap(s);
}

function play(pilot, maxS = 30) {
  const s = createFlappy();
  flap(s);
  for (let t = 0; t < maxS && s.state === 'playing'; t += DT) {
    pilot(s);
    step(s, DT);
  }
  return s;
}

describe('flappy nightmare core', () => {
  test('has 6 to 8 gates alternating high and low, ending in a narrow gap, then the head', () => {
    expect(GATES.length).toBeGreaterThanOrEqual(6);
    expect(GATES.length).toBeLessThanOrEqual(8);
    expect(GATES[GATES.length - 1].gap).toBeLessThan(GATES[0].gap);
    const last = GATES[GATES.length - 1];
    expect(HEAD.x).toBeGreaterThan(last.x + GATE_W);
    for (const g of GATES) expect(g.gap).toBeGreaterThan(2 * HALF_H);
  });

  test('waits for the first tap', () => {
    const s = createFlappy();
    step(s, 1);
    expect(s.state).toBe('ready');
    expect(s.x).toBe(0);
    flap(s);
    expect(s.state).toBe('playing');
    expect(s.vy).toBe(FLAP_VY);
  });

  test('uses Flappy Santa physics, scaled to the short field', () => {
    expect(GRAVITY).toBe(CONFIG.gravity * SCALE);
    expect(FLAP_VY).toBe(CONFIG.flapVy * SCALE);
    const s = createFlappy();
    flap(s);
    s.vy = 0;
    step(s, 0.1);
    expect(s.vy).toBeCloseTo(GRAVITY * 0.1);
  });

  test('never flapping fails', () => {
    const s = play(() => {});
    expect(s.state).toBe('lost');
  });

  test('flapping too much hits the ceiling', () => {
    const s = play((r) => flap(r));
    expect(s.state).toBe('lost');
  });

  test('a simple autopilot clears every gate and grabs the head', () => {
    const s = play(autopilot);
    expect(s.state).toBe('won');
    expect(s.passed).toBe(GATES.length);
  });

  test('flying past the head without grabbing it fails', () => {
    const s = createFlappy();
    flap(s);
    s.x = HEAD.x + 1;
    s.y = DESIGN_H - HALF_H - 1; // far below the head, clear of the floor
    s.vy = 0;
    s.passed = GATES.length;
    while (s.state === 'playing') {
      s.vy = 0;
      step(s, DT);
    }
    expect(s.state).toBe('lost');
  });

  test('ignores input once finished', () => {
    const s = play(() => {});
    const y = s.y;
    flap(s);
    step(s, 1);
    expect(s.state).toBe('lost');
    expect(s.y).toBe(y);
  });
});
