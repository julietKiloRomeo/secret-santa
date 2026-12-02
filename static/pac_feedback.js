// Pac-Santa feedback: compares lives and level between two frames. Pure, no Phaser.
export function feedbackFor(before, after) {
  const lostLife = after.lives < before.lives;
  const levelUp = after.level > before.level;
  return levelUp ? { lostLife, levelUp, level: after.level } : { lostLife, levelUp };
}
