import { affinity, ITEM_LIST, tierWeight, RARITY_ORDER, type Rarity } from '../../data/items';
import { HURDLES, HURDLE_IDS, STASHES, STASH_IDS, type HurdleId, type StashId } from '../../data/roadside';
import { TERRAIN } from '../../data/terrain';
import { poseAt } from '../../map/geometry';
import type { MapEdge } from '../../map/types';
import { Rng, clamp } from '../../rng';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { attrOf, hasPassive } from '../formulas';
import type { Meet, Stash } from './state';

/** Metres beside the road where one can still walk, slower than on it. */
export const VERGE = 4;
export const reachOf = (e: MapEdge): number => e.half - 0.6 + (TERRAIN[e.terrain].mode === 'run' && e.terrain !== 'cave' ? VERGE : 0);

const BY_TIER = Object.fromEntries(RARITY_ORDER.map((t) => [t, ITEM_LIST.filter((i) => i.rarity === t && i.id !== 'token')])) as Record<Rarity, typeof ITEM_LIST>;
export function findOf(rng: Rng, quality: number, e: MapEdge): string {
  const tier = rng.weighted(RARITY_ORDER, (t) => tierWeight(t, clamp(quality, 0, 1)));
  return rng.weighted(BY_TIER[tier], (i) => affinity(i, e.region)).id;
}

/** How good finds on a road are: dangerous, rewarding and hidden roads hold better things. */
export const roadQuality = (e: MapEdge): number => clamp((e.reward - 1) * 0.05 + (e.risk - 1) * 0.03 + (e.hidden ? 0.25 : 0), 0, 0.6);

