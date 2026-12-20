import { worldFor, shouldRebuild } from '../static/world_fit';

test('desktop: width is the minimum world width, height follows the screen aspect, no bars', () => {
  const w = worldFor(1280, 800, 260, 640);
  expect(w.width).toBe(640);
  expect(w.scale).toBe(2);
  expect(Math.abs(w.height * w.scale - 800)).toBeLessThan(2);
});

test('portrait phone: fills the whole screen with a taller world', () => {
  const w = worldFor(390, 844, 260, 200);
  expect(Math.abs(w.width * w.scale - 390)).toBeLessThan(2);
  expect(Math.abs(w.height * w.scale - 844)).toBeLessThan(2);
  expect(w.height).toBeGreaterThan(260);
});

test('landscape phone: height stays at the design height, width grows', () => {
  const w = worldFor(844, 390, 260, 200);
  expect(w.height).toBe(260);
  expect(Math.abs(w.width * w.scale - 844)).toBeLessThan(2);
});

test('never returns a world narrower than the minimum playable width', () => {
  expect(worldFor(200, 900, 260, 360).width).toBeGreaterThanOrEqual(360);
});

describe('shouldRebuild', () => {
  const base = { sizeChanged: true, fullscreenToggled: false, landscapeBuilt: true, landscapeNow: true };

  test('a plain resize rebuilds', () => {
    expect(shouldRebuild(base)).toBe(true);
  });

  test('entering or leaving fullscreen in the same orientation keeps the world (a reload would exit fullscreen)', () => {
    expect(shouldRebuild({ ...base, fullscreenToggled: true })).toBe(false);
  });

  test('fullscreen plus a rotation still rebuilds, the old world has the wrong shape', () => {
    expect(shouldRebuild({ ...base, fullscreenToggled: true, landscapeNow: false })).toBe(true);
  });

  test('no size change, no rebuild', () => {
    expect(shouldRebuild({ ...base, sizeChanged: false })).toBe(false);
  });
});
