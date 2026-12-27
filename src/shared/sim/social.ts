import { ITEMS, tierOf } from '../data/items';
import { CHARACTERS } from '../data/characters';
import { VEHICLES } from '../data/vehicles';
import { clamp } from '../rng';
import { addItem, canDrive, consumeItem, dropAt, loseItem, willHelp } from './actions';
import { vehicleValue } from './ai';
import { settleStake, stakeName, startContest } from './combat';
import { attrOf, combatScore, hasTag } from './formulas';
import { join } from './journey/encounters';
import type { RaceSim } from './race';
import type { MemoryEntry, Offer, Racer, Stake } from './types';

/** Both racers think better of each other. */
export function bond(a: Racer, b: Racer, n: number): void {
  a.rel[b.id] = clamp(a.rel[b.id] + n, -100, 100);
  b.rel[a.id] = clamp(b.rel[a.id] + n, -100, 100);
}
/** Word gets around: strangers trust helpful racers and are wary of the others. */
export function esteem(r: Racer, n: number): void { r.rep = clamp(r.rep + n, -100, 100); }
/** `r` remembers something `who` did, and changes their opinion of them. */
export function remember(sim: RaceSim, r: Racer, who: Racer, kind: MemoryEntry['kind'], delta: number): void {
  r.rel[who.id] = clamp(r.rel[who.id] + (kind === 'cooperated' || kind === 'helped' ? delta * 0.4 : delta), -100, 100);
  r.memory.push({ t: sim.t, who: who.id, kind, delta });
  if (r.memory.length > 30) r.memory.shift();
}

function offer(sim: RaceSim, o: Omit<Offer, 'id' | 'until'>, secs: number): Offer {
  const q = { ...o, id: sim.id(), until: sim.t + secs };
  sim.offers.push(q);
  return q;
}
export function stepOffers(sim: RaceSim): void {
  if (!sim.offers.length) return;
  for (const o of [...sim.offers]) {
    const to = sim.racers[o.to];
    const dead = to.finishTime !== null || sim.racers[o.from].finishTime !== null;
    // The AI answers after a moment; humans get the full time. Silence means "fight" to a challenge and "no" to the rest.
    if (!dead && to.ai && sim.t > o.until - 5) { answer(sim, to, o.id, aiAnswer(sim, to, o)); continue; }
    if (dead || sim.t >= o.until) { if (!dead && o.kind === 'challenge') answer(sim, to, o.id, false); else sim.offers = sim.offers.filter((q) => q !== o); }
  }
}

const TRUST: Record<string, number> = { cooperative: 30, survivor: 12, balanced: 12, cautious: 4, intelligent: 10, explorer: 12, gambler: 8, vehicle: 2, athletic: 0, opportunistic: 6, competitive: -14, aggressive: -18 };

function aiAnswer(sim: RaceSim, r: Racer, o: Offer): boolean {
  const from = sim.racers[o.from];
  const like = r.rel[from.id] + from.rep * 0.2 + TRUST[CHARACTERS[r.id].personality] + r.mood * 8;
  if (o.kind === 'ally') return like + attrOf(from, 'negotiation') * 0.15 > 12;
  if (o.kind === 'ride' || o.kind === 'help') return like > 4 || sim.allied(r, from);
  if (o.kind === 'swap') { const mine = sim.vehicle(r.vehicle), theirs = sim.vehicle(from.vehicle); return !!mine && !!theirs && vehicleValue(sim, r, theirs) * (1 + like / 250) > vehicleValue(sim, r, mine) + 2; }
  // For a challenge "accept" means give in without fighting.
  if (o.kind === 'challenge') return combatScore(from) > combatScore(r) * (1.22 + r.mood * 0.12) && r.balance < 101;
  const worth = (x?: { item?: string; money?: number }) => (x?.money ?? 0) + (x?.item ? ITEMS[x.item].price * (needs(r, x.item) ? 1.35 : 0.8) : 0);
  return worth(o.give) * (1 + like / 300 + attrOf(from, 'negotiation') / 500) >= worth(o.want) * 1.05;
}
function needs(r: Racer, item: string): boolean {
  const d = ITEMS[item];
  if (d.restore?.energy && r.energy < 55) return true;
  if (d.restore?.hunger && r.hunger < 40) return true;
  return d.kind === 'equip' && !r.equip[d.slot!];
}

