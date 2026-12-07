import { transpose, cameraFor, tileAt } from '../static/pac_orientation';

test('transpose swaps rows and columns', () => {
  expect(transpose(['ab', 'cd', 'ef'])).toEqual(['ace', 'bdf']);
});

test('transposing twice gives back the original maze', () => {
  const m = ['#.#', '...', '#S#'];
  expect(transpose(transpose(m))).toEqual(m);
});

describe('small-screen camera', () => {
  // A 31 x 37 tile maze in 24 px tiles: 744 x 888 px game space.
  const size = { w: 744, h: 888 };

  test('the narrow screen side shows about 2/3 of the maze on that side', () => {
    // portrait phone: the screen is narrower than the maze, so width is the narrow side
    const cam = cameraFor({ ...size, viewW: 300, viewH: 600, santaX: 372, santaY: 444 });
    expect(cam.zoom).toBeCloseTo(300 / (744 * (2 / 3)), 5);
  });

  test('Santa in the middle of the maze: the camera centres on him', () => {
    const cam = cameraFor({ ...size, viewW: 300, viewH: 600, santaX: 372, santaY: 444 });
    expect(cam.x).toBeCloseTo(372);
    expect(cam.y).toBeCloseTo(444);
  });

  test('near an edge the camera stops at the maze border, so the edge stays on screen', () => {
    // 360 x 640: the visible height (882 px) is just under the maze height (888 px), so the clamp applies
    const cam = cameraFor({ ...size, viewW: 360, viewH: 640, santaX: 10, santaY: 10 });
    const halfW = 360 / cam.zoom / 2;
    const halfH = 640 / cam.zoom / 2;
    expect(cam.x - halfW).toBeCloseTo(0);
    expect(cam.y - halfH).toBeCloseTo(0);
  });

  test('a view taller than the maze is centred on that axis', () => {
    // portrait view: the visible height (992 px) is more than the maze height (888 px)
    const cam = cameraFor({ ...size, viewW: 300, viewH: 1200, santaX: 10, santaY: 10 });
    expect(cam.y).toBeCloseTo(444);
  });
});

describe('tap to tile', () => {
  test('a tap at the centre of tile (5, 3) is that tile, whatever the zoom', () => {
    // world coordinates: tile centre = x * 24 + 12
    expect(tileAt({ x: 5 * 24 + 12, y: 3 * 24 + 12 })).toEqual({ x: 5, y: 3 });
  });

  test('a tap just short of a tile centre still snaps to that tile', () => {
    expect(tileAt({ x: 5 * 24 + 12 + 10, y: 3 * 24 + 12 - 10 })).toEqual({ x: 5, y: 3 });
  });
});
