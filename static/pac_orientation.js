// Pac-Santa orientation helpers. Pure, no Phaser.
// Portrait screens use a tall maze, landscape screens the same maze transposed (swapped rows and columns).
export function transpose(rows) {
  const h = rows.length;
  const w = rows[0].length;
  return Array.from({ length: w }, (_, x) => Array.from({ length: h }, (_, y) => rows[y][x]).join(''));
}

// Small-screen camera. The screen's narrow side shows 2/3 of the maze on that side; the camera
// follows Santa, clamped so the maze edge never leaves the screen. Sizes are in game pixels.
// shortcut: assumes the view fits the maze on the other axis at this zoom, no fit-to-screen fallback.
export function cameraFor({ w, h, viewW, viewH, santaX, santaY }) {
  const narrowIsWidth = viewW <= viewH;
  const zoom = narrowIsWidth ? viewW / (w * (2 / 3)) : viewH / (h * (2 / 3));
  const halfW = viewW / zoom / 2;
  const halfH = viewH / zoom / 2;
  const clamp = (v, half, max) => (2 * half >= max ? max / 2 : Math.min(Math.max(v, half), max - half));
  return { zoom, x: clamp(santaX, halfW, w), y: clamp(santaY, halfH, h) };
}

// The tile a tap lands on, from world (game) coordinates. Taps snap to the nearest tile centre.
export function tileAt({ x, y }, tile = 24) {
  return { x: Math.round((x - tile / 2) / tile), y: Math.round((y - tile / 2) / tile) };
}