/** Reply to a pending proposal. For a challenge, accepting means yielding the stake. */
export function answer(sim: RaceSim, r: Racer, id: number, yes: boolean): boolean {
  const o = sim.offers.find((q) => q.id === id && q.to === r.id);
  if (!o) return false;
  sim.offers = sim.offers.filter((q) => q !== o);
  const from = sim.racers[o.from];
  if (o.kind === 'challenge') {
    if (from.combat !== null || r.combat !== null || from.finishTime !== null) return true;
    if (yes) {
      settleStake(sim, from, r, o.stake!, true);
      r.protectedUntil = sim.t + 80;
      remember(sim, r, from, 'fought', -14);
      sim.log(r, 'combat', `Gave up ${stakeName(sim, o.stake!)} to ${from.name} and ran on`);
      sim.log(from, 'combat', `${r.name} backed down`);
      sim.news('combat', `${r.name} backs down and leaves ${stakeName(sim, o.stake!)} to ${from.name}.`, r.id);
      if (r.task?.data.k === 'acquire') r.task = null;
    } else {
      if (r.task && r.task.data.k !== 'recover') r.task = null;
      startContest(sim, from, r, o.stake!);
    }
    return true;
  }
  if (!yes) {
    remember(sim, from, r, 'refused', -4);
    sim.log(from, 'coop', `${r.name} said no`);
    return true;
  }
  if (o.kind === 'help') return join(sim, r, from.id);
  if (o.kind === 'ally') return formAlliance(sim, from, r);
  if (o.kind === 'ride') return boardPassenger(sim, from, r);
  if (o.kind === 'swap') return swapVehicles(sim, from, r);
  return settleTrade(sim, from, r, o);
}

// --- Alliances ----------------------------------------------------------------
export const ALLIANCE_MAX = 3;
export function proposeAlliance(sim: RaceSim, r: Racer, target: number): boolean {
  const q = sim.racers[target];
  if (!q || q === r || q.finishTime !== null || sim.allied(r, q) || !sim.isNear(r, q, 40)) return false;
  if (sim.offers.some((o) => o.from === r.id && o.kind === 'ally')) return false;
  offer(sim, { from: r.id, to: q.id, kind: 'ally' }, q.ai ? 5.8 : 12);
  return true;
}
/** An agreement made face to face needs no further question. */
export const befriend = (sim: RaceSim, a: Racer, b: Racer): boolean => !sim.allied(a, b) && formAlliance(sim, a, b);
/** Ask somebody nearby to lend a hand at the roadside. */
export function proposeHelp(sim: RaceSim, r: Racer, q: Racer): void {
  if (!sim.offers.some((o) => o.from === r.id && o.kind === 'help')) offer(sim, { from: r.id, to: q.id, kind: 'help' }, q.ai ? 5.6 : 12);
}
function formAlliance(sim: RaceSim, a: Racer, b: Racer): boolean {
  const g = sim.alliances.find((x) => x.id === a.alliance) ?? sim.alliances.find((x) => x.id === b.alliance);
  if (a.alliance !== null && b.alliance !== null) return false;
  if (g) {
    if (g.members.length >= ALLIANCE_MAX) return false;
    const n = g.members.includes(a.id) ? b : a;
    g.members.push(n.id); n.alliance = g.id;
  } else {
    const ng = { id: sim.id(), members: [a.id, b.id], since: sim.t };
    sim.alliances.push(ng);
    a.alliance = ng.id; b.alliance = ng.id;
  }
  bond(a, b, 14);
  remember(sim, a, b, 'allied', 6); remember(sim, b, a, 'allied', 6);
  // Friends share what they know about the road.
  for (const x of a.known) b.known.add(x); for (const x of b.known) a.known.add(x);
  for (const x of a.scouted) b.scouted.add(x); for (const x of b.scouted) a.scouted.add(x);
  sim.log(a, 'coop', `Formed an alliance with ${b.name}`); sim.log(b, 'coop', `Formed an alliance with ${a.name}`);
  sim.news('coop', `${a.name} and ${b.name} have formed an alliance.`, a.id);
  return true;
}
export function leaveAlliance(sim: RaceSim, r: Racer, quiet = false): boolean {
  const g = sim.alliances.find((x) => x.id === r.alliance);
  r.alliance = null;
  if (!g) return false;
  g.members = g.members.filter((m) => m !== r.id);
  if (!quiet) {
    for (const m of g.members) sim.racers[m].rel[r.id] = clamp(sim.racers[m].rel[r.id] - 6, -100, 100);
    sim.log(r, 'coop', 'Left the alliance');
    sim.news('coop', `${r.name} has left the alliance with ${g.members.map((m) => sim.racers[m].name).join(' and ')}.`, r.id);
  }
  if (g.members.length < 2) { for (const m of g.members) sim.racers[m].alliance = null; sim.alliances = sim.alliances.filter((x) => x !== g); }
  return true;
}

