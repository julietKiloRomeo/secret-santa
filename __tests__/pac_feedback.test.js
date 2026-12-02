import { feedbackFor } from '../static/pac_feedback';

test('no feedback when nothing changed', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 3, level: 1 })).toEqual({
    lostLife: false,
    levelUp: false,
  });
});

test('losing a life is reported', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 2, level: 1 })).toEqual({
    lostLife: true,
    levelUp: false,
  });
});

test('gaining an extra life is not reported as a loss', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 4, level: 1 })).toEqual({
    lostLife: false,
    levelUp: false,
  });
});

test('a new level is reported with its number', () => {
  expect(feedbackFor({ lives: 3, level: 1 }, { lives: 3, level: 2 })).toEqual({
    lostLife: false,
    levelUp: true,
    level: 2,
  });
});
