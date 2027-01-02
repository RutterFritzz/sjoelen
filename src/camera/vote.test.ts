import { expect, it } from 'vitest';
import type { GateCounts } from '../domain/types';
import { vote } from './vote';

it('takes the most common count of each gate, and says which ones are steady', () => {
  expect(vote([])).toBeNull();
  expect(vote([[1, 2, 3, 4]])).toEqual({ counts: [1, 2, 3, 4], steady: [false, false, false, false] });
  const counts: GateCounts[] = [
    [1, 2, 0, 4],
    [1, 3, 0, 4],
    [1, 2, 0, 5],
    [2, 3, 0, 5],
    [1, 2, 0, 6],
  ];
  // The last gate is a tie that the newest count is not part of, so the first one stays.
  expect(vote(counts)).toEqual({ counts: [1, 2, 0, 4], steady: [true, false, true, false] });
});

it('forgets old counts, as the discs may have changed', () => {
  const old: GateCounts[] = Array(9).fill([9, 9, 9, 9]);
  const recent: GateCounts[] = Array(5).fill([1, 1, 1, 1]);
  expect(vote([...old, ...recent])).toEqual({ counts: [1, 1, 1, 1], steady: [true, true, true, true] });
});