// --- Help, rides, trades --------------------------------------------------------
export function canAid(sim: RaceSim, r: Racer, q: Racer): boolean {
  return q !== r && q.finishTime === null && q.combat === null && (q.energy < 30 || q.task?.data.k === 'recover') && r.energy > 25 && sim.isNear(r, q, 16) && !sim.busy(r);
}
export function giveAid(sim: RaceSim, r: Racer, target: number): boolean {
  const q = sim.racers[target];
  if (!q || !canAid(sim, r, q)) return false;
  const food = r.inv.find((s) => ITEMS[s.item].restore?.energy);
  if (food) consumeItem(r, food.item); else if (!hasTag(r, 'medical')) sim.spend(r, 8);
  sim.startTask(r, 'helping', `Helping ${q.name}`, food ? 3 : 5, { k: 'aid', target: q.id });
  return true;
}

export function canRide(sim: RaceSim, r: Racer, d: Racer): boolean {
  const v = sim.vehicle(d.vehicle);
  if (!v || r === d || r.ride !== null || r.vehicle !== null || r.combat !== null || r.task || d.finishTime !== null || r.ob) return false;
  if (v.passengers.length + 1 >= VEHICLES[v.type].seats) return false;
  if (r.atNode !== null || d.atNode !== null) return r.atNode === d.atNode && r.atNode !== null;
  return r.edge === d.edge && Math.abs(r.s - d.s) < 22;
}
export function askRide(sim: RaceSim, r: Racer, target: number): boolean {
  const d = sim.racers[target];
  if (!d || !canRide(sim, r, d) || sim.offers.some((o) => o.from === r.id && o.kind === 'ride')) return false;
  if (d.ai || sim.allied(r, d)) {
    if (sim.allied(r, d) || willHelp(sim, d, r)) return boardPassenger(sim, r, d);
    remember(sim, r, d, 'refused', -3);
    sim.log(r, 'coop', `${d.name} refused to give a lift`);
    return false;
  }
  offer(sim, { from: r.id, to: d.id, kind: 'ride' }, 8);
  return true;
}
function boardPassenger(sim: RaceSim, r: Racer, d: Racer): boolean {
  if (!canRide(sim, r, d)) return false;
  const v = sim.vehicle(d.vehicle)!;
  v.passengers.push(r.id);
  r.ride = d.id; r.resting = false; r.speed = 0; r.visiting = null;
  r.edge = d.edge; r.s = d.s; r.atNode = d.atNode; r.next = null; r.passed = [...d.passed];
  r.stats.coop++; d.stats.coop++;
  esteem(d, 3);
  bond(r, d, 6); remember(sim, r, d, 'shared', 14);
  sim.worldRev++;
  sim.log(r, 'coop', `Riding with ${d.name}`); sim.log(d, 'coop', `Gave ${r.name} a lift`);
  sim.news('coop', `${d.name} is giving ${r.name} a lift.`, d.id);
  return true;
}
/** Two drivers next to each other can trade places for good: each takes the other's vehicle. */
export function canSwap(sim: RaceSim, r: Racer, q: Racer): boolean {
  const a = sim.vehicle(r.vehicle), b = sim.vehicle(q.vehicle);
  const free = (x: Racer) => x.finishTime === null && !x.task && x.combat === null && !x.ob && !x.visiting;
  return q !== r && !!a && !!b && a.type !== b.type && canDrive(sim, r, b) && canDrive(sim, q, a) && !a.passengers.length && !b.passengers.length && free(r) && free(q) && sim.isNear(r, q, 16);
}
export function proposeSwap(sim: RaceSim, r: Racer, target: number): boolean {
  const q = sim.racers[target];
  if (!q || !canSwap(sim, r, q) || sim.offers.some((o) => o.from === r.id && o.kind === 'swap')) return false;
  offer(sim, { from: r.id, to: q.id, kind: 'swap' }, q.ai ? 5.6 : 12);
  return true;
}
function swapVehicles(sim: RaceSim, r: Racer, q: Racer): boolean {
  if (!canSwap(sim, r, q)) return false;
  const a = sim.vehicle(r.vehicle)!, b = sim.vehicle(q.vehicle)!;
  // Everybody keeps their own things. What the new boot cannot hold is left on the road.
  [a.cargo, b.cargo] = [b.cargo, a.cargo];
  for (const [x, v] of [[r, b], [q, a]] as const) {
    v.driver = x.id; x.vehicle = v.id; x.speed = Math.min(x.speed, 4); x.waitSince = sim.t;
    for (const s of v.cargo.splice(VEHICLES[v.type].storage)) for (let k = 0; k < s.qty; k++) if (!addItem(sim, x, s.item, 1)) dropAt(sim, x, s.item);
    if (!v.usedBy.includes(x.id)) { v.usedBy.push(x.id); x.stats.vehicles++; }
    x.stats.coop++;
  }
  bond(r, q, 5); remember(sim, r, q, 'cooperated', 5); remember(sim, q, r, 'cooperated', 5);
  sim.worldRev++;
  const n = (v: typeof a) => VEHICLES[v.type].name.toLowerCase();
  sim.log(r, 'vehicle', `Swapped the ${n(a)} for ${q.name}'s ${n(b)}`); sim.log(q, 'vehicle', `Swapped the ${n(b)} for ${r.name}'s ${n(a)}`);
  sim.news('vehicle', `${r.name} and ${q.name} swapped vehicles: ${n(b)} for ${n(a)}.`, r.id);
  return true;
}

