import type { SpaceType } from './game.types';
import boardJson from './board.json';

export interface Space {
  id: number;
  type: SpaceType;
  next: number[];
  shop?: 1 | 2 | 3;
}

export interface StarSpot {
  spot: 1 | 2 | 3 | 4;
  afterSpace: number;
  beforeSpace: number;
}

// Virtual ID for the start position (not a real board space).
export const START_ID = 0;

const spaceMap = new Map<number, Space>(
  (boardJson.spaces as Space[]).map(s => [s.id, s])
);

// Virtual start space: id 0, connects to space 1
spaceMap.set(START_ID, {
  id: START_ID,
  type: 'coins',
  next: boardJson.start.next,
});

// ─── Star spots ──────────────────────────────────────────────────────────────
// A Star spot lies between two spaces (afterSpace → beforeSpace) and is not a
// step (decided 30 Dec, was a step from 26 Dec): players don't count it and
// can't land on it. Moving from afterSpace to beforeSpace (either way) passes it.

/**
 * Games saved before 30 Dec could have a player standing on a Star spot (id 101–104).
 * Such a player counts as standing on the space just before the Star.
 */
export function onBoard(id: number): number {
  if (spaceMap.has(id)) return id;
  const spot = (boardJson.starSpots as StarSpot[]).find(s => s.spot === id - 100);
  return spot ? spot.afterSpace : id;
}

/** Whether a player can be on this id: a numbered space. */
export function isBoardPosition(id: number): boolean {
  return id !== START_ID && spaceMap.has(id);
}

/** "space 12". */
export function positionName(id: number): string {
  return `space ${id}`;
}

export function getSpace(id: number): Space {
  const s = spaceMap.get(id);
  if (!s) throw new Error(`Space ${id} not found in board`);
  return s;
}

export const starSpots: StarSpot[] = boardJson.starSpots as StarSpot[];

// ─── Path finding ────────────────────────────────────────────────────────────

/** Fewest steps from `fromId` to `toId` along the board (Infinity if it can't be reached). */
export function stepsBetween(fromId: number, toId: number, reverse = false): number {
  fromId = onBoard(fromId);
  if (fromId === toId) return 0;
  if (reverse) {
    // Search outward one step at a time, raising the limit until a route turns up.
    for (let limit = 1; limit <= REVERSE_SEARCH_LIMIT; limit++) {
      if (findPaths(fromId, toId, limit, true).length) return limit;
    }
    return Infinity;
  }
  const seen = new Set([fromId]);
  let frontier = [fromId];
  for (let steps = 1; frontier.length; steps++) {
    const nextFrontier: number[] = [];
    for (const id of frontier) {
      for (const n of getSpace(id).next) {
        if (n === toId) return steps;
        if (!seen.has(n)) { seen.add(n); nextFrontier.push(n); }
      }
    }
    frontier = nextFrontier;
  }
  return Infinity;
}

// ─── Moving backwards (Reverse Mushroom) ─────────────────────────────────────
// A reversed player moves against the arrows. At a fork or merge (a space with
// more than one way in or out) they may turn and go forward down another path
// instead, and from then on they move forward.
const REVERSE_SEARCH_LIMIT = 24;

const predMap = new Map<number, number[]>();
for (const [id, sp] of spaceMap) {
  for (const n of sp.next) predMap.set(n, [...(predMap.get(n) ?? []), id]);
}

/** Spaces one step against the arrows (never back onto the start). */
export function previousSpaces(id: number): number[] {
  return (predMap.get(id) ?? []).filter(p => p !== START_ID);
}

/**
 * For each space, the fewest steps to `toId` along the arrows (`forward`) and
 * ignoring the arrows (`any`, a lower bound for every kind of move). Used to
 * stop exploring a route as soon as it can no longer reach `toId` in time.
 */
