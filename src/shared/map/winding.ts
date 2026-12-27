import { clamp, type Rng } from '../rng';
import { cumulative, poseAt } from './geometry';
import type { TerrainId } from '../data/terrain';
import type { MapEdge, MapNode } from './types';

/** Metres a road may swing to either side of its original line. */
const SWING = 30;
/** Length of one full bend. */
const BEND = 105;

/** Free space to both sides of a road, so that a winding road never runs into its neighbours. */
function clearance(e: MapEdge, near: MapEdge[], k: number): number[] {
  const out: number[] = [];
  for (let i = 0; i <= k; i++) {
    const p = poseAt(e, (e.length * i) / k);
    let d = Infinity;
    for (const q of near) for (let j = 0; j < q.pts.length; j += 4) d = Math.min(d, (q.pts[j] - p.x) ** 2 + (q.pts[j + 1] - p.y) ** 2);
    out.push(Math.sqrt(d));
  }
  return out;
}

/** Add bends until the road has the wanted length, or as close to it as the space allows. */
function wind(e: MapEdge, want: number, near: MapEdge[]): void {
  const L = e.length, k = Math.max(16, Math.round(L / 6)), bends = Math.max(1, Math.round(L / BEND));
  const room = clearance(e, near, k);
  // Straight for a moment at both ends, so junctions stay easy to read.
  const limit = room.map((d, i) => { const s = (L * i) / k; return Math.min(SWING, d * 0.4) * clamp(Math.min(s, L - s) / 40, 0, 1); });
  const calm = limit.map((_, i) => { let m = Infinity, sum = 0, n = 0; for (let j = Math.max(0, i - 3); j <= Math.min(k, i + 3); j++) { m = Math.min(m, limit[j]); sum += limit[j]; n++; } return Math.min(limit[i], (m + sum / n) / 2); });
  const trace = (f: number): number[] => {
    const pts: number[] = [];
    for (let i = 0; i <= k; i++) {
      const p = poseAt(e, (L * i) / k), off = calm[i] * f * Math.sin((i / k) * bends * Math.PI * 2);
      pts.push(p.x - p.ty * off, p.y + p.tx * off);
    }
    return pts;
  };
  const size = (p: number[]) => cumulative(p)[p.length / 2 - 1];
  let lo = 0, hi = 1;
  if (size(trace(1)) > want) for (let n = 0; n < 9; n++) { const m = (lo + hi) / 2; if (size(trace(m)) < want) lo = m; else hi = m; } else lo = 1;
  const pts = trace(lo);
  e.pts = pts; e.cum = cumulative(pts); e.length = e.cum[e.cum.length - 1];
}

/**
 * Make the ways across the island compete with each other. On a plain grid the middle road is always the shortest,
 * and a choice with one right answer is no choice. Working back from the finish, the locations of each layer get
 * about the same remaining travel time. The short way is the rough way: quick roads get the harder surface of their
 * region and long ways round the faster one, and what is still too quick is given more bends. What is left between
 * the options is small enough for risk, rewards, vehicles and skills to decide.
 */
export function balanceRoads(
  nodes: MapNode[], edges: MapEdge[], rng: Rng, seconds: (e: MapEdge, surface?: TerrainId) => number,
  surfaces: (e: MapEdge) => TerrainId[], pave: (e: MapEdge, surface: TerrainId) => void,
): void {
  const eta = nodes.map(() => Infinity);
  const depth = [...new Set(nodes.map((n) => n.layer))].sort((a, b) => b - a);
  for (const layer of depth) {
    const here = nodes.filter((n) => n.layer === layer);
    const ahead = (n: MapNode) => n.out.map((i) => edges[i]).filter((e) => !e.hidden && nodes[e.to].layer > layer);
    const total = (e: MapEdge) => seconds(e) + eta[e.to];
    const best = (n: MapNode) => (n.out.length ? Math.min(...ahead(n).map(total)) : 0);
    const free = (e: MapEdge) => !e.crossing && nodes[e.from].kind !== 'start' && !['climb', 'river', 'steps'].includes(e.terrain);
    const all = here.flatMap(ahead).filter(free);
    if (all.length > 1) {
      const t = all.map(total), mid = (Math.min(...t) + Math.max(...t)) / 2;
      for (const e of all) {
        if (e.route && nodes[e.from].kind === 'junction') continue;
        const miss = (s: TerrainId) => Math.abs(seconds(e, s) + eta[e.to] - mid);
        const pick = surfaces(e).reduce((a, b) => (miss(b) < miss(a) - 1e-9 ? b : a), e.terrain);
        if (miss(pick) < miss(e.terrain) - 3) pave(e, pick);
      }
    }
    const level = Math.max(...here.map(best));
    for (const n of here) for (const e of ahead(n)) {
      // Where the island narrows to one location, its own roads are measured against each other instead.
      const goal = Math.max(level, here.length === 1 ? Math.max(...ahead(n).map(total)) : 0);
      // Crossings and the opening road have a fixed length. A little inequality is what makes a road worth finding.
      const gap = goal - total(e) - rng.range(0, 8);
      if (gap < 2 || !free(e)) continue;
      const near = edges.filter((q) => q !== e && Math.abs(nodes[q.from].layer - layer) <= 1);
      wind(e, e.length * (1 + gap / seconds(e)), near);
    }
    for (const n of here) eta[n.id] = best(n);
  }
}
