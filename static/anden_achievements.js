// Flappy Santa achievement tiers. Pure rules: the game passes the chimneys hit in one "Over tagene" round.
// Tier n needs n chimneys hit with dropped presents in a single bonus round.
const GAME = 'flappy-santa';

export const DELIVERY_TIERS = [
  { n: 1, name: 'Ratatosk' },
  { n: 2, name: 'Hermod' },
  { n: 3, name: 'Hugin & Munin' },
];

// Every tier the hit count has reached, as ids. Repeats are harmless: the server keeps the first.
export function deliveryTiersFor(hits) {
  return DELIVERY_TIERS.filter((t) => hits >= t.n).map((t) => `${GAME}:delivery:${t.n}`);
}

export function andenTierName(id) {
  const [game, track, tier] = id.split(':');
  if (game !== GAME || track !== 'delivery') return null;
  return DELIVERY_TIERS.find((t) => String(t.n) === tier)?.name ?? null;
}
