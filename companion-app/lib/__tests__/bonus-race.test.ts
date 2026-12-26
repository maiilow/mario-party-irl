import { describe, it, expect } from 'vitest';
import { RACE_RUN_MS, raceKeyframes, raceProgress } from '../bonusRace';

describe('bonus Star race', () => {
  const ids = ['a', 'b', 'c'];

  it('winners reach the Star at the end; the others stop short', () => {
    for (const seed of ['g1:minigame', 'g1:coin', 'g2:event', 'x', 'y', 'z']) {
      const f = raceKeyframes(seed, ids, ['b']);
      expect(raceProgress(f.b, RACE_RUN_MS)).toBe(1);
      expect(raceProgress(f.a, RACE_RUN_MS)).toBeLessThan(0.9);
      expect(raceProgress(f.c, RACE_RUN_MS)).toBeLessThan(0.9);
      expect(raceProgress(f.b, RACE_RUN_MS * 0.9)).toBeLessThan(1); // not before the end
    }
  });

  it('someone else is in front for a while', () => {
    for (const seed of ['g1:minigame', 'g1:coin', 'g2:event', 'x', 'y', 'z']) {
      const f = raceKeyframes(seed, ids, ['b']);
      const leads = [0.4, 0.5, 0.6, 0.7].some(p => {
        const t = RACE_RUN_MS * p;
        return Math.max(raceProgress(f.a, t), raceProgress(f.c, t)) > raceProgress(f.b, t);
      });
      expect(leads).toBe(true);
    }
  });

  it('tied winners arrive together; never moves backwards', () => {
    const f = raceKeyframes('tie', ids, ['a', 'c']);
    expect(raceProgress(f.a, RACE_RUN_MS)).toBe(1);
    expect(raceProgress(f.c, RACE_RUN_MS)).toBe(1);
    for (const id of ids) for (let k = 1; k < f[id].length; k++) expect(f[id][k]).toBeGreaterThanOrEqual(f[id][k - 1]);
  });

  it('is the same every time for the same reveal', () => {
    expect(raceKeyframes('s', ids, ['a'])).toEqual(raceKeyframes('s', ids, ['a']));
  });
});
