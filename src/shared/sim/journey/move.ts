import { HURDLES, STASHES } from '../../data/roadside';
import { ITEMS } from '../../data/items';
import { TERRAIN } from '../../data/terrain';
import { VEHICLES } from '../../data/vehicles';
import { clamp } from '../../rng';
import { addItem, giveLoot, takeOne } from '../actions';
import { addOf, attrOf, hasTag, itemBonus } from '../formulas';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { plays, rollTest, startTest } from './challenge';
import { goodwill } from './relations';
import { visible } from './spawn';
import { foundItem } from './chronicle';
import type { Hurdle, Stash } from './state';

/** Seconds in the air, and until the next jump. */
export const AIR = 0.72, LAND = 0.3;

/** Metres per second a climber gains for a moment by reaching for a hold further up, how long that lasts, and what it costs. */
export const REACH = 1.7, REACH_TIME = 0.35, REACH_WIND = 9;
/** The next handhold: faster than climbing hand over hand, as long as there is breath for it. */
function reach(sim: RaceSim, r: Racer): boolean {
  if (r.wind < REACH_WIND + 3) return false;
  r.resting = false;
  r.body.reachUntil = sim.t + REACH_TIME; r.j.jumpAt = sim.t + 1.25;
  if (!r.mods.some((m) => m.key === 'tireless')) r.wind -= REACH_WIND;
  sim.practise(r, 'climbing', 0.012);
  return true;
}
/** Handbrake and steering wheel together throw a vehicle to the side, which is how a driver gets past something in the road. */
export function swerve(sim: RaceSim, r: Racer): void {
  const v = sim.vehicle(r.vehicle), x = sim.stickOf(r).x;
  if (!v || VEHICLES[v.type].kind !== 'motor' || v.fault || Math.abs(x) < 0.3 || r.speed < 4 || sim.t < r.j.jumpAt) return;
  r.body.vl += Math.sign(x) * 4.5; r.speed = Math.hypot(r.body.vs, r.body.vl); r.j.jumpAt = sim.t + 1.2;
}

/** Space: over something, or to the side. Climbers reach for the next hold. Engines have a handbrake instead. */
export function jump(sim: RaceSim, r: Racer, side: number): boolean {
  if (r.task || r.combat !== null || r.ride !== null || r.ob || r.visiting || r.atNode !== null || r.j.talk || sim.t < r.j.jumpAt) return false;
  const v = sim.vehicle(r.vehicle), T = TERRAIN[sim.edge(r).terrain], s = Math.sign(side);
  if (T.mode === 'climb') return reach(sim, r);
  if (T.mode === 'swim' || (v?.fault ?? null) !== null || (v && VEHICLES[v.type].kind === 'motor')) return false;
  r.resting = false;
  r.j.air = { from: sim.t, until: sim.t + AIR + addOf(r, 'jump') * 0.4, side: s, ok: true };
  r.j.jumpAt = r.j.air.until + LAND;
  if (!r.mods.some((m) => m.key === 'tireless')) r.wind = Math.max(0, r.wind - 5);
  sim.practise(r, 'agility', 0.012);
  return true;
}
export const airborne = (sim: RaceSim, r: Racer): boolean => r.j.air !== null && sim.t < r.j.air.until;

