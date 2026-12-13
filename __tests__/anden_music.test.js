import { createMusic, MUSIC } from '../static/anden_music';

const DT = 1 / 60;
const tickFor = (m, seconds) => {
  let v = m.volume();
  for (let t = 0; t < seconds; t += DT) v = m.tick(DT);
  return v;
};

describe('under-roof spooky music', () => {
  test('idle until a bottom portal is announced, then starts very low', () => {
    const m = createMusic();
    expect(m.isPlaying()).toBe(false);
    m.warn();
    expect(m.isPlaying()).toBe(true);
    expect(m.tick(DT)).toBeLessThan(0.1);
  });

  test('warning swell rises slowly and stays below the pickup level at 12s', () => {
    const m = createMusic();
    m.warn();
    const early = tickFor(m, 1);
    const at12 = tickFor(m, 11);
    expect(at12).toBeGreaterThan(early);
    expect(at12).toBeLessThan(MUSIC.fullVol);
  });

  test('entering keeps the song playing and picks up at 13s', () => {
    const m = createMusic();
    m.warn();
    tickFor(m, 3);
    m.enter();
    expect(tickFor(m, 5)).toBeLessThan(MUSIC.fullVol); // now at 8s, still quiet
    expect(tickFor(m, 5)).toBeCloseTo(MUSIC.fullVol); // now past 13s
  });

  test('skipping fades out and is silent before 14s', () => {
    const m = createMusic();
    m.warn();
    tickFor(m, 6);
    m.miss();
    expect(tickFor(m, 8 - 0.02)).toBeGreaterThan(0); // still audible at 13.98s
    expect(tickFor(m, 0.1)).toBe(0);
    expect(m.isPlaying()).toBe(false);
  });

  test('a miss after 14s stops at once, nothing from the pickup is ever heard', () => {
    const m = createMusic();
    m.warn();
    tickFor(m, 14.5);
    m.miss();
    expect(m.isPlaying()).toBe(false);
  });

  test('entered round ends with a stop', () => {
    const m = createMusic();
    m.warn();
    m.enter();
    tickFor(m, 1);
    m.stop();
    expect(m.isPlaying()).toBe(false);
  });

  test('events after a skip or stop are ignored', () => {
    const m = createMusic();
    m.enter();
    expect(m.isPlaying()).toBe(false);
    m.miss();
    expect(m.isPlaying()).toBe(false);
  });
});
