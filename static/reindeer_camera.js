// Reindeer Rush vertical camera: follows Rudolph's feet upwards with exponential smoothing.
export const TAU = 0.2; // s: time constant of the follow

// Design px a jump may rise before the camera follows, so tap vs held height stays visible on screen.
export const DEADZONE = 90;

const LAND_SLACK = 8; // px a foot may sink below the ground line on landing without moving the view much
const DROP_LEAD = 150; // px the view runs ahead of a fall below the ground, so Rudolph sees where he lands
const LEAD_RAMP = 40; // px of fall over which the lead grows to full, so the view does not jump

// Scroll that keeps the foot at most DEADZONE above anchorY on screen. Below the base view (0) only
// when there is a floor down there (a cave): `floorY` is the lowest floor near the reindeer. Below the
// ground the view leads the foot by up to DROP_LEAD, capped at that floor, so a jump off the cave floor
// does not move it.
export const cameraTarget = (footY, anchorY, floorY = anchorY) => {
  const d = footY - anchorY;
  if (d <= 0) return Math.min(0, d + DEADZONE);
  const lead = DROP_LEAD * Math.min(1, Math.max(0, d - LAND_SLACK) / LEAD_RAMP);
  return Math.max(0, Math.min(floorY - anchorY, d + lead));
};

// Frame-rate independent exponential approach.
export const followCamera = (current, target, dt, tau = TAU) =>
  current + (target - current) * (1 - Math.exp(-dt / tau));
