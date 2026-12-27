import { poseAt } from './geometry';
import type { GameMap } from './types';

/**
 * Choosing a road with the movement controls. Every road out of a junction gets one of five directions, from far left to
 * far right as seen by whoever arrives, and at most one road has each of them. At the first junction with its five roads
 * that is A, W+A, W, W+D and D. The race decides by these directions, and the signs on the screen show the same ones.
 */
export type Slot = -2 | -1 | 0 | 1 | 2;
export interface Way {
  edge: number;
  /** Real angle on the map against the direction of arrival, in radians, to the right positive. */
  turn: number;
  /** Direction to hold, null when there are more roads than directions. */
  slot: Slot | null;
}
const SLOTS: Slot[] = [-2, -1, 0, 1, 2], STEP = Math.PI / 4;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Direction on the map in which somebody who came along `from` looks at a junction. */
export function arrival(map: GameMap, node: number, from: number | null): number {
  const e = from === null ? null : map.edges[from];
  if (!e) return 0;
  const p = poseAt(e, e.to === node ? e.length : 0);
  return Math.atan2(p.ty, p.tx);
}
/** What "straight on" means. With keys that follow the screen it is the closest direction a key can have. */
export const straight = (look: number, screen: boolean): number => (screen ? Math.round(look / STEP) * STEP : look);

export function waysOut(map: GameMap, node: number, from: number | null, exits: number[], screen = false): Way[] {
  const n = map.nodes[node], base = straight(arrival(map, node, from), screen);
  const all: Way[] = exits.map((edge) => { const p = poseAt(map.edges[edge], Math.min(18, map.edges[edge].length)); return { edge, turn: wrap(Math.atan2(p.y - n.y, p.x - n.x) - base), slot: null }; }).sort((a, b) => a.turn - b.turn);
  // Secret trails are the first to go without a direction of their own. They can still be clicked.
  const list = all.length > 5 ? [...all].sort((a, b) => Number(map.edges[a.edge].hidden) - Number(map.edges[b.edge].hidden)).slice(0, 5).sort((a, b) => a.turn - b.turn) : all;
  let best = Infinity, pick: Slot[] = [];
  const go = (i: number, from: number, sum: number, got: Slot[]): void => {
    if (sum >= best) return;
    if (i === list.length) { best = sum; pick = got; return; }
    for (let k = from; k <= SLOTS.length - (list.length - i); k++) go(i + 1, k + 1, sum + (list[i].turn * 1.25 - SLOTS[k] * STEP) ** 2, [...got, SLOTS[k]]);
  };
  go(0, 0, 0, []);
  list.forEach((w, i) => { w.slot = pick[i]; });
  return all;
}

/**
 * The road that is meant by a direction, in radians to the right of straight on. Null when nothing fits, or when two roads
 * fit equally well: then the racer waits instead of guessing.
 */
export function wayTo(ways: Way[], angle: number): number | null {
  if (Math.abs(angle) > Math.PI / 2 + 0.05) return null;
  const list = ways.filter((w) => w.slot !== null).map((w) => ({ w, off: Math.abs(w.slot! * STEP - angle) })).sort((a, b) => a.off - b.off);
  if (!list.length) return null;
  if (list.length === 1) return list[0].w.edge;
  if (list[0].off > Math.PI / 2 + 0.05) return null;
  if (list[1].off - list[0].off > 0.03) return list[0].w.edge;
  // Two roads are equally close. Leaning to one side means the outer one of them.
  return Math.abs(angle) < 0.17 ? null : list.slice(0, 2).sort((a, b) => Math.abs(b.w.slot!) - Math.abs(a.w.slot!))[0].w.edge;
}
/** Angle of held directions against straight on. `road`: x to the right and y forward. Otherwise x and y are directions on the map. */
export function lean(x: number, y: number, road: boolean, look: number): number | null {
  if (!x && !y) return null;
  return road ? Math.atan2(x, y) : wrap(Math.atan2(y, x) - straight(look, true));
}
/** The road held directions stand for at a junction. */
export function heldWay(map: GameMap, node: number, from: number | null, exits: number[], x: number, y: number, road: boolean): number | null {
  const a = lean(x, y, road, arrival(map, node, from));
  return a === null ? null : wayTo(waysOut(map, node, from, exits, !road), a);
}
