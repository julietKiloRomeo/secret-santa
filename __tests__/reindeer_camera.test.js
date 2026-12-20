import { cameraTarget, followCamera, TAU, DEADZONE } from '../static/reindeer_camera.js';

const EPS = 1e-9;

test('camera target is zero on the base ground and never scrolls below it', () => {
  expect(cameraTarget(206, 206)).toBe(0);
  expect(cameraTarget(400, 206)).toBe(0); // falling into a pit does not drag the camera down
  expect(cameraTarget(206 - DEADZONE - 88, 206)).toBe(-88);
});

test('hops inside the deadzone do not move the camera, so a held jump visibly rises higher than a tap', () => {
  const tapRise = 420 ** 2 / (2 * 1800); // ~49 px
  const heldRise = 680 ** 2 / (2 * 1800); // ~128 px
  expect(cameraTarget(206 - tapRise, 206)).toBe(0);
  expect(cameraTarget(206 - heldRise, 206)).toBeGreaterThan(-(heldRise - tapRise) / 2);
});

test('follow converges toward the target', () => {
  let y = 0;
  for (let i = 0; i < 120; i += 1) y = followCamera(y, -100, 1 / 60, TAU);
  expect(y).toBeCloseTo(-100, 1);
});

test('follow is frame-rate independent', () => {
  const one = followCamera(0, -100, 1 / 30, TAU);
  const two = followCamera(followCamera(0, -100, 1 / 60, TAU), -100, 1 / 60, TAU);
  expect(Math.abs(one - two)).toBeLessThan(EPS);
});

test('follow never goes positive when the target is clamped', () => {
  let y = -50;
  for (let i = 0; i < 60; i += 1) {
    y = followCamera(y, cameraTarget(500, 206), 1 / 60, TAU);
    expect(y).toBeLessThanOrEqual(0);
  }
});

test('follow lags on the first frame of a jump', () => {
  const y = followCamera(0, -60, 1 / 60, TAU);
  expect(y).toBeLessThan(0);
  expect(y).toBeGreaterThan(-60 * 0.2);
});

test('in a cave the camera holds the floor while Rudolph jumps, and leads a drop toward the floor', () => {
  const floor = 206 + 280;
  const still = cameraTarget(floor, 206, floor);
  expect(still).toBe(280);
  expect(cameraTarget(floor - 128, 206, floor)).toBe(still); // a held jump from the deepest floor
  expect(cameraTarget(206 + 100, 206, floor)).toBeGreaterThan(100); // falling in: the view runs ahead
  expect(cameraTarget(206 + 6, 206, floor)).toBeLessThan(20); // landing tolerance on the roof barely moves it
  // Climbing out, the view follows the foot up so Rudolph stays on screen; it is continuous at the ground line.
  expect(cameraTarget(206 + 93, 206, floor)).toBeLessThan(280);
  expect(Math.abs(cameraTarget(206 + 1, 206, floor) - cameraTarget(206, 206, floor))).toBeLessThan(2);
});
