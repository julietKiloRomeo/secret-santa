import { frameFor, runFrameMs, RUDOLPH_FRAMES } from '../static/reindeer_frames';

const run = (over = {}) => ({ state: 'running', grounded: true, ducking: false, vy: 0, speed: 440, ...over });

test('frame files: run-1..run-5 only (run-6 duplicates run-3), three jump frames and the slide', () => {
  expect(RUDOLPH_FRAMES).toEqual({
    'run-1': 'rudolph/run-1.png',
    'run-2': 'rudolph/run-2.png',
    'run-3': 'rudolph/run-3.png',
    'run-4': 'rudolph/run-4.png',
    'run-5': 'rudolph/run-5.png',
    'jump-1': 'rudolph/jump-1.png',
    'jump-2': 'rudolph/jump-2.png',
    'jump-3': 'rudolph/jump-3.png',
    slide: 'rudolph/slide.png',
  });
});

// legPhase counts run frames elapsed; the view advances it by delta / runFrameMs(speed) so speed changes stay smooth.
test('the run cycle walks run-1..run-5 and wraps', () => {
  const seen = [0, 1, 2, 3, 4, 5].map((i) => frameFor(run(), i + 0.5, 0));
  expect(seen).toEqual(['run-1', 'run-2', 'run-3', 'run-4', 'run-5', 'run-1']);
});

test('frame time shortens as speed grows, within 45..110 ms', () => {
  expect(runFrameMs(440)).toBe(80);
  expect(runFrameMs(880)).toBe(45);
  expect(runFrameMs(1060)).toBe(45);
  expect(runFrameMs(300)).toBeCloseTo(110, 0);
  expect(runFrameMs(0)).toBe(110); // ready: speed is 0
  expect(runFrameMs(600)).toBeLessThan(runFrameMs(500));
});

test('ready shows the run cycle', () => {
  expect(frameFor(run({ state: 'ready', speed: 0 }), 0, 0)).toBe('run-1');
});

test('takeoff crouch only for the first 80 ms airborne, then rising and falling frames', () => {
  expect(frameFor(run({ grounded: false, vy: -500 }), 1000, 0)).toBe('jump-1');
  expect(frameFor(run({ grounded: false, vy: -500 }), 1000, 79)).toBe('jump-1');
  expect(frameFor(run({ grounded: false, vy: -300 }), 1000, 80)).toBe('jump-2');
  expect(frameFor(run({ grounded: false, vy: 0 }), 1000, 300)).toBe('jump-3');
  expect(frameFor(run({ grounded: false, vy: 200 }), 1000, 400)).toBe('jump-3');
});

test('ducking on the ground slides; ducking in the air still uses the jump frames', () => {
  expect(frameFor(run({ ducking: true }), 0, 0)).toBe('slide');
  expect(frameFor(run({ ducking: true, grounded: false, vy: 100 }), 0, 200)).toBe('jump-3');
});
