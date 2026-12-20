import { createMusic, MUSIC } from '../static/anden_music';

const DT = 1 / 60;
const LEAD = 12; // portalWarnLeadS: fade-in length, the portal reaches the lead at its end
const run = (m, seconds) => {
  let v = m.volume();
  for (let t = 0; t < seconds; t += DT) v = m.tick(DT);
  return v;
};

describe('portal music timing', () => {
  test('idle until warned', () => {
    const m = createMusic();
    expect(m.isPlaying()).toBe(false);
    expect(m.tick(DT)).toBe(0);
  });

  test('warning starts silent and fades in over the lead time', () => {
    const m = createMusic();
    m.warn(LEAD);
    expect(m.isPlaying()).toBe(true);
    expect(m.volume()).toBe(0);
    expect(run(m, LEAD / 2)).toBeCloseTo(MUSIC.fullVol / 2, 1);
    expect(run(m, LEAD / 2)).toBeCloseTo(MUSIC.fullVol, 2);
  });

  test('fade-in length follows the given lead, not the speed', () => {
    const m = createMusic();
    m.warn(1.5);
    expect(run(m, 1.5)).toBeCloseTo(MUSIC.fullVol, 2);
  });

  test('entering keeps full volume and plays until stopped, however long', () => {
    const m = createMusic();
    m.warn(LEAD);
    run(m, LEAD);
    m.enter();
    expect(run(m, 120)).toBeCloseTo(MUSIC.fullVol, 2);
    expect(m.isPlaying()).toBe(true);
    m.stop();
    expect(m.isPlaying()).toBe(false);
  });

  test('skipping fades out and stops', () => {
    const m = createMusic();
    m.warn(LEAD);
    run(m, LEAD);
    m.miss();
    expect(run(m, MUSIC.fadeOutS / 2)).toBeGreaterThan(0);
    expect(run(m, MUSIC.fadeOutS)).toBe(0);
    expect(m.isPlaying()).toBe(false);
  });

  test('skip mid fade-in fades from where it is', () => {
    const m = createMusic();
    m.warn(LEAD);
    const v = run(m, LEAD / 2);
    m.miss();
    expect(run(m, DT)).toBeLessThanOrEqual(v);
  });

  test('enter after a skip is ignored', () => {
    const m = createMusic();
    m.warn(LEAD);
    run(m, LEAD);
    m.miss();
    m.enter();
    run(m, MUSIC.fadeOutS + DT);
    expect(m.isPlaying()).toBe(false);
  });

  test('events when idle are ignored', () => {
    const m = createMusic();
    m.enter();
    m.miss();
    expect(m.isPlaying()).toBe(false);
  });
});

describe('exit back into the main game', () => {
  test('exit fades out quickly from a held song', () => {
    const m = createMusic();
    m.warn(LEAD);
    run(m, LEAD);
    m.enter();
    const v = run(m, 1);
    m.exit();
    expect(run(m, MUSIC.exitFadeS / 2)).toBeLessThan(v);
    expect(run(m, MUSIC.exitFadeS)).toBe(0);
    expect(m.isPlaying()).toBe(false);
  });

  test('exit mid fade-in also fades out quickly', () => {
    const m = createMusic();
    m.warn(LEAD);
    run(m, LEAD / 2);
    m.exit();
    expect(run(m, MUSIC.exitFadeS + DT)).toBe(0);
    expect(m.isPlaying()).toBe(false);
  });

  test('exit is quicker than a skip fade-out', () => {
    expect(MUSIC.exitFadeS).toBeLessThan(MUSIC.fadeOutS);
  });

  test('exit takes an optional fade length', () => {
    const m = createMusic();
    m.warn(LEAD);
    run(m, LEAD);
    m.enter();
    m.exit(3);
    expect(run(m, 2.9)).toBeGreaterThan(0);
    expect(run(m, 0.2)).toBe(0);
    expect(m.isPlaying()).toBe(false);
  });

  test('exit when idle is a no-op', () => {
    const m = createMusic();
    m.exit();
    expect(m.isPlaying()).toBe(false);
  });
});