/** What `r` knows about the road ahead that `q` does not. */
export function tellable(sim: RaceSim, r: Racer, q: Racer): { trails: number[]; obstacles: number[] } {
  const ahead = (e: number) => sim.map.nodes[sim.map.edges[e].from].progress >= sim.map.nodes[sim.edge(q).from].progress - 1e-9;
  return {
    trails: [...r.known].filter((e) => !q.known.has(e) && sim.map.edges[e] && ahead(e)),
    obstacles: r.scouted.size ? sim.obstacles.filter((o) => !o.cleared && r.scouted.has(o.id) && !q.scouted.has(o.id) && !o.seen && ahead(o.edge)).map((o) => o.id) : [],
  };
}
/** Tell somebody nearby about hidden trails and trouble ahead. */
export function guide(sim: RaceSim, r: Racer, target: number): boolean {
  const q = sim.racers[target];
  if (!q || q === r || q.finishTime !== null || r.combat !== null || !sim.isNear(r, q, 30)) return false;
  const n = tellable(sim, r, q), k = n.trails.length * 3 + n.obstacles.length, key = `told:${q.id}`;
  // One good talk now and then, not a running commentary.
  if (!k || sim.t < (r.used[key] ?? 0)) return false;
  r.used[key] = sim.t + 150;
  for (const e of n.trails) q.known.add(e);
  for (const o of n.obstacles) q.scouted.add(o);
  const worth = Math.min(12, 2 + k);
  bond(r, q, worth / 2); remember(sim, q, r, 'shared', worth); esteem(r, 2);
  r.stats.coop++; q.stats.coop++;
  sim.log(r, 'coop', `Told ${q.name} about the road ahead`); sim.log(q, 'coop', `${r.name} described the road ahead`);
  if (n.trails.length) sim.news('coop', `${r.name} showed ${q.name} a hidden trail.`, r.id);
  return true;
}
export function trade(sim: RaceSim, r: Racer, target: number, give?: Offer['give'], want?: Offer['want']): boolean {
  const q = sim.racers[target];
  if (!q || q === r || q.finishTime !== null || !sim.isNear(r, q, 30)) return false;
  const coins = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
  const g = { item: give?.item, money: coins(give?.money) };
  const w = { item: want?.item, money: coins(want?.money) };
  if ((g.item && !r.inv.some((s) => s.item === g.item)) || g.money > r.money) return false;
  if ((w.item && !q.inv.some((s) => s.item === w.item)) || w.money > q.money) return false;
  if (!g.item && !g.money && !w.item && !w.money) return false;
  if (sim.offers.some((o) => o.from === r.id && o.kind === 'trade')) return false;
  offer(sim, { from: r.id, to: q.id, kind: 'trade', give: g, want: w }, q.ai ? 5.6 : 14);
  return true;
}
function settleTrade(sim: RaceSim, a: Racer, b: Racer, o: Offer): boolean {
  const g = o.give ?? {}, w = o.want ?? {};
  // Everything is checked again, inventories may have changed while the offer was open.
  if ((g.item && !a.inv.some((s) => s.item === g.item)) || (g.money ?? 0) > a.money) return false;
  if ((w.item && !b.inv.some((s) => s.item === w.item)) || (w.money ?? 0) > b.money) return false;
  if (g.item) consumeItem(a, g.item);
  if (w.item) consumeItem(b, w.item);
  if (g.item && !addItem(sim, b, g.item, 1)) { addItem(sim, a, g.item, 1); if (w.item) addItem(sim, b, w.item, 1); return false; }
  if (w.item && !addItem(sim, a, w.item, 1)) { addItem(sim, b, w.item, 1); if (g.item) { loseItem(sim, b, g.item); addItem(sim, a, g.item, 1); } return false; }
  a.money += (w.money ?? 0) - (g.money ?? 0);
  b.money += (g.money ?? 0) - (w.money ?? 0);
  const gift = !w.item && !w.money;
  if (gift) esteem(a, 3);
  bond(a, b, gift ? 4 : 5);
  remember(sim, b, a, gift ? 'shared' : 'cooperated', gift ? 16 : 5);
  a.stats.coop++; b.stats.coop++;
  const side = (x: typeof g) => [x.item && ITEMS[x.item].name, x.money ? `${x.money} coins` : ''].filter(Boolean).join(' and ') || 'nothing';
  sim.log(a, 'coop', gift ? `Gave ${side(g)} to ${b.name}` : `Traded ${side(g)} for ${side(w)} with ${b.name}`);
  sim.log(b, 'coop', gift ? `${a.name} gave you ${side(g)}` : `Traded ${side(w)} for ${side(g)} with ${a.name}`);
  sim.news('coop', gift ? `${a.name} shared ${side(g)} with ${b.name}.` : `${a.name} and ${b.name} made a trade.`, a.id);
  return true;
}

