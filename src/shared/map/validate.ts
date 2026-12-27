import { TERRAIN } from '../data/terrain';
import type { GameMap, MapEdge } from './types';

export interface MapReport {
  ok: boolean;
  errors: string[];
  minMountain: number;
  minRiver: number;
  layersDiverge: number;
  layersMerge: number;
}

/** Nodes reachable from `from` following edges that pass the filter. */
export function reach(map: GameMap, from: number, use: (e: MapEdge) => boolean, reverse = false): Set<number> {
  const seen = new Set([from]);
  const stack = [from];
  while (stack.length) {
    const n = map.nodes[stack.pop()!];
    for (const ei of reverse ? n.in : n.out) {
      const e = map.edges[ei];
      if (!use(e)) continue;
      const t = reverse ? e.from : e.to;
      if (!seen.has(t)) { seen.add(t); stack.push(t); }
    }
  }
  return seen;
}

/** Topological order, or null when the graph has a cycle. */
export function topo(map: GameMap): number[] | null {
  const deg = map.nodes.map((n) => n.in.length);
  const q = map.nodes.filter((n) => !n.in.length).map((n) => n.id);
  const order: number[] = [];
  while (q.length) {
    const id = q.shift()!;
    order.push(id);
    for (const ei of map.nodes[id].out) if (--deg[map.edges[ei].to] === 0) q.push(map.edges[ei].to);
  }
  return order.length === map.nodes.length ? order : null;
}

/** Fewest crossings of a kind on any possible start-to-finish path, hidden trails included. */
export function minCrossings(map: GameMap, kind: 'mountain' | 'river'): number {
  const order = topo(map);
  if (!order) return -1;
  const best = map.nodes.map(() => Infinity);
  best[map.start] = 0;
  for (const id of order) for (const ei of map.nodes[id].out) {
    const e = map.edges[ei];
    best[e.to] = Math.min(best[e.to], best[id] + (e.crossing === kind ? 1 : 0));
  }
  return best[map.finish];
}

export function validateMap(map: GameMap): MapReport {
  const errors: string[] = [];
  const all = () => true;
  const fwd = reach(map, map.start, all);
  const back = reach(map, map.finish, all, true);
  const openBack = reach(map, map.finish, (e) => !e.hidden, true);
  if (!topo(map)) errors.push('Graph has a cycle');
  if (fwd.size !== map.nodes.length) errors.push('Some locations cannot be reached from the start');
  if (back.size !== map.nodes.length) errors.push('Some locations cannot reach the finish');
  if (openBack.size !== map.nodes.length) errors.push('Some locations need a hidden trail to reach the finish');
  if (map.nodes[map.start].out.length !== 1) errors.push('The start must have one shared road');
  const first = map.nodes[map.edges[map.nodes[map.start].out[0]].to];
  if (first.out.length !== 5) errors.push('The first junction must have five exits');
  const minMountain = minCrossings(map, 'mountain');
  const minRiver = minCrossings(map, 'river');
  if (minMountain < 2) errors.push('A route skips a mountain crossing');
  if (minRiver < 2) errors.push('A route skips a river crossing');
  if (reach(map, map.start, (e) => TERRAIN[e.terrain].vehicles).has(map.finish)) errors.push('A vehicle could drive from start to finish');
  if (map.nodes.length < 60) errors.push('Fewer than 60 locations');
  if (map.checkpoints < 18 || map.checkpoints > 24) errors.push('Checkpoint count is not about 20');
  if (map.edges.some((e) => !(e.length > 20))) errors.push('Degenerate road');
  let layersDiverge = 0, layersMerge = 0;
  for (let i = 1; i < map.layers.length; i++) {
    const d = map.layers[i].length - map.layers[i - 1].length;
    if (d > 0) layersDiverge++;
    if (d < 0) layersMerge++;
  }
  return { ok: errors.length === 0, errors, minMountain, minRiver, layersDiverge, layersMerge };
}

/** A road may close only when every racer can still reach the finish on open, visible roads. */
export function canCloseRoad(map: GameMap, closed: ReadonlySet<number>, edge: number): boolean {
  const e = map.edges[edge];
  if (e.crossing || e.hidden || TERRAIN[e.terrain].mode !== 'run') return false;
  const open = (q: MapEdge) => q.id !== edge && !closed.has(q.id) && !q.hidden;
  return reach(map, map.finish, open, true).size === map.nodes.length;
}
