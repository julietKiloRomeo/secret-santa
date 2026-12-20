import {
  createRun,
  tick,
  jump,
  STEP,
  REINDEER_X,
  speedFor,
  enterNightmare,
  endNightmare,
  NIGHTMARES,
  NIGHTMARE_SAFE_S,
  NIGHTMARE_WARN_S,
} from '../static/reindeer_core';
import { extendLevel } from '../static/reindeer_level';
import { reachedNightmareIds, nightmareTierName } from '../static/reindeer_achievements';

const W = 640;
const H = 260;
const portals = (r) => r.presents.filter((g) => g.kind === 'nightmare');

// A run on endless flat ground with one portal straight ahead (or none).
const onFlat = (portalAt = null) => {
  const r = createRun({ width: W, height: H, seed: 1 });
  r.state = 'running';
  r.platforms = [{ x: 0, y: r.groundY, w: 1e6 }];
  r.snowmen = [];
  r.icicles = [];
  r.presents = [];
  if (portalAt != null)
    r.presents.push({ x: REINDEER_X + portalAt, y: r.groundY - 20, kind: 'nightmare', collected: false });
  return r;
};
const runFor = (r, seconds) => {
  for (let i = 0; i < seconds / STEP && r.state === 'running'; i++) tick(r, STEP);
  return r;
};

test('each run has a seeded queue holding each nightmare once', () => {
  expect([...NIGHTMARES].sort()).toEqual(['flappy', 'pac', 'snake']);
  const q = (seed) => createRun({ width: W, height: H, seed }).nightmareQueue;
  expect(q(5)).toEqual(q(5));
  expect([...q(5)].sort()).toEqual(['flappy', 'pac', 'snake']);
  const orders = new Set(Array.from({ length: 40 }, (_, s) => q(s).join()));
  expect(orders.size).toBeGreaterThan(3);
});

test('portals sit only on sky or cave lanes, at most one per fork, in place of that lane star', () => {
  let total = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = createRun({ width: W, height: H, seed });
    extendLevel(r, 40000);
    const ps = portals(r);
    total += ps.length;
    for (const p of ps) expect(['sky', 'cave']).toContain(p.lane);
    const forks = ps.map((p) => p.fork);
    expect(new Set(forks).size).toBe(forks.length);
  }
  expect(total).toBeGreaterThan(30);
});

test('no new portals are built once the queue is empty, and inert ones disappear', () => {
  const r = createRun({ width: W, height: H, seed: 3 });
  r.nightmareQueue.length = 0;
  extendLevel(r, 40000);
  const before = portals(r).length; // built while the queue was full, at createRun
  r.state = 'running';
  tick(r, STEP);
  expect(portals(r)).toEqual([]);
  extendLevel(r, 80000);
  expect(portals(r)).toEqual([]);
  expect(before).toBeGreaterThanOrEqual(0);
});

test('touching a portal pauses the run in the queue head nightmare and removes it from the queue', () => {
  const r = onFlat(30);
  const [head, ...rest] = r.nightmareQueue;
  runFor(r, 0.5);
  expect(r.state).toBe('nightmare');
  expect(r.nightmare).toEqual({ kind: head });
  expect(r.nightmareQueue).toEqual(rest);
  expect(r.events).toContainEqual({ type: 'nightmareEnter', kind: head });
  expect(portals(r)).toEqual([]);
  // Paused: ticks and jumps do nothing.
  const { distance, y, vy } = r;
  tick(r, STEP);
  jump(r, true);
  expect([r.distance, r.y, r.vy]).toEqual([distance, y, vy]);
});

test('jumping over a portal leaves the queue as it was and reports a warn, then a miss', () => {
  const r = onFlat(200);
  r.presents[0].y = r.groundY - 400; // out of reach
  const queue = [...r.nightmareQueue];
  runFor(r, 2);
  expect(r.state).toBe('running');
  expect(r.nightmareQueue).toEqual(queue);
  const types = r.events.map((e) => e.type);
  expect(types).toEqual(['nightmareWarn', 'nightmareMiss']);
  const warn = r.events[0];
  expect(warn.leadS).toBeGreaterThan(0);
  expect(warn.leadS).toBeLessThanOrEqual(NIGHTMARE_WARN_S);
});

test('the warning comes once the portal is within the lead time, not before', () => {
  const r = onFlat(speedFor(0) * (NIGHTMARE_WARN_S + 2));
  r.presents[0].y = r.groundY - 400;
  runFor(r, 1);
  expect(r.events).toEqual([]);
  runFor(r, 1.5);
  expect(r.events.map((e) => e.type)).toEqual(['nightmareWarn']);
});

