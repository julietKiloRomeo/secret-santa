import {
  ghostSpriteKey,
  ghostKeyFor,
  santaSpriteFacing,
  showShyAlert,
  showSprintStreaks,
  introCardFor,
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
