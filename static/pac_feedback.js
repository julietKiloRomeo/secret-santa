// Pac-Santa feedback: compares lives, level and shields between two frames. Pure, no Phaser.
export function feedbackFor(before, after) {
  const lostLife = after.lives < before.lives;
  const levelUp = after.level > before.level;
  const shieldSaved = after.shields < before.shields; // a shield took a ghost hit
  return levelUp
    ? { lostLife, levelUp, level: after.level, shieldSaved }
    : { lostLife, levelUp, shieldSaved };
}

// Flake on screen: a pseudo-3D camera above the board. Height lifts the flake up the screen,
// it grows as it comes towards the camera, and it turns into a six-armed snowflake once it is
// close enough to show the shape.
export function flakeScreen(x, y, z) {
  const scale = 1 + z / 2.5;
  return { x, y: y - z * 26, r: 2.5 * scale, arms: z >= 4 };
}
