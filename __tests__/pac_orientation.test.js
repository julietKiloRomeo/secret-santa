import { transpose } from '../static/pac_orientation';

test('transpose swaps rows and columns', () => {
  expect(transpose(['ab', 'cd', 'ef'])).toEqual(['ace', 'bdf']);
});

test('transposing twice gives back the original maze', () => {
  const m = ['#.#', '...', '#S#'];
  expect(transpose(transpose(m))).toEqual(m);
});
