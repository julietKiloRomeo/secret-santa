// Reindeer Rush achievement tiers. Pure rules: the game passes the nightmares escaped in one run.
// Tier n needs n escapes in a single run.
const GAME = 'reindeer-rush';

export const NIGHTMARE_TIERS = [
  { n: 1, name: 'Mara' },
  { n: 2, name: 'Nótt' },
  { n: 3, name: 'Dagr' },
];

// Every tier the escape count has reached, as ids. Repeats are harmless: the server keeps the first.
export function reachedNightmareIds(escapes) {
  return NIGHTMARE_TIERS.filter((t) => escapes >= t.n).map((t) => `${GAME}:nightmares:${t.n}`);
}

export function nightmareTierName(id) {
  const [game, track, tier] = id.split(':');
  if (game !== GAME || track !== 'nightmares') return null;
  return NIGHTMARE_TIERS.find((t) => String(t.n) === tier)?.name ?? null;
}
