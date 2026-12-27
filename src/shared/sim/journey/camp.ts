import { STASHES } from '../../data/roadside';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { put } from './spawn';

/** Whoever drives off a crew finds what they left behind. It lies there for everybody. */
export function campHere(sim: RaceSim, r: Racer): void {
  if (!sim.journey.on || r.atNode !== null) return;
  const e = sim.edge(r), s = r.s + 14;
  if (s > e.length - 6) return;
  put(sim, { id: sim.id(), type: 'camp', edge: e.id, s, lat: (e.half + 1) * (sim.rng.chance(0.5) ? 1 : -1), hidden: 0, quality: STASHES.camp.quality, open: false, by: -1, owner: -1 });
}
