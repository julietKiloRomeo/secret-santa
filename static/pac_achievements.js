// Pac-Santa achievement tiers. Pure rules: the game passes the levels it cleared without dying.
// Tier n needs levels 1..n all flawless, so one death early ends the climb for that run.
const GAME = 'pac-santa';
const TIERS = ['Buckler', 'Aegis', 'Ægishjálmur'];

export function reachedPacIds({ flawless = [] }) {
  const ids = [];
  for (let n = 1; n <= TIERS.length && flawless.includes(n); n += 1) ids.push(`${GAME}:flawless:${n}`);
  return ids;
}

export function pacTierName(id) {
  const [game, track, tier] = id.split(':');
  return game === GAME && track === 'flawless' ? (TIERS[Number(tier) - 1] ?? null) : null;
}
