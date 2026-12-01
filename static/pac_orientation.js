// Pac-Santa orientation helpers. Pure, no Phaser.
// Portrait screens use a tall maze, landscape screens the same maze transposed (swapped rows and columns).
export function transpose(rows) {
  const h = rows.length;
  const w = rows[0].length;
  return Array.from({ length: w }, (_, x) => Array.from({ length: h }, (_, y) => rows[y][x]).join(''));
}
