import { ATTRS, type Attr } from '../../data/attributes';
import type { ItemDef } from '../../data/items';
import { TERRAIN } from '../../data/terrain';
import { VEHICLES } from '../../data/vehicles';
import { consumeItem, giveLoot } from '../actions';
import { quitFight } from '../combat';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { nextTrail, rideHome, skipAhead } from './rewards';

/** What the unusual items do. Everything a hook changes is part of the same race state as everything else. */

/** Why an item cannot be used right now, or an empty string. */
export function useBlock(sim: RaceSim, r: Racer, d: ItemDef): string {
  const j = r.j, a = j.amp;
  if (d.auto) return 'Works by itself';
  if (d.boost && (j.boosts[d.boost] ?? 0) > sim.t) return 'Another boost of this kind is still working';
  if (d.id === 'rocketboots' && (r.energy < 20 || r.vehicle !== null)) return r.vehicle !== null ? 'Only on foot' : 'Needs at least 20 energy';
  switch (d.hook) {
    case 'boost': return a.boost ? 'Your next ability is already boosted' : '';
    case 'long': return a.long ? 'Your next ability is already extended' : '';
    case 'twice': return a.twice || a.again ? 'Your ability is already doubled' : r.abilityUses === 0 ? 'No ability uses left' : '';
    case 'evolve': return a.evolved > sim.t ? 'Your ability has already evolved' : '';
    case 'cooldown': return r.abilityAt <= sim.t ? 'Your ability is ready' : '';
    case 'fragment': return a.awake ? 'Your ability is already awakened' : count(r, 'fragment') < 3 ? `Needs three fragments, you have ${count(r, 'fragment')}` : '';
    case 'hourglass': return a.quick && r.abilityAt <= sim.t && r.coopAt <= sim.t ? 'Both abilities are ready' : '';
    case 'gold': return j.gold ? 'Works once per race' : '';
    case 'pack': return j.packs >= 2 ? 'Your pack cannot grow any further' : '';
    case 'clover': return j.clover ? 'One clover is already at work' : '';
    case 'teleport': {
      const m = TERRAIN[sim.edge(r).terrain].mode;
      return r.atNode !== null || r.ob || r.ride !== null || r.combat !== null || r.task || j.talk ? 'Not here' : m === 'swim' || m === 'climb' ? 'Not in water or on a rock face' : reach(sim, r) < 6 ? 'There is no room ahead' : '';
    }
    case 'rental': return r.vehicle !== null || r.ride !== null ? 'Only on foot' : !TERRAIN[sim.edge(r).terrain].vehicles || r.atNode !== null ? 'Vehicles cannot drive here' : '';
    case 'smoke': return r.combat === null && r.protectedUntil > sim.t + 30 ? 'You are already protected' : '';
    case 'whistle': return rivals(sim, r).length ? '' : 'No rival is close enough';
    case 'tire': return sim.vehicle(r.vehicle)?.fault === 'flat' ? '' : 'Only for a flat tire';
    case 'xp': case 'capsule': return '';
    default: return '';
  }
}
export const count = (r: Racer, id: string): number => r.inv.reduce((n, s) => n + (s.item === id ? s.qty : 0), 0);
const rivals = (sim: RaceSim, r: Racer): Racer[] => sim.racers.filter((q) => q !== r && q.finishTime === null && !sim.allied(q, r) && q.edge === r.edge && Math.abs(q.s - r.s) < 25);
/** How far a crystal could take somebody: up to 45 metres, never past an obstacle, a junction or a person waiting for them. */
export function reach(sim: RaceSim, r: Racer): number {
  const o = sim.obByEdge[r.edge].find((q) => !q.cleared && q.s > r.s && !r.passed.includes(q.id));
  return Math.min(45, sim.edge(r).length - r.s - 3, o ? o.s - r.s - 2 : Infinity);
}

