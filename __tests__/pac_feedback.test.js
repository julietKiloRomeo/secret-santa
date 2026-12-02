import { feedbackFor, flakeScreen } from '../static/pac_feedback';

test('no feedback when nothing changed', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 3, level: 1 })).toEqual({
    lostLife: false,
    levelUp: false,
    shieldSaved: false,
  });
});

test('losing a life is reported', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 2, level: 1 })).toEqual({
    lostLife: true,
    levelUp: false,
    shieldSaved: false,
  });
});

test('gaining an extra life is not reported as a loss', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 4, level: 1 })).toEqual({
    lostLife: false,
    levelUp: false,
    shieldSaved: false,
  });
});

test('a new level is reported with its number', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 3, level: 2 })).toEqual({
    lostLife: false,
    levelUp: true,
    level: 2,
    shieldSaved: false,
  });
});

test('a frost shield that takes a ghost hit is reported, and no life is lost', () => {
  expect(feedbackFor({ lives: 3, level: 1, shields: 2 }, { lives: 3, level: 1, shields: 1 })).toEqual({
    lostLife: false,
    levelUp: false,
    shieldSaved: true,
  });
});

test('a flake that rises grows and moves up the screen (towards the camera)', () => {
  const ground = flakeScreen(100, 200, 0);
  const high = flakeScreen(100, 200, 2);
  expect(high.r).toBeGreaterThan(ground.r);
  expect(high.y).toBeLessThan(ground.y);
  expect(high.x).toBe(ground.x);
});

test('the floor point maps to itself and a flake keeps a visible size', () => {
  expect(flakeScreen(10, 20, 0)).toEqual({ x: 10, y: 20, r: 2.5, arms: false });
  expect(flakeScreen(10, 20, 3).r).toBeLessThan(10);
});

test('a high flake is drawn as a six-armed snowflake, a low one as a dot', () => {
  expect(flakeScreen(10, 20, 8).arms).toBe(true);
  expect(flakeScreen(10, 20, 0).arms).toBe(false);
});

test('a flake high in the air sits well above its floor point', () => {
  expect(flakeScreen(10, 200, 8).y).toBeLessThan(200 - 8 * 20);
});
