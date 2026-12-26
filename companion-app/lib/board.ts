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

// ─── Star spots as steps ─────────────────────────────────────────────────────
// On the printed board a Star spot is a step like any space: players count it
// and can land on it. board.json lists each spot between two spaces; here each
// one becomes its own node, id STAR_NODE_BASE + spot (101–104), so the path
// afterSpace → beforeSpace becomes afterSpace → Star spot → beforeSpace.
export const STAR_NODE_BASE = 100;

export function starNodeId(spot: number): number {
  return STAR_NODE_BASE + spot;
}

/** The Star spot number (1–4) if this id is a Star spot, otherwise null. */
export function starSpotOf(id: number): number | null {
  const spot = id - STAR_NODE_BASE;
  return (boardJson.starSpots as { spot: number }[]).some(s => s.spot === spot) ? spot : null;
}

for (const s of boardJson.starSpots as { spot: number; afterSpace: number; beforeSpace: number }[]) {
  const after = spaceMap.get(s.afterSpace)!;
  const node = starNodeId(s.spot);
  spaceMap.set(s.afterSpace, { ...after, next: after.next.map(n => (n === s.beforeSpace ? node : n)) });
  spaceMap.set(node, { id: node, type: 'star', next: [s.beforeSpace] });
}

/** Whether a player can be on this id: a numbered space or a Star spot. */
export function isBoardPosition(id: number): boolean {
  return id !== START_ID && spaceMap.has(id);
}

/** "space 12" or "Star spot 2". */
export function positionName(id: number): string {
  const spot = starSpotOf(id);
  return spot !== null ? `Star spot ${spot}` : `space ${id}`;
}

export function getSpace(id: number): Space {
  const s = spaceMap.get(id);
  if (!s) throw new Error(`Space ${id} not found in board`);
  return s;
}

export const starSpots: StarSpot[] = boardJson.starSpots as StarSpot[];

// ─── Path finding ────────────────────────────────────────────────────────────

/** Fewest steps from `fromId` to `toId` along the board (Infinity if it can't be reached). */
export function stepsBetween(fromId: number, toId: number): number {
  if (fromId === toId) return 0;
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


/**
 * DFS: find all simple paths from fromId to toId within maxSteps.
 * Prevents cycles by not revisiting spaces already in the current path
 * (except the destination itself, which is allowed as the final stop).
 */
export function findPaths(fromId: number, toId: number, maxSteps: number): number[][] {
  const results: number[][] = [];

  function dfs(path: number[]): void {
    const current = path[path.length - 1];

    if (path.length > 1 && current === toId) {
      results.push(path.slice());
      return;
    }

    if (path.length - 1 >= maxSteps) return;

    for (const next of getSpace(current).next) {
      // Allow visiting next if not already in path, or if it is the destination.
      if (!path.includes(next) || next === toId) {
        path.push(next);
        dfs(path);
        path.pop();
      }
    }
  }

  dfs([fromId]);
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
): StarPassResult {
  const paths = findPaths(fromId, toId, maxSteps);
  if (paths.length === 0) return 'none';

  // Passing the Star spot or landing on it both count (starting on it does not).
  const node = starNodeId(starSpot.spot);
  let crossCount = 0;
  for (const path of paths) {
    if (path.slice(1).includes(node)) crossCount++;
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
export function shopsPassedEnRoute(fromId: number, toId: number, maxSteps: number): Array<1 | 2 | 3> {
  const paths = findPaths(fromId, toId, maxSteps);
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