/** Things on the road between two points: cleared, dodged, or run into. */
export function crossHurdles(sim: RaceSim, r: Racer, a: number, b: number): void {
  for (const h of sim.journey.hurdleByEdge[r.edge]) {
    if (h.s <= a || h.s > b || r.j.hits.has(h.id)) continue;
    r.j.hits.add(h.id);
    const d = HURDLES[h.type], v = sim.vehicle(r.vehicle);
    if (Math.abs(r.lat - h.lat) > d.half + 0.45) continue;
    const air = r.j.air;
    if (air && sim.t < air.until && d.jump) {
      // The best moment is the middle of the jump.
      const off = Math.abs(sim.t - (air.from + air.until) / 2) / ((air.until - air.from) / 2);
      if (off < 0.45) { sim.gainXp(r, 3); r.wind = Math.min(100, r.wind + 9); r.stats.dodges++; }
      else if (off > 0.86) { r.speed *= 0.75; }
      continue;
    }
    r.stats.stumbles++;
    if (v && VEHICLES[v.type].kind === 'motor') {
      if (h.type === 'banana' || h.type === 'cone' || h.type === 'puddle') continue;
      v.dur = Math.max(1, v.dur - (d.full ? 7 : 3.5)); r.speed *= 0.45;
      continue;
    }
    const soft = r.inv.some((s) => s.item === 'recoverykit') ? 0.6 : 1;
    r.speed *= d.slow;
    sim.addMod(r, 'mul:all', d.slow, d.secs * soft * (1.2 - attrOf(r, 'agility') * 0.004), d.hurt, false);
    if (!r.ai) sim.log(r, 'obstacle', d.hurt);
  }
}
/** The next hurdle in the way, within `m` metres. */
export function hurdleAhead(sim: RaceSim, r: Racer, m: number): Hurdle | null {
  let best: Hurdle | null = null;
  for (const h of sim.journey.hurdleByEdge[r.edge]) if (h.s > r.s + 0.2 && h.s < r.s + m && !r.j.hits.has(h.id) && (!best || h.s < best.s)) best = h;
  return best;
}
/** Racers who are not steered by hand look after their own feet: they jump, and sometimes too late. */
export function mindFeet(sim: RaceSim, r: Racer): void {
  // Climbers with breath to spare reach out as well.
  if (r.ai && r.wind > 62 && r.energy > 40 && r.speed > 0.4 && sim.t >= r.j.jumpAt && r.vehicle === null && TERRAIN[sim.edge(r).terrain].mode === 'climb') { sim.command(r.id, { t: 'jump', side: 0 }); return; }
  if (plays(r) || r.speed < 1.5 || airborne(sim, r)) return;
  const h = hurdleAhead(sim, r, r.speed * 0.34 + 0.5);
  if (!h || r.j.looked.has(h.id) || Math.abs(r.lat - h.lat) > HURDLES[h.type].half + 0.45) return;
  r.j.looked.add(h.id);
  if (sim.rng.next() < clamp(0.42 + attrOf(r, 'agility') * 0.0058 + addOf(r, 'jump') * 0.4, 0.3, 0.97)) sim.command(r.id, { t: 'jump', side: 0 });
}

