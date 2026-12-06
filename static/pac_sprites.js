// Pac-Santa sprite choices: pure, no Phaser. The view asks these which texture to draw.

const GHOST_DIRS = ['up', 'down', 'left', 'right'];

// Ghosts have four facings per personality (ghost-<personality>-<dir>). Unknown or missing
// direction falls back to down, so a missing key is never requested.
export const ghostSpriteKey = (personality, dir) =>
  `ghost-${personality}-${GHOST_DIRS.includes(dir) ? dir : 'down'}`;

// Santa's art faces right. Left mirrors it; up and down rotate it (see FACING in pac_santa.js).
export const santaSpriteFacing = (dir) => {
  if (dir === 'left') return { key: 'right', flip: true };
  if (dir === 'up') return { key: 'right', flip: false, angle: -90 };
  if (dir === 'down') return { key: 'right', flip: false, angle: 90 };
  return { key: 'right', flip: false };
};

// Which texture a ghost is drawn with. States (scared, frozen, eaten) win over facing.
// Every ghost has a personality (chasers included), so every moving ghost has a directional sprite.
export const ghostKeyFor = (gh, _index, { allFrozen = false, scaredSecsLeft = Infinity } = {}) => {
  if (gh.eaten) return 'ghost-eyes';
  if (allFrozen || gh.frozen > 0) return 'ghost-frozen';
  if (gh.frightened) {
    // In the last BLINK_SECS of the scare the ghost flashes back to its normal sprite, 4 times a second.
    const blink = scaredSecsLeft <= BLINK_SECS && Math.floor(scaredSecsLeft * 8) % 2 === 1;
    return blink ? ghostSpriteKey(gh.personality ?? 'chaser', gh.dir) : 'ghost-scared';
  }
  return ghostSpriteKey(gh.personality ?? 'chaser', gh.dir);
};

// Edible ghosts warn that they are about to turn back by blinking over the last two seconds.
export const BLINK_SECS = 2;

// The Shy shows its "!" in the wind-up and the charge: the tell before it storms at Santa.
export const showShyAlert = (shy) => shy?.mode === 'windup' || shy?.mode === 'charge';

// The Sprinter always shows its speed streaks, so the player learns what it looks like.
export const showSprintStreaks = (gh) => gh.personality === 'sprinter';

// Intro card for a personality, in the same Danish voice as the loot cards. Chasers have none.
const INTRO_CARDS = {
  chaser: {
    title: 'Jægeren: den jager dig',
    flavor:
      'Den ser dig, når du er tæt nok på, og løber efter dig. Ser den dig ikke, går den tilbage til sit hjørne.',
    tell: 'Den har en rød nisselue og et grønt grin.',
  },
  sprinter: {
    title: 'Sprinteren: den hurtige',
    flavor: 'Den er altid lidt hurtigere end dig. Du kan ikke løbe fra den, så hold øje med, hvor den er.',
    tell: 'Den har blå lynstriber bag sig.',
  },
  shy: {
    title: 'Den sky: stormer frem, og trækker sig så tilbage',
    flavor:
      'Når den mærker dig, står den stille et øjeblik og stormer så mod dig i dobbelt fart, men kun et kort stykke. Bagefter vender den om og skjuler sig.',
    tell: 'Ser du et rødt udråbstegn over hovedet på den, så kom væk fra dens vej. Nu!',
  },
  ambusher: {
    title: 'Baghold: den løber dig i møde',
    flavor:
      'Når den har set dig, arbejder den sammen med de andre spøgelser. Den ved, hvor de har set dig, og venter der, hvor du flygter hen.',
    tell: 'Den har et grønt halstørklæde og en hætte.',
  },
};

export const introCardFor = (personality) => {
  const card = INTRO_CARDS[personality];
  return card ? { ...card } : null;
};

// Run guide with the story, shown at the start of every run.
export const GUIDE_CARD = {
  kicker: 'Julen står på spil',
  title: 'Julen er i dine hænder',
  flavor:
    'Julens spøgelser vil ødelægge julen. Julens skæbne er i dine hænder, julemand. Hvis du dør, dør julen.',
  rules: [
    'Styr julemanden med piletasterne, WASD eller ved at swipe.',
    'Spis alle kagemændene for at komme til næste bane. På hver ny bane møder du nye spøgelser.',
    'Spis slikstokkene, så kan du spise spøgelserne, mens de er bange.',
    'Du har tre liv. Et spøgelse, der rammer dig, koster et liv.',
  ],
};
