import { describe, expect, it } from 'vitest';
import { getPath, starNodeId } from '../board-utils';

const ids = (from: number, towards: number) => getPath(from, 10, starNodeId(towards)).map(s => s.id);

describe('path strip route', () => {
  it('with the Star at spot 1, goes 6 → 7 towards it', () => {
    expect(ids(5, 1).slice(0, 3)).toEqual([6, 7, 8]);
    expect(ids(5, 1)).toContain(101);
  });

  it('with the Star at spot 2, goes 6 → 25 → 26 → Star spot 2', () => {
    expect(ids(5, 2).slice(0, 5)).toEqual([6, 25, 26, 102, 27]);
  });

  it('shows 10 steps', () => {
    expect(ids(5, 2)).toHaveLength(10);
  });
});
