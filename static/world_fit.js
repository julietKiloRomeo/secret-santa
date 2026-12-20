// World that fills the screen with no bars. Pure, no Phaser.
// The scale is the largest that fits the minimum world width (never cropping sides);
// the world height then follows the screen aspect so the canvas covers the full height.
// Height never drops below worldH, so the design stays readable on landscape screens.
export function worldFor(screenW, screenH, worldH, minW = worldH) {
  const scale = screenW / minW < screenH / worldH ? screenW / minW : screenH / worldH;
  const width = Math.max(minW, Math.floor(screenW / scale));
  const height = Math.max(worldH, Math.floor(screenH / scale));
  return { width, height, scale };
}

// Whether a resize must rebuild the world (a page reload). Entering or leaving fullscreen
// only grows or shrinks the screen, and Phaser's FIT scaling already covers that; a reload
// would also exit fullscreen again. A rotation changes the world's shape, so it still rebuilds.
export function shouldRebuild({ sizeChanged, fullscreenToggled, landscapeBuilt, landscapeNow }) {
  if (!sizeChanged) return false;
  return !fullscreenToggled || landscapeBuilt !== landscapeNow;
}
