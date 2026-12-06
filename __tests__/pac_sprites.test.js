import {
  ghostSpriteKey,
  ghostKeyFor,
  santaSpriteFacing,
  showShyAlert,
  showSprintStreaks,
  introCardFor,
  GUIDE_CARD,
} from '../static/pac_sprites.js';

describe('ghostSpriteKey', () => {
  test('a moving ghost looks where it moves', () => {
    expect(ghostSpriteKey('sprinter', 'up')).toBe('ghost-sprinter-up');
    expect(ghostSpriteKey('shy', 'left')).toBe('ghost-shy-left');
    expect(ghostSpriteKey('ambusher', 'right')).toBe('ghost-ambusher-right');
  });

  test('a ghost with no direction yet looks down', () => {
    expect(ghostSpriteKey('sprinter', null)).toBe('ghost-sprinter-down');
  });

  test('an unknown direction falls back to down, never a missing key', () => {
    expect(ghostSpriteKey('shy', 'sideways')).toBe('ghost-shy-down');
  });
});

describe('santaSpriteFacing', () => {
  test('profile Santa faces right, so moving left mirrors him', () => {
    expect(santaSpriteFacing('right')).toEqual({ key: 'right', flip: false });
    expect(santaSpriteFacing('left')).toEqual({ key: 'right', flip: true });
  });

  test('up and down keep the sprite upright and rotate it', () => {
    expect(santaSpriteFacing('up')).toEqual({ key: 'right', flip: false, angle: -90 });
    expect(santaSpriteFacing('down')).toEqual({ key: 'right', flip: false, angle: 90 });
  });
});

describe('edible ghosts blink before they turn back', () => {
  const scared = { personality: 'shy', dir: 'up', frightened: true };

  test('a scared ghost with time left shows the scared sprite', () => {
    expect(ghostKeyFor(scared, 0, { scaredSecsLeft: 5 })).toBe('ghost-scared');
  });

  test('in the last 2 seconds a scared ghost flashes between scared and its normal sprite', () => {
    const keys = [0, 0.1, 0.2, 0.3, 0.4, 0.5].map((t) =>
      ghostKeyFor(scared, 0, { scaredSecsLeft: 2 - t * 0.5 }),
    );
    expect(new Set(keys)).toEqual(new Set(['ghost-scared', 'ghost-shy-up']));
  });

  test('the blink is steady on each half-cycle, not random', () => {
    expect(ghostKeyFor(scared, 0, { scaredSecsLeft: 1.9 })).toBe(
      ghostKeyFor(scared, 0, { scaredSecsLeft: 1.9 }),
    );
  });

  test('no blink without a timer: a scared ghost stays scared', () => {
    expect(ghostKeyFor(scared, 0)).toBe('ghost-scared');
  });
});

describe('ghostKeyFor', () => {
  test('a ghost with a personality shows its facing sprite', () => {
    expect(ghostKeyFor({ personality: 'shy', dir: 'left' }, 0)).toBe('ghost-shy-left');
  });

  test('a ghost without a personality is a chaser and shows the chaser sprite', () => {
    expect(ghostKeyFor({ dir: 'left' }, 1)).toBe('ghost-chaser-left');
  });

  test('frightened, frozen and eaten states override the facing sprite', () => {
    expect(ghostKeyFor({ personality: 'shy', dir: 'up', frightened: true }, 0)).toBe('ghost-scared');
    expect(ghostKeyFor({ personality: 'shy', dir: 'up', eaten: true }, 0)).toBe('ghost-eyes');
  });
});

describe('chasers use the chaser sprite in every direction', () => {
  test('every chaser faces its way with ghost-chaser-<dir>, never a fixed sprite', () => {
    for (const dir of ['up', 'down', 'left', 'right']) {
      expect(ghostKeyFor({ personality: 'chaser', dir }, 2)).toBe(`ghost-chaser-${dir}`);
    }
  });
});

describe('overlays', () => {
  test('the Shy shows its "!" only while it is about to charge', () => {
    expect(showShyAlert({ mode: 'idle', t: 0 })).toBe(false);
    expect(showShyAlert({ mode: 'windup', t: 0.1 })).toBe(true);
    expect(showShyAlert({ mode: 'charge', t: 0.2 })).toBe(true);
    expect(showShyAlert({ mode: 'retreat', t: 0.2 })).toBe(false);
  });

  test('the Sprinter shows speed streaks every time it is moving, not only when boosted', () => {
    expect(showSprintStreaks({ personality: 'sprinter', boosted: true })).toBe(true);
    expect(showSprintStreaks({ personality: 'sprinter', boosted: false })).toBe(true);
    expect(showSprintStreaks({ personality: 'chaser', boosted: true })).toBe(false);
  });
});

describe('intro card', () => {
  test('names the new personality with its own line', () => {
    expect(introCardFor('sprinter').title).toBe('Sprinteren: den hurtige');
    expect(introCardFor('shy').title).toBe('Den sky: stormer frem, og trækker sig så tilbage');
    expect(introCardFor('ambusher').title).toBe('Baghold: den løber dig i møde');
  });

  test('the chaser is introduced on level 1 with its own card', () => {
    expect(introCardFor('chaser').title).toBe('Jægeren: den jager dig');
    expect(introCardFor('chaser').tell).not.toMatch(/første bane/);
  });

  test('the Shy card warns to get out of the way at the "!" and says the charge is short', () => {
    const c = introCardFor('shy');
    expect(c.tell).toMatch(/udråbstegn/);
    expect(c.tell).toMatch(/væk fra/);
    expect(`${c.flavor} ${c.tell}`).toMatch(/kort stykke/);
  });

  test('the Sprinter card says it is always faster than you, with no corner zone', () => {
    const c = introCardFor('sprinter');
    expect(`${c.flavor} ${c.tell}`).toMatch(/altid/);
    expect(`${c.flavor} ${c.tell}`).not.toMatch(/Øverst til venstre/);
  });

  test('an unknown personality has no card', () => {
    expect(introCardFor('nobody')).toBeNull();
  });
});

describe('GUIDE_CARD', () => {
  test('the run guide has the Danish title and kicker', () => {
    expect(GUIDE_CARD.kicker).toBe('Julen står på spil');
    expect(GUIDE_CARD.title).toBe('Julen er i dine hænder');
  });

  test('the rules cover eating the gingerbread men, the candy and the lives', () => {
    expect(GUIDE_CARD.rules).toHaveLength(4);
    const text = GUIDE_CARD.rules.join(' ');
    expect(text).toMatch(/kagemænd/);
    expect(text).not.toMatch(/pebernød/);
    expect(text).toMatch(/slikstok/);
    expect(text).toMatch(/spøgelser/);
    expect(text).toMatch(/tre liv/);
  });
});
