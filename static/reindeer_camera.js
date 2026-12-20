// Reindeer Rush vertical camera: follows Rudolph's feet upwards with exponential smoothing.
export const TAU = 0.2; // s: time constant of the follow

// Scroll that keeps the foot at anchorY on screen; never below the base view (0).
export const cameraTarget = (footY, anchorY) => Math.min(0, footY - anchorY);

// Frame-rate independent exponential approach.
export const followCamera = (current, target, dt, tau = TAU) =>
  current + (target - current) * (1 - Math.exp(-dt / tau));
