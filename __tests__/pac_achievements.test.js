import { reachedPacIds, pacTierName } from '../static/pac_achievements';

test('tier n needs the first n levels cleared without losing a life', () => {
  expect(reachedPacIds({ flawless: [] })).toEqual([]);
  expect(reachedPacIds({ flawless: [1] })).toEqual(['pac-santa:flawless:1']);
  expect(reachedPacIds({ flawless: [1, 2, 3, 4] })).toEqual([
    'pac-santa:flawless:1',
    'pac-santa:flawless:2',
    'pac-santa:flawless:3',
  ]);
});

test('a death on an early level blocks the later tiers', () => {
  expect(reachedPacIds({ flawless: [2, 3] })).toEqual([]);
  expect(reachedPacIds({ flawless: [1, 3] })).toEqual(['pac-santa:flawless:1']);
});

test('tier ids resolve to badge names; other ids do not', () => {
  expect(pacTierName('pac-santa:flawless:1')).toBe('Buckler');
  expect(pacTierName('pac-santa:flawless:3')).toBe('Ægishjálmur');
  expect(pacTierName('snake:loops:1')).toBeNull();
});
