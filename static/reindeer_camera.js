// Reindeer Rush vertical camera: follows Rudolph's feet upwards with exponential smoothing.
export const TAU = 0.2; // s: time constant of the follow

// Design px a jump may rise before the camera follows, so tap vs held height stays visible on screen.
export const DEADZONE = 90;

// Scroll that keeps the foot at most DEADZONE above anchorY on screen. Below the base view (0) only
// when there is a floor down there (a cave): `floorY` is the lowest floor near the reindeer.
export const cameraTarget = (footY, anchorY, floorY = anchorY) =>
  footY > anchorY ? Math.max(0, Math.min(footY, floorY) - anchorY) : Math.min(0, footY - anchorY + DEADZONE);

// Frame-rate independent exponential approach.
export const followCamera = (current, target, dt, tau = TAU) =>
  current + (target - current) * (1 - Math.exp(-dt / tau));