/** Fill the island with things to find, open and jump over. Every racer sees the same ones, whoever takes them first has them. */
export function populate(sim: RaceSim): void {
  const rng = new Rng(((sim.opts.raceSeed ?? sim.opts.seed) * 31 + sim.opts.seed * 7 + 5) >>> 0), J = sim.journey;
  for (const e of sim.map.edges) {
    const T = TERRAIN[e.terrain], opening = e.from === sim.map.start;
    const clear = (s: number, m: number) => !sim.obByEdge[e.id].some((o) => Math.abs(o.s - s) < m);
    if (T.mode === 'steps') { for (let s = 30; s < e.length - 30; s += rng.range(45, 70)) if (clear(s, 8)) sim.addPickup(e.id, s, rng.range(-3, 3), rng.pick(['water', 'energydrink', 'chocolate', 'fruit', 'staminacandy'])); continue; }
    // Collectibles: something every eight to twenty seconds at running speed.
    const q = roadQuality(e);
    for (let s = rng.range(18, 60) + (opening ? 25 : 0); s < e.length - 12; s += rng.range(50, 125) * (T.mode === 'run' ? 1 : 0.8)) {
      if (!clear(s, 5) || sim.pickByEdge[e.id].some((p) => Math.abs(p.s - s) < 14)) continue;
      // One in four lies off the road, and is worth the detour a little more often.
      const off = T.mode === 'run' && e.terrain !== 'cave' && rng.chance(0.26);
      sim.addPickup(e.id, s, off ? (e.half + rng.range(0.6, 3)) * (rng.chance(0.5) ? 1 : -1) : rng.range(-1, 1) * (e.half - 1), findOf(rng, q + (off ? 0.14 : 0), e));
    }
    if (T.mode !== 'run') continue;
    // Boxes, wrecks, hollow trees.
    for (let s = rng.range(40, 260); s < e.length - 20; s += rng.range(230, 480)) {
      if (!clear(s, 10)) continue;
      const pool = STASH_IDS.filter((id) => STASHES[id].weight > 0 && (!STASHES[id].regions || STASHES[id].regions.includes(e.region)) && !(opening && STASHES[id].lock));
      const id = rng.weighted(pool, (x) => STASHES[x].weight * (x === 'grotto' || x === 'chest' ? 0.7 + e.risk * 0.12 + (e.hidden ? 0.8 : 0) : 1));
      const d = STASHES[id];
      put(sim, { id: sim.id(), type: id, edge: e.id, s, lat: Math.min(e.half + rng.range(d.off[0], d.off[1]), reachOf(e) + 1.6) * (d.hidden[1] ? (rng.chance(0.5) ? 1 : -1) : farSide(rng, e, s)), hidden: d.hidden[1] ? Math.round(rng.range(d.hidden[0], d.hidden[1])) : 0, quality: clamp(d.quality + q * 0.4, 0, 1), open: false, by: -1, owner: -1 });
    }
    // Hurdles: on the busy opening road everybody first finds their feet.
    for (let s = opening ? 150 : rng.range(35, 130); s < e.length - 14; s += rng.range(85, 175)) {
      if (!clear(s, 11) || J.stashByEdge[e.id].some((x) => Math.abs(x.s - s) < 5)) continue;
      const pool = HURDLE_IDS.filter((id) => (!HURDLES[id].regions || HURDLES[id].regions.includes(e.region)) && !(opening && HURDLES[id].full));
      if (!pool.length) continue;
      const id: HurdleId = rng.weighted(pool, (x) => HURDLES[x].weight), d = HURDLES[id];
      const h = { id: sim.id(), type: id, edge: e.id, s, lat: d.full ? 0 : rng.range(-1, 1) * Math.max(0, e.half - d.half - 0.4) };
      J.hurdles.push(h); J.hurdleByEdge[e.id].push(h);
    }
  }
}
/** The side of the road that lies further from the viewer, where no tree can stand in front. Roads that run up and down have two equal sides. */
export const farSide = (rng: Rng, e: MapEdge, s: number): 1 | -1 => { const any = rng.chance(0.5) ? 1 : -1, t = poseAt(e, s).tx; return Math.abs(t) < 0.3 ? any : t > 0 ? -1 : 1; };
export function put(sim: RaceSim, x: Stash): Stash { sim.journey.stashes.push(x); sim.journey.stashByEdge[x.edge].push(x); sim.worldRev++; return x; }
export function addMeet(sim: RaceSim, m: Omit<Meet, 'id' | 'by' | 'done' | 'why'> & { why?: Meet['why'] }): Meet {
  const x: Meet = { why: '', ...m, id: sim.id(), by: -1, done: false };
  sim.journey.meets.push(x);
  const list = sim.journey.meetByEdge.get(m.edge);
  if (list) list.push(x); else sim.journey.meetByEdge.set(m.edge, [x]);
  sim.worldRev++;
  return x;
}
export function dropMeets(sim: RaceSim, gone: (m: Meet) => boolean): void {
  const J = sim.journey, keep = J.meets.filter((m) => !gone(m));
  if (keep.length === J.meets.length) return;
  J.meets = keep;
  J.meetByEdge.clear();
  for (const m of keep) { const l = J.meetByEdge.get(m.edge); if (l) l.push(m); else J.meetByEdge.set(m.edge, [m]); }
  sim.worldRev++;
}
/** A find that is worth a walk, placed for one racer who learned about it. */
export function hide(sim: RaceSim, r: Racer, quality: number, type: StashId = 'mark'): boolean {
  const e = sim.edge(r), s = r.s + sim.rng.range(45, 110);
  if (TERRAIN[e.terrain].mode !== 'run' || s > e.length - 15 || sim.obByEdge[e.id].some((o) => !o.cleared && Math.abs(o.s - s) < 8)) return false;
  const d = STASHES[type];
  const x = put(sim, { id: sim.id(), type, edge: e.id, s, lat: (e.half + sim.rng.range(d.off[0], d.off[1])) * (sim.rng.chance(0.5) ? 1 : -1), hidden: 0, quality, open: false, by: -1, owner: r.id });
  r.j.spots.add(x.id);
  return true;
}

/** Notice hidden things nearby. Sharp eyes help, and a treasure detector finds everything. */
export function lookAround(sim: RaceSim, r: Racer): void {
  const sure = hasPassive(r, 'detect'), eye = attrOf(r, 'intelligence') * 0.45 + attrOf(r, 'survival') * 0.45;
  for (const x of sim.journey.stashByEdge[r.edge]) {
    if (!x.hidden || x.open || r.j.looked.has(x.id) || Math.abs(x.s - r.s) > (sure ? 70 : 42) || (x.owner >= 0 && x.owner !== r.id)) continue;
    if (!sure && x.s - r.s > 32) continue;
    r.j.looked.add(x.id);
    if (sure || eye + sim.rng.range(0, 45) > x.hidden + 14) { r.j.spots.add(x.id); sim.log(r, 'place', `Noticed something: ${STASHES[x.type].name.toLowerCase()}`); }
  }
}
export const visible = (r: Racer, x: Stash): boolean => !x.open && (x.owner < 0 || x.owner === r.id) && (!x.hidden || r.j.spots.has(x.id));