function distancesTo(toId: number): { forward: Map<number, number>; any: Map<number, number> } {
  const bfs = (neighbours: (id: number) => number[]) => {
    const dist = new Map<number, number>([[toId, 0]]);
    let frontier = [toId];
    while (frontier.length) {
      const next: number[] = [];
      for (const id of frontier) {
        for (const n of neighbours(id)) {
          if (!dist.has(n)) { dist.set(n, dist.get(id)! + 1); next.push(n); }
        }
      }
      frontier = next;
    }
    return dist;
  };
  return {
    forward: bfs(id => predMap.get(id) ?? []),                           // walk the arrows backwards from the target
    any: bfs(id => [...(predMap.get(id) ?? []), ...(spaceMap.get(id)?.next ?? [])]),
  };
}

function isJunction(id: number): boolean {
  return previousSpaces(id).length > 1 || getSpace(id).next.length > 1;
}

/**
 * DFS: find all simple paths from fromId to toId within maxSteps.
 * Prevents cycles by not revisiting spaces already in the current path
 * (except the destination itself, which is allowed as the final stop).
 * With `reverse`, the first steps go backwards (see above).
 */
export function findPaths(fromId: number, toId: number, maxSteps: number, reverse = false): number[][] {
  fromId = onBoard(fromId);
  const results: number[][] = [];
  const dist = distancesTo(toId);

  function dfs(path: number[], backwards: boolean): void {
    const current = path[path.length - 1];

    if (path.length > 1 && current === toId) {
      results.push(path.slice());
      return;
    }

    // Stop when the target can no longer be reached in the steps left
    const left = maxSteps - (path.length - 1);
    const need = (backwards ? dist.any : dist.forward).get(current) ?? Infinity;
    if (left <= 0 || need > left) return;

    const moves: Array<[number, boolean]> = [];
    if (backwards) {
      for (const p of previousSpaces(current)) moves.push([p, true]);
      // Turn forward at a fork or merge (not on the very first step)
      if (path.length > 1 && isJunction(current)) {
        for (const n of getSpace(current).next) moves.push([n, false]);
      }
    } else {
      for (const n of getSpace(current).next) moves.push([n, false]);
    }

    for (const [next, back] of moves) {
      // Allow visiting next if not already in path, or if it is the destination.
      if (!path.includes(next) || next === toId) {
        path.push(next);
        dfs(path, back);
        path.pop();
      }
    }
  }

  dfs([fromId], reverse);
  return results;
}

export type StarPassResult = 'all' | 'some' | 'none';

/**
 * Checks whether the active star spot lies on the route.
 * Returns 'all' if every possible path crosses it,
 *         'some' if at least one path does,
 *         'none' otherwise.
 */
export function checkStarPass(
  fromId: number,
  toId: number,
  starSpot: StarSpot,
  maxSteps: number,
  reverse = false,
): StarPassResult {
  const paths = findPaths(fromId, toId, maxSteps, reverse);
  if (paths.length === 0) return 'none';

  // Stepping from afterSpace to beforeSpace (or back, moving backwards) passes the Star
  const a = starSpot.afterSpace, b = starSpot.beforeSpace;
  let crossCount = 0;
  for (const path of paths) {
    if (path.some((id, i) => i > 0 && ((path[i - 1] === a && id === b) || (path[i - 1] === b && id === a)))) crossCount++;
  }

  if (crossCount === 0) return 'none';
  if (crossCount === paths.length) return 'all';
  return 'some';
}

/**
 * Returns shop IDs that the player passes through en route
 * (i.e. in the path but NOT the destination space).
 * Landing on a shop is handled as a space effect, not here.
 */
export function shopsPassedEnRoute(fromId: number, toId: number, maxSteps: number, reverse = false): Array<1 | 2 | 3> {
  const paths = findPaths(fromId, toId, maxSteps, reverse);
  const found = new Set<1 | 2 | 3>();

  for (const path of paths) {
    // slice(1, -1) skips both fromId (index 0) and toId (last index)
    for (const spaceId of path.slice(1, -1)) {
      const space = spaceMap.get(spaceId);
      if (space?.type === 'shop' && space.shop != null) {
        found.add(space.shop as 1 | 2 | 3);
      }
    }
  }

  return Array.from(found);
}

/**
 * Returns the star spot object for a given spot number.
 */
export function getStarSpot(spot: 1 | 2 | 3 | 4): StarSpot {
  const s = starSpots.find(ss => ss.spot === spot);
  if (!s) throw new Error(`Star spot ${spot} not found`);
  return s;
}
