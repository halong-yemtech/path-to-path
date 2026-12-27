import { RaceSim } from '../src/shared/sim/race';
import type { MapEdge } from '../src/shared/map/types';
import type { Racer } from '../src/shared/sim/types';
import { generateMap } from '../src/shared/map/generate';

const cache = new Map<number, ReturnType<typeof generateMap>>();
export const mapOf = (seed: number) => { let m = cache.get(seed); if (!m) { m = generateMap(seed); cache.set(seed, m); } return m; };

/** A running race where every racer waits for commands, so a test controls exactly what happens. */
export function quietRace(seed = 11, raceSeed = 1): RaceSim {
  const sim = new RaceSim({ seed, raceSeed, map: mapOf(seed), countdown: 0, journey: false, humans: Array.from({ length: 15 }, (_, i) => ({ racer: i })) });
  sim.nextEvent = Infinity;
  sim.weather = { id: 'clear', until: Infinity, intensity: 1 };
  for (const r of sim.racers) { r.encounterAt = Infinity; r.protectedUntil = 0; r.challengeAt = 0; }
  sim.step(0.05);
  return sim;
}
/** Put a racer somewhere on the map. */
export function place(r: Racer, edge: number, s: number): void { r.edge = edge; r.s = s; r.atNode = null; r.next = null; r.passed = []; r.ob = null; r.task = null; r.speed = 0; r.lat = 0; }
export function findEdge(sim: RaceSim, ok: (e: MapEdge) => boolean): MapEdge {
  const e = sim.map.edges.find(ok);
  if (!e) throw new Error('No matching road');
  return e;
}
export function run(sim: RaceSim, seconds: number, dt = 0.05): void { for (let t = 0; t < seconds; t += dt) sim.step(dt); }
/** Remove every obstacle and pickup from one road. */
export function clean(sim: RaceSim, edge: number): void { for (const o of sim.obByEdge[edge]) o.cleared = true; for (const p of sim.pickByEdge[edge]) p.taken = true; }
