import { DELIVERY_TIERS, deliveryTiersFor, andenTierName } from '../static/anden_achievements';

test('three delivery tiers, one per chimney hit in a bonus round', () => {
  expect(DELIVERY_TIERS.map((t) => t.name)).toEqual(['Ratatosk', 'Hermod', 'Hugin & Munin']);
});

test('tier n needs n chimneys hit in one bonus round', () => {
  expect(deliveryTiersFor(0)).toEqual([]);
  expect(deliveryTiersFor(1)).toEqual(['flappy-santa:delivery:1']);
  expect(deliveryTiersFor(2)).toEqual(['flappy-santa:delivery:1', 'flappy-santa:delivery:2']);
  expect(deliveryTiersFor(7)).toEqual([
    'flappy-santa:delivery:1',
    'flappy-santa:delivery:2',
    'flappy-santa:delivery:3',
  ]);
});

test('missing or bad hit counts reach no tier', () => {
  expect(deliveryTiersFor(undefined)).toEqual([]);
  expect(deliveryTiersFor(NaN)).toEqual([]);
  expect(deliveryTiersFor(-1)).toEqual([]);
});

test('tier ids resolve to badge names; other ids do not', () => {
  expect(andenTierName('flappy-santa:delivery:1')).toBe('Ratatosk');
  expect(andenTierName('flappy-santa:delivery:3')).toBe('Hugin & Munin');
  expect(andenTierName('flappy-santa:delivery:4')).toBeNull();
  expect(andenTierName('snake:loops:1')).toBeNull();
});
