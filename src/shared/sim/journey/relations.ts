import { tierName, type TraitId } from '../../data/journey';
import { NPCS, type NpcId } from '../../data/npcs';
import { clamp } from '../../rng';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import type { Known } from './state';

/** People remember. Every racer has their own standing with everybody they have met, and a character of their own. */

export const personOf = (r: Racer, npc: NpcId, face: number): Known | undefined => r.j.people.find((p) => p.npc === npc && p.face === face);
export const standing = (r: Racer, npc: NpcId | undefined, face: number): number => (npc ? personOf(r, npc, face)?.rel ?? 0 : 0);
export function meetPerson(sim: RaceSim, r: Racer, npc: NpcId, face: number): Known {
  let p = personOf(r, npc, face);
  // Strangers have heard of kind and of rude racers before they ever meet them.
  if (!p) { p = { npc, face, rel: Math.round(clamp(r.rep * 0.12, -12, 12)), met: sim.t }; r.j.people.push(p); }
  return p;
}
export function feel(sim: RaceSim, r: Racer, npc: NpcId, face: number, n: number): string {
  const p = meetPerson(sim, r, npc, face), before = tierName(p.rel);
  p.rel = clamp(p.rel + n, -100, 100);
  const now = tierName(p.rel);
  if (now !== before) sim.log(r, 'coop', `${NPCS[npc].names[face]} is now ${now.toLowerCase()} toward you`);
  return `${NPCS[npc].names[face]} ${n > 0 ? '+' : ''}${n}`;
}
/** The face of a role this racer already knows, so that the same person comes back. */
export const knownFace = (r: Racer, npc: NpcId): number | null => r.j.people.findLast((p) => p.npc === npc)?.face ?? null;
/** A face the racer has not met in this role yet, if there is one left. */
export function newFace(sim: RaceSim, r: Racer, npc: NpcId): number {
  const free = [0, 1, 2].filter((f) => !personOf(r, npc, f));
  return free.length ? sim.rng.pick(free) : sim.rng.int(0, 2);
}

export function trait(r: Racer, t: TraitId, n: number): void { r.j.traits[t] = clamp(r.j.traits[t] + n, -100, 100); }

/** Reputation moves shop prices by up to a tenth in either direction. */
export const repPrice = (r: Racer): number => 1 - clamp(r.rep + r.j.traits.honesty * 0.4, -100, 100) * 0.001;
/** What a good name adds to the quality of finds and gifts. */
export const goodwill = (r: Racer): number => clamp(r.rep / 900 + r.j.quests.filter((q) => q.state === 'done').length * 0.012, -0.08, 0.16);
/** Somebody who would drop everything to help this racer up again. */
export const guardian = (r: Racer): Known | undefined => r.j.people.find((p) => p.rel >= 60);
