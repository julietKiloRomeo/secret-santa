import { cameraTarget, followCamera, TAU } from '../static/reindeer_camera.js';

const EPS = 1e-9;

test('camera target is zero on the base ground and never scrolls below it', () => {
  expect(cameraTarget(206, 206)).toBe(0);
  expect(cameraTarget(400, 206)).toBe(0); // falling into a pit does not drag the camera down
  expect(cameraTarget(118, 206)).toBe(-88);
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