// --- Contests -------------------------------------------------------------------
/** What `r` may demand from `q` right now. */
/** What `r` could demand from `q`. A vehicle only counts when `r` can drive it away. */
export function stakesAgainst(sim: RaceSim, r: Racer, q: Racer): Stake[] {
  const out: Stake[] = [];
  const usable = (id: number) => { const v = sim.vehicle(id); return v !== null && canDrive(sim, r, v); };
  const claim = q.task?.data.k === 'acquire' ? q.task.data.veh : null;
  if (claim !== null && usable(claim)) out.push({ k: 'vehicle', id: claim });
  else if (claim === null && q.vehicle !== null && usable(q.vehicle) && (q.speed < 9 || q.atNode !== null)) out.push({ k: 'vehicle', id: q.vehicle });
  const best = q.inv.filter((s) => tierOf(ITEMS[s.item].rarity) >= 2).sort((a, b) => ITEMS[b.item].price - ITEMS[a.item].price)[0];
  if (best) out.push({ k: 'item', item: best.item });
  if (q.money >= 60) out.push({ k: 'money', amount: Math.min(80, Math.round(q.money * 0.35)) });
  return out;
}
export function challengeBlock(sim: RaceSim, r: Racer, q: Racer): string {
  if (q === r || q.finishTime !== null) return 'Not available';
  if (sim.t < r.challengeAt) return `Wait ${Math.ceil(r.challengeAt - sim.t)} s`;
  if (sim.t < q.protectedUntil) return `${q.name} is protected for ${Math.ceil(q.protectedUntil - sim.t)} s`;
  if (q.combat !== null || q.ride !== null || q.ob || q.j.talk || q.j.test || q.task?.data.k === 'recover' || q.task?.data.k === 'stagger') return `${q.name} is busy`;
  if (sim.busy(r) || r.ob || r.energy < 15) return 'You cannot fight now';
  if (!sim.isNear(r, q, 16)) return 'Too far away';
  return '';
}
export function challenge(sim: RaceSim, r: Racer, target: number, stake: Stake): boolean {
  const q = sim.racers[target];
  if (!q || challengeBlock(sim, r, q)) return false;
  const legal = stakesAgainst(sim, r, q).find((s) => s.k === stake.k && (s.k !== 'vehicle' || (stake.k === 'vehicle' && s.id === stake.id)));
  if (!legal) return false;
  if (sim.offers.some((o) => o.kind === 'challenge' && (o.to === q.id || o.from === r.id))) return false;
  r.challengeAt = sim.t + 110;
  esteem(r, -4);
  if (sim.allied(r, q)) {
    remember(sim, q, r, 'betrayed', -60);
    esteem(r, -35);
    for (const m of sim.alliances.find((g) => g.id === r.alliance)?.members ?? []) if (m !== r.id && m !== q.id) remember(sim, sim.racers[m], r, 'betrayed', -30);
    leaveAlliance(sim, r, true);
    sim.news('combat', `${r.name} has betrayed ${q.name}!`, r.id, { big: true });
    sim.log(q, 'combat', `${r.name} betrayed the alliance`);
  }
  offer(sim, { from: r.id, to: q.id, kind: 'challenge', stake: legal }, q.ai ? 5.4 : 10);
  // Both stay put until it is settled.
  r.speed = 0;
  return true;
}