// --- Boxes, chests and hollow trees ---------------------------------------------------
export function stashNear(sim: RaceSim, r: Racer): Stash | null {
  if (r.atNode !== null) return null;
  let best: Stash | null = null;
  for (const x of sim.journey.stashByEdge[r.edge]) if (visible(r, x) && Math.abs(x.s - r.s) < 6 && Math.abs(x.lat - r.lat) < 4 && (!best || Math.abs(x.s - r.s) < Math.abs(best.s - r.s))) best = x;
  return best;
}
export function search(sim: RaceSim, r: Racer, id: number): boolean {
  const x = sim.journey.stashes.find((q) => q.id === id);
  if (!x || r.task || r.j.test || r.j.talk || sim.busy(r) || r.ob || r.visiting || x.edge !== r.edge || !visible(r, x) || Math.abs(x.s - r.s) > 7 || Math.abs(x.lat - r.lat) > 4.5) return false;
  const v = sim.vehicle(r.vehicle);
  if (v && VEHICLES[v.type].kind === 'motor' && r.speed > 14) return false;
  const d = STASHES[x.type];
  r.speed = 0; r.resting = false; r.j.plan = null;
  if (d.lock) {
    // The right tool makes a lock a formality.
    if (itemBonus(r, 'key').bonus >= 60) sim.startTask(r, 'searching', d.verb, 1, { k: 'stash', id });
    else if (plays(r)) { const t = startTest(sim, r, 'lock', 'stash', String(id)); if (hasTag(r, 'key')) t.window *= 1.5; }
    else sim.startTask(r, 'puzzle', 'Picking the lock', 4.6, { k: 'stash', id });
    return true;
  }
  sim.startTask(r, 'searching', d.verb, d.secs * (1.5 - attrOf(r, 'survival') * 0.01), { k: 'stash', id });
  return true;
}
/** The lock gave way, or did not. */
export function lockDone(sim: RaceSim, r: Racer, id: number, q: number): void {
  if (q >= 0.5) { openStash(sim, r, id); sim.practise(r, 'mechanical', 0.6); return; }
  sim.log(r, 'place', 'The lock holds');
  r.j.result = { t: sim.t, title: STASHES.chest.name, text: 'Click, click, clunk. The lock holds. You can try again.', ok: false, gains: [] };
}
export function openStash(sim: RaceSim, r: Racer, id: number): void {
  const x = sim.journey.stashes.find((q) => q.id === id);
  if (!x) return;
  const d = STASHES[x.type];
  if (x.open) { sim.log(r, 'place', `${x.by >= 0 ? sim.racers[x.by].name : 'Somebody'} was faster`); return; }
  // The AI and players who prefer decisions pick the lock with their skill.
  if (d.lock && r.task === null && !plays(r) && itemBonus(r, 'key').bonus < 60 && rollTest(sim, r, 'lock') + (hasTag(r, 'key') ? 0.25 : 0) < 0.5) { sim.log(r, 'place', 'The lock holds'); r.j.looked.add(-x.id); return; }
  x.open = true; x.by = r.id; sim.worldRev++;
  const got: string[] = [], n = sim.rng.int(d.count[0], d.count[1]);
  for (let i = 0; i < n; i++) {
    if (!d.lock && x.owner < 0 && sim.rng.chance(0.14)) continue;
    got.push(giveLoot(sim, r, x.quality + goodwill(r), d.name.toLowerCase()).name);
  }
  if (d.lock || x.owner >= 0 || sim.rng.chance(0.25)) { const m = sim.rng.int(12, 40); r.money += m; r.stats.moneyEarned += m; got.push(`${m} coins`); }
  sim.gainXp(r, d.lock ? 14 : 7);
  if (x.type === 'grotto') sim.news('discovery', `${r.name} has found a secret grotto.`, r.id);
  else if (d.lock) sim.news('item', got.some((g) => g === ITEMS.rubberduck.name) ? `${r.name} opened a treasure chest containing a rubber duck.` : `${r.name} has opened a treasure chest.`, r.id);
  else if (x.type === 'drop') sim.news('discovery', `${r.name} was the first to reach the parachute crate.`, r.id);
  else if (x.owner >= 0) sim.news('discovery', `${r.name} dug up a hidden treasure.`, r.id);
  r.j.result = { t: sim.t, title: d.name, text: got.length ? '' : d.empty, ok: got.length > 0, gains: got };
}

/** Put something down and take what lies here instead. */
export function exchange(sim: RaceSim, r: Racer, id: number, slot: number): boolean {
  const p = sim.pickByEdge[r.edge].find((q) => q.id === id), s = r.inv[slot];
  if (!p || p.taken || !s || r.task || r.combat !== null || Math.abs(p.s - r.s) > 5 || Math.abs(p.lat - r.lat) > 4) return false;
  const old = s.item;
  takeOne(r, slot);
  if (!addItem(sim, r, p.item, 1)) { addItem(sim, r, old, 1); return false; }
  p.taken = true;
  sim.addPickup(r.edge, clamp(r.s - 2, 1, sim.edge(r).length - 1), r.lat, old, true);
  sim.log(r, 'item', `Exchanged ${ITEMS[old].name} for ${ITEMS[p.item].name}`);
  return true;
}
export function noteItem(sim: RaceSim, r: Racer, item: string): void { foundItem(sim, r, item); r.j.recent.push({ item, t: sim.t }); if (r.j.recent.length > 6) r.j.recent.shift(); }
