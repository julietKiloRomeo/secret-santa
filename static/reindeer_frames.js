// Rudolph frame selection for Reindeer Rush. Pure, no Phaser.
// run-6.png stays on disk but is a byte copy of run-3, so the cycle uses run-1..run-5.
export const RUDOLPH_FRAMES = {
  'run-1': 'rudolph/run-1.png',
  'run-2': 'rudolph/run-2.png',
  'run-3': 'rudolph/run-3.png',
  'run-4': 'rudolph/run-4.png',
  'run-5': 'rudolph/run-5.png',
  'jump-1': 'rudolph/jump-1.png',
  'jump-2': 'rudolph/jump-2.png',
  'jump-3': 'rudolph/jump-3.png',
  slide: 'rudolph/slide.png',
};
const RUN_KEYS = ['run-1', 'run-2', 'run-3', 'run-4', 'run-5'];
const TAKEOFF_MS = 80; // jump-1 is a crouch: show it only right after leaving the ground

// Legs speed up with the run: 80 ms per frame at the 440 px/s start speed.
export const runFrameMs = (speed) => Math.min(110, Math.max(45, (80 * 440) / speed));

// legPhase: run frames elapsed, advanced by the view as delta / runFrameMs(speed), so a speed change
// does not make the cycle skip. airMs: time since leaving the ground (the view tracks it; the core does not).
export function frameFor(run, legPhase, airMs) {
  if (run.state !== 'ready' && !run.grounded) {
    if (airMs < TAKEOFF_MS) return 'jump-1';
    return run.vy < 0 ? 'jump-2' : 'jump-3';
  }
  if (run.state !== 'ready' && run.ducking) return 'slide';
  return RUN_KEYS[Math.floor(legPhase) % RUN_KEYS.length];
}
