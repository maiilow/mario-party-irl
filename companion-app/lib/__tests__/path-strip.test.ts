import { describe, expect, it } from 'vitest';
import { getPath } from '../board-utils';
import { getStarSpot } from '../board';

const ids = (from: number, towards: 1 | 2 | 3 | 4) => getPath(from, 10, getStarSpot(towards).beforeSpace).map(s => s.id);

describe('path strip route', () => {
  it('with the Star at spot 1, goes 6 → 7 towards it', () => {
    expect(ids(5, 1).slice(0, 3)).toEqual([6, 7, 8]);
    expect(ids(5, 1)).toContain(12);
  });

  it('with the Star at spot 2, goes 6 → 25 → 26 → 27', () => {
    expect(ids(5, 2).slice(0, 4)).toEqual([6, 25, 26, 27]);
  });

  it('shows 10 steps', () => {
    expect(ids(5, 2)).toHaveLength(10);
  });
});