test('only the next portal is warned while one is pending', () => {
  const r = onFlat(100);
  r.presents.push({ x: REINDEER_X + 300, y: r.groundY - 400, kind: 'nightmare', collected: false });
  r.presents[0].y = r.groundY - 400;
  tick(r, STEP);
  expect(r.events.filter((e) => e.type === 'nightmareWarn')).toHaveLength(1);
});

test('endNightmare resumes the run and counts an escape only when escaped', () => {
  const r = onFlat(30);
  runFor(r, 0.5);
  endNightmare(r, false);
  expect(r.state).toBe('running');
  expect(r.nightmare).toBeNull();
  expect(r.escapes).toBe(0);
  r.presents.push({ x: REINDEER_X + 30, y: r.groundY - 20, kind: 'nightmare', collected: false });
  runFor(r, 0.5);
  expect(r.state).toBe('nightmare');
  endNightmare(r, true);
  expect(r.escapes).toBe(1);
});

test('a failed nightmare comes back until it is escaped; an escaped one does not', () => {
  const r = onFlat();
  const [first, second, third] = r.nightmareQueue;
  enterNightmare(r);
  endNightmare(r, false);
  expect(r.nightmareQueue).toContain(first);
  expect(r.escapes).toBe(0);
  // Escaping the first one clears it for good; the failed ones keep coming.
  enterNightmare(r, second);
  endNightmare(r, true);
  expect(r.nightmareQueue).not.toContain(second);
  expect(r.nightmareQueue).toContain(first);
  expect(r.nightmareQueue).toContain(third);
  expect(r.escapes).toBe(1);
});

test('back from a nightmare over a pit, under icicles and next to a snowman, Rudolph has safe footing', () => {
  const r = onFlat();
  const ground = r.platforms[0];
  ground.x = REINDEER_X + 400; // nothing under him
  r.y = r.groundY - 70;
  r.vy = 300;
  enterNightmare(r);
  // Both would hit a reindeer standing on the ground line.
  r.icicles.push({ x: REINDEER_X - 10, y: r.groundY - 46, w: 60, h: 24, alive: true });
  r.snowmen.push({ x: REINDEER_X + 20, y: r.groundY, w: 44, h: 56, alive: true });
  endNightmare(r, true);
  expect(r.vy).toBe(0);
  expect(r.doubleUsed).toBe(false);
  runFor(r, NIGHTMARE_SAFE_S * 0.9);
  expect(r.state).toBe('running');
  expect(r.grounded).toBe(true);
});

test('the safe window ends: after it, icicles hit again', () => {
  const r = onFlat();
  enterNightmare(r);
  endNightmare(r, true);
  runFor(r, NIGHTMARE_SAFE_S + 0.1);
  r.icicles.push({ x: REINDEER_X - 10, y: r.y - 40, w: 60, h: 24, alive: true });
  runFor(r, 0.1);
  expect(r.deathReason).toBe('icicle');
});

test('enterNightmare (the test hook) takes the head or a named kind, and nothing when empty', () => {
  const r = onFlat();
  const [head] = r.nightmareQueue;
  expect(enterNightmare(r)).toBe(true);
  expect(r.nightmare.kind).toBe(head);
  endNightmare(r, true);
  const named = r.nightmareQueue[1];
  enterNightmare(r, named);
  expect(r.nightmare.kind).toBe(named);
  expect(r.nightmareQueue).not.toContain(named);
  endNightmare(r, true);
  enterNightmare(r);
  endNightmare(r, true);
  expect(r.nightmareQueue).toEqual([]);
  expect(enterNightmare(r)).toBe(false);
  expect(r.state).toBe('running');
  expect(r.escapes).toBe(3);
});

test('reachedNightmareIds lists one id per escape, up to three', () => {
  expect(reachedNightmareIds(0)).toEqual([]);
  expect(reachedNightmareIds(1)).toEqual(['reindeer-rush:nightmares:1']);
  expect(reachedNightmareIds(5)).toEqual([
    'reindeer-rush:nightmares:1',
    'reindeer-rush:nightmares:2',
    'reindeer-rush:nightmares:3',
  ]);
  expect(reachedNightmareIds(undefined)).toEqual([]);
  expect(nightmareTierName('reindeer-rush:nightmares:2')).toBe('Nótt');
  expect(nightmareTierName('reindeer-rush:nightmares:3')).toBe('Dagr');
  expect(nightmareTierName('snake:loops:1')).toBeNull();
});