/** Carry out the special part of an item. The caller has checked `useBlock` and removes the item. */
export function runHook(sim: RaceSim, r: Racer, d: ItemDef, arg?: string): boolean {
  const j = r.j, a = j.amp, say = (t: string) => sim.log(r, 'item', t);
  switch (d.hook) {
    case 'boost': a.boost = true; say('The next ability will be 30% stronger'); break;
    case 'long': a.long = true; say('The next ability will last 50% longer'); break;
    case 'twice': a.twice = true; say('The next ability can be used twice'); break;
    case 'evolve': a.evolved = sim.t + 120; r.mods = r.mods.filter((m) => m.good); say('The ability has evolved for 120 seconds'); sim.news('attr', `${r.name}'s ability has evolved.`, r.id); break;
    case 'cooldown': r.abilityAt = sim.t + (r.abilityAt - sim.t) / 2; say('Ability cooldown halved'); break;
    // Two more are taken here, the third by the caller.
    case 'fragment': consumeItem(r, 'fragment'); consumeItem(r, 'fragment'); a.awake = true; say('Three fragments become one: the ability has awakened'); sim.news('attr', `${r.name} has awakened their ability.`, r.id, { big: true }); break;
    case 'hourglass': r.abilityAt = Math.min(r.abilityAt, sim.t); r.coopAt = Math.min(r.coopAt, sim.t); a.quick = true; say('Time runs a little differently now'); sim.news('attr', `${r.name} turned the Hourglass of Valdoria.`, r.id, { big: true }); break;
    case 'xp': sim.gainXp(r, 80); say('+80 experience'); break;
    case 'mastery': sim.improve(r, ATTRS.includes(arg as Attr) ? (arg as Attr) : 'speed', 5, d.name.toLowerCase()); break;
    case 'clover': j.clover = true; say('Luck is on your side for the next roll'); break;
    case 'gold': j.gold = true; sim.improve(r, 'speed', 8, d.name.toLowerCase()); break;
    case 'teleport': { const n = skipAhead(sim, r, reach(sim, r)); r.j.hits.clear(); say(`Moved ${Math.round(n)} m ahead in a flash`); break; }
    case 'trails': nextTrail(sim, r); break;
    case 'star': {
      for (const e of sim.map.edges) if (e.hidden) r.known.add(e.id);
      sim.improve(r, 'luck', 6, d.name.toLowerCase()); sim.improve(r, 'intelligence', 6, d.name.toLowerCase());
      sim.news('discovery', `${r.name} now knows every hidden trail on the island.`, r.id, { big: true });
      break;
    }
    case 'rental': {
      const T = sim.edge(r).terrain, soft = (t: keyof typeof VEHICLES) => (VEHICLES[t].terrain[T] ?? 0);
      const list = (['motorcycle', 'scooter', 'ebike', 'mountainbike', 'quad', 'offroad'] as const).filter((t) => soft(t) > 0.45);
      rideHome(sim, r, list.length ? [...list] : ['quad', 'offroad'], { face: 0, peer: null, title: 'Vehicle rental' });
      break;
    }
    case 'pack': j.packs++; say('One more pack slot'); break;
    case 'whistle': for (const q of rivals(sim, r)) { sim.addMod(q, 'mul:all', 0.8, 6, 'Confused by a whistle', false); q.rel[r.id] = Math.max(-100, q.rel[r.id] - 4); } say('Everybody looks around'); break;
    case 'smoke': if (r.combat !== null) quitFight(sim, r); r.protectedUntil = Math.max(r.protectedUntil, sim.t + 60); say('Gone in a cloud of smoke'); break;
    case 'tire': { const v = sim.vehicle(r.vehicle); if (!v) return false; v.fault = null; r.stats.repairs++; sim.worldRev++; sim.log(r, 'vehicle', 'Changed the tire'); break; }
    case 'capsule': capsule(sim, r); break;
    default:
  }
  if (d.boost) j.boosts[d.boost] = sim.t + Math.max(...(d.effects ?? []).map((e) => e.dur), 0);
  return true;
}

function capsule(sim: RaceSim, r: Racer): void {
  const luck = (sim.luck(r) - 50) / 100 + (r.j.clover ? 0.4 : 0);
  r.j.clover = false;
  const x = sim.rng.weighted<[string, number, () => void]>([
    ['Wings, more or less: +20% speed', 3 + luck * 2, () => sim.addMod(r, 'mul:run', 1.2, 20, 'Mystery capsule', true)],
    ['Wide awake: +35 energy', 3 + luck * 2, () => sim.restore(r, { energy: 35, wind: 60 })],
    ['Everything seems easy: +12 on every challenge', 2 + luck * 2, () => sim.addMod(r, 'check', 12, 120, 'Mystery capsule', true)],
    ['There was something inside', 1.5 + luck * 2, () => { giveLoot(sim, r, 0.6, 'mystery capsule'); }],
    ['Your ability tingles and is ready', 1.5 + luck, () => { r.abilityAt = Math.min(r.abilityAt, sim.t); }],
    ['Hiccups: -12% speed', 2.4 - luck * 2, () => sim.addMod(r, 'mul:all', 0.88, 20, 'Hiccups', false)],
    ['Suddenly very sleepy: -12 energy', 2 - luck * 2, () => sim.spend(r, 12)],
    ['Two left hands: -12 agility', 1.6 - luck, () => sim.addMod(r, 'attr:agility', -12, 40, 'Two left hands', false)],
  ], (q) => Math.max(0.2, q[1]));
  x[2]();
  sim.log(r, 'item', `Mystery capsule. ${x[0]}`);
}

/** Things that help by themselves the moment they are needed. */
export function stepAuto(sim: RaceSim, r: Racer): void {
  if (r.energy < 12 && r.energy > 0 && r.combat === null && consumeItem(r, 'emergencyfood')) { sim.restore(r, { energy: 25, hunger: 25 }); sim.log(r, 'item', 'Ate the emergency food just in time'); }
}
/** Rise again instead of collapsing. */
export function rise(sim: RaceSim, r: Racer): boolean {
  if (!consumeItem(r, 'phoenix')) return false;
  r.energy = 100; r.wind = 100; r.fatigue = Math.min(r.fatigue, 30);
  sim.addMod(r, 'mul:all', 1.2, 30, 'Phoenix feather', true);
  sim.log(r, 'item', 'The phoenix feather burns bright: full energy');
  sim.news('item', `${r.name} rises from exhaustion with a phoenix feather!`, r.id, { big: true });
  return true;
}
