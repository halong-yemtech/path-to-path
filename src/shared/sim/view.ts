import { ATTRS } from '../data/attributes';
import { BUILDINGS } from '../data/buildings';
import { OBSTACLES } from '../data/obstacles';
import { VEHICLES, type FaultId, type VehicleId } from '../data/vehicles';
import type { EquipSlot } from '../data/items';
import { worldPos } from '../map/geometry';
import { actionState, breakdownRisk, buildingAt, canTake, obstacleOptions, priceMul, repairOdds, sellPrice, vehiclePrice, type OptionView } from './actions';
import { estimateRoute } from './ai';
import { foeSide } from './combat';
import { addOf, carryLimit, combatScore, packWeight, slotCount, type SpeedParts } from './formulas';
import { chronicle, type Tale } from './journey/chronicle';
import { hurdleViews, directorView, type DirectorView, journeyDetail, journeySelf, meetViews, stashViews, type HurdleView, type JourneyDetail, type JourneySelf, type MeetView, type StashView } from './journey/view';
import { halted, running } from './journey';
import { plays } from './journey/challenge';
import { backing, wrap, type Drive, type Motion } from './motion';
import type { RaceSim } from './race';
import type { WorldPatch } from './worldsync';
import { canAid, canRide, canSwap, challengeBlock, stakesAgainst, tellable } from './social';
import type { ActivityId, CombatAction, Decision, FeedEvent, LogEntry, MemoryEntry, Offer, Phase, Racer, Stack, Stake, Stats, Strategy, Weather } from './types';

export const ACTS: ActivityId[] = ['ready', 'running', 'walking', 'sprinting', 'cycling', 'driving', 'riding', 'swimming', 'climbing', 'stairs', 'resting', 'recovering', 'staggered', 'fighting', 'eating', 'sleeping', 'shopping', 'training', 'repairing', 'puzzle', 'clearing', 'negotiating', 'exploring', 'sheltering', 'crossing', 'choosing', 'healing', 'researching', 'helping', 'boarding', 'stranded', 'fishing', 'finished', 'jumping', 'talking', 'dancing', 'searching'];

/** Fast-changing numbers for one racer, sent many times per second. */
export type FastRow = [x: number, y: number, tx: number, ty: number, speed: number, edge: number, s: number, act: number, energy: number, wind: number, balance: number, rank: number, progress: number, remaining: number, taskPct: number, /** Radians from the direction of the road the body looks to, to the right positive. */ face: number, /** 1 while walking backwards. */ back: number];

export interface VehicleView {
  id: number; type: VehicleId; dur: number; maxDur: number; fuel: number; fault: FaultId | null; tune: number; tires: boolean;
  risk: number; passengers: number[]; topSpeed: number; cargo: Stack[]; storage: number;
}
/** What one racer thinks of another, and the last thing that shaped it. */
export interface Tie { id: number; rel: number; last: MemoryEntry['kind'] | null }
export interface RacerDetail {
  id: number; name: string; human: boolean; ai: boolean; connected: boolean;
  level: number; xp: number; points: number; money: number; hunger: number; hydration: number; fatigue: number; morale: number;
  label: string; checkpoint: number; distance: number; pace: number; resting: boolean; sprint: boolean; autoMove: boolean;
  base: number[]; temp: number[];
  mods: { label: string; good: boolean; left: number; key: string; value: number }[];
  inv: Stack[]; equip: Partial<Record<EquipSlot, Stack>>; slots: number; weight: number; carry: number; cds: Record<string, number>;
  vehicle: VehicleView | null; ride: number | null;
  allies: number[]; next: number | null; atNode: number | null; route: string;
  ability: { left: number; uses: number }; coop: { left: number };
  protected: number; finish: number | null; crossings: { mountain: number; river: number };
  stats: Stats; log: LogEntry[]; splits: number[]; combatScore: number;
  /** Standing with everybody on the island, -100 to 100. */
  rep: number; strategy: Strategy; ties: Tie[];
  /** People, stories, finds and abilities of the journey. */
  j: JourneyDetail;
  decisions?: Decision[];
  director?: DirectorView;
}
export interface CombatView {
  id: number; kind: string; x: number; y: number; a: number[]; b: number[];
  npc: { name: string; balance: number; count: number } | null; t: number; next: number; log: string[]; last: Record<string, string>; stake: Stake;
}
export interface WorldView {
  rev: number;
  obs: { id: number; edge: number; s: number; type: string; cleared: boolean; by: number; seen: boolean; diff: number; dyn: boolean }[];
  picks: { id: number; edge: number; s: number; lat: number; item: string; drop: boolean }[];
  vehs: { id: number; type: VehicleId; node: number; edge: number; s: number; lat: number; fault: FaultId | null; price: number; dur: number }[];
  closed: { edge: number; until: number; why: string }[];
  trails: { edge: number; until: number }[];
  meets: MeetView[]; stashes: StashView[]; hurdles: HurdleView[];
  fuelShortage: number;
}

export interface RouteView {
  edge: number; name: string; to: string; length: number; terrain: string; region: string; risk: number; reward: number; seconds: number; hidden: boolean;
  letter: string | null; known: string[]; racers: number; angle: number; losesVehicle: boolean; services: string[]; best: boolean;
}
export interface NearView { id: number; dist: number; aid: boolean; ride: boolean; block: string; stakes: Stake[]; allied: boolean; rel: number; assist: boolean; canAlly: boolean; swap: boolean; /** Hidden trails and obstacles you know of and they do not. */ tell: number }
export interface SelfView {
  id: number;
  junction: null | {
    node: number; name: string; dist: number; here: boolean; chosen: number | null; waited: number; routes: RouteView[]; closed: string[];
    buildings: { id: number; type: string; name: string; planned: boolean }[];
  };
  vehicles: { id: number; type: VehicleId; fault: FaultId | null; dur: number; fuel: number }[];
  obstacle: null | { id: number; type: string; name: string; desc: string; diff: number; fails: number; waited: number; options: OptionView[]; assist: number[] };
  building: null | {
    id: number; type: string; name: string; desc: string; actions: { id: string; label: string; desc: string; time: number; price: number; ok: boolean; why: string; choose: boolean }[];
    stock: { item: string; price: number; qty: number }[]; vehicles: { id: number; type: VehicleId; price: number; dur: number }[]; sell: number[] | null;
  };
  combat: number | null;
  special: boolean;
  fights: number[];
  offers: (Offer & { left: number })[];
  near: NearView[];
  repair: { chance: number; time: number; kit: boolean } | null;
  challengeLeft: number;
  known: number[];
  scouted: number[];
  speed: SpeedParts | null;
  acts: CombatAction | null;
  j: JourneySelf | null;
}

/** The own racer to the last decimal, with everything a page needs to reckon ahead while the answer of the server is on its way. */
export interface OwnView extends Motion {
  /** Number of the last held direction the race has seen. */
  n: number;
  /** Nothing but the player decides where the racer goes. Otherwise there is nothing to reckon. */
  free: boolean;
  edge: number; swing: number; drive: Drive;
  /** Where the racer will have to stop on this road at the latest, and the road chosen after it. */
  wall: number; next: number | null;
}

export interface Frame {
  /** Only for the player who asked, never for others. */
  own?: OwnView | null;
  t: number;
  phase: Phase;
  fast: FastRow[];
  combats: CombatView[];
  detail?: RacerDetail[];
  world?: WorldView;
  /** Changes since the last picture of the world. */
  patch?: WorldPatch;
  self?: SelfView | null;
  feed?: FeedEvent[];
  /** What this race will be remembered for. Sent once the first racers have arrived. */
  tales?: Tale[];
  weather?: Weather;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function ownView(sim: RaceSim, id: number): OwnView | null {
  const r = sim.racers[id];
  if (!r || r.finishTime !== null) return null;
  const e = sim.edge(r), b = r.body, veh = sim.vehicle(r.vehicle), P = sim.parts(r, undefined, veh);
  const wall = sim.obByEdge[r.edge].reduce((m, o) => (!o.cleared && o.s > r.s && !r.passed.includes(o.id) ? Math.min(m, o.s) : m), e.length + 1);
  return {
    n: b.inputs, edge: r.edge, s: r.s, lat: r.lat, vs: r.speed > 0 ? b.vs : 0, vl: r.speed > 0 ? b.vl : 0, face: b.face, swing: r3(b.swing), drive: sim.driveOf(r, P, veh), wall, next: r.next,
    free: sim.phase === 'racing' && !r.ai && !r.task && r.combat === null && r.ride === null && !r.ob && !r.visiting && !r.resting && r.atNode === null && !halted(r) && !(running(r) && plays(r)) && P.total > 0.01,
  };
}

export function fastRows(sim: RaceSim): FastRow[] {
  return sim.racers.map((r) => {
    const f = r.combat === null ? null : sim.combats.find((c) => c.id === r.combat), way = f ? foeSide(sim, f, r) : 1, b = (r.ride !== null ? sim.racers[r.ride] : r).body;
    const p = worldPos(sim.map.edges[r.edge], r.s + (f ? r.body.fy * way : 0), r.lat + (f ? r.body.fx * way : 0)), moving = r.speed > 0 && !r.task;
    return [
      Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100, r3(p.tx), r3(p.ty), r1(sim.phase === 'countdown' ? 0 : r.ride !== null ? sim.racers[r.ride].speed : r.speed), r.edge, r1(r.s), ACTS.indexOf(sim.activity(r).act),
      r1(r.energy), r1(r.wind), r1(r.balance), r.rank, Math.round(r.progress * 1e5) / 1e5, Math.round(sim.remaining(r)), r.task ? r3(Math.min(1, r.task.t / r.task.dur)) : -1,
      // Fighters look at each other, whatever their feet do.
      f ? (way > 0 ? 0 : r3(Math.PI)) : r3(wrap(b.face + b.swing)), moving && backing(b.vs, b.vl, b.face) ? 1 : 0,
    ];
  });
}

export function detailOf(sim: RaceSim, r: Racer, decisions = false): RacerDetail {
  const v = sim.vehicle(r.vehicle) ?? (r.ride !== null ? sim.vehicle(sim.racers[r.ride].vehicle) : null);
  const e = sim.edge(r);
  const cds: Record<string, number> = {};
  for (const k in r.itemCd) if (r.itemCd[k] > sim.t) cds[k] = r1(r.itemCd[k] - sim.t);
  return {
    id: r.id, name: r.name, human: r.human, ai: r.ai, connected: r.connected,
    level: r.level, xp: Math.round(r.xp), points: r.points, money: Math.round(r.money), hunger: r1(r.hunger), hydration: r1(r.hydration), fatigue: r1(r.fatigue), morale: r1(r.morale),
    label: sim.activity(r).label, checkpoint: r.checkpoint, distance: Math.round(r.stats.distance), pace: r.pace, resting: r.resting, sprint: r.sprint, autoMove: r.autoMove,
    base: ATTRS.map((a) => Math.round(r.base[a])), temp: ATTRS.map((a) => Math.round(addOf(r, `attr:${a}`))),
    mods: r.mods.filter((m) => m.until > sim.t && r.finishTime === null).map((m) => ({ label: m.label, good: m.good, left: Math.round(m.until - sim.t), key: m.key, value: m.value })),
    inv: r.inv.map((s) => ({ ...s })), equip: { ...r.equip }, slots: slotCount(r), weight: r1(packWeight(r)), carry: r1(carryLimit(r)), cds,
    vehicle: v ? { id: v.id, type: v.type, dur: r1(v.dur), maxDur: v.maxDur, fuel: r3(v.fuel), fault: v.fault, tune: r3(v.tune), tires: v.tires, risk: r3(breakdownRisk(sim, v.driver >= 0 ? sim.racers[v.driver] : r, v)), passengers: [...v.passengers], topSpeed: r1(VEHICLES[v.type].maxSpeed * v.tune), cargo: v.cargo.map((s) => ({ ...s })), storage: VEHICLES[v.type].storage } : null,
    ride: r.ride, allies: sim.alliances.find((g) => g.id === r.alliance)?.members.filter((m) => m !== r.id) ?? [],
    next: r.next, atNode: r.atNode, route: e.route ? `Route ${e.route}: ${e.name.replace(/^Route .: /, '')}` : e.name,
    ability: { left: Math.max(0, r1(r.abilityAt - sim.t)), uses: r.abilityUses }, coop: { left: Math.max(0, r1(r.coopAt - sim.t)) },
    protected: Math.max(0, Math.round(r.protectedUntil - sim.t)), finish: r.finishTime, crossings: { ...r.crossings },
    stats: { ...r.stats, distance: Math.round(r.stats.distance), restTime: Math.round(r.stats.restTime) }, log: r.log.slice(-22), splits: r.splits, combatScore: Math.round(combatScore(r)),
    j: journeyDetail(sim, r), rep: Math.round(r.rep), strategy: r.strategy, ties: tiesOf(r),
    decisions: decisions ? r.decisions.slice(-6) : undefined, director: decisions && sim.journey.on && sim.phase === 'racing' && r.finishTime === null ? directorView(sim, r) : undefined,
  };
}

/** The story of the race, from the moment somebody has arrived. */
export const talesOf = (sim: RaceSim): Tale[] | undefined => (sim.journey.on && sim.racers.some((r) => r.finishTime !== null) ? chronicle(sim) : undefined);

/** The strongest feelings a racer has, warm and cold. */
function tiesOf(r: Racer): Tie[] {
  return r.rel.map((rel, id) => ({ id, rel: Math.round(rel) })).filter((q) => q.id !== r.id && Math.abs(q.rel) >= 10).sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel)).slice(0, 5)
    .sort((a, b) => b.rel - a.rel).map((q) => ({ ...q, last: r.memory.findLast((m) => m.who === q.id && Math.sign(m.delta) === Math.sign(q.rel))?.kind ?? null }));
}

export function worldView(sim: RaceSim): WorldView {
  return {
    rev: sim.worldRev,
    obs: sim.obstacles.map((o) => ({ id: o.id, edge: o.edge, s: r1(o.s), type: o.type, cleared: o.cleared, by: o.by, seen: o.seen, diff: Math.round(o.diff), dyn: o.dynamic })),
    picks: sim.pickups.filter((p) => !p.taken).map((p) => ({ id: p.id, edge: p.edge, s: r1(p.s), lat: r1(p.lat), item: p.item, drop: p.drop })),
    vehs: sim.vehicles.filter((v) => v.driver < 0).map((v) => ({ id: v.id, type: v.type, node: v.node, edge: v.edge, s: r1(v.s), lat: r1(v.lat), fault: v.fault, price: v.price, dur: r3(v.dur / v.maxDur) })),
    closed: [...sim.closed].map(([edge, until]) => ({ edge, until, why: sim.closedReason.get(edge) ?? '' })),
    trails: [...sim.openTrails].map(([edge, until]) => ({ edge, until })),
    meets: meetViews(sim), stashes: stashViews(sim), hurdles: hurdleViews(sim),
    fuelShortage: sim.fuelShortageUntil,
  };
}

export function combatViews(sim: RaceSim): CombatView[] {
  return sim.combats.map((c) => {
    const p = worldPos(sim.map.edges[c.edge], c.s, 0);
    return { id: c.id, kind: c.kind, x: p.x, y: p.y, a: c.a, b: c.b, npc: c.npc ? { name: c.npc.name, balance: r1(Math.max(0, c.npc.balance)), count: c.npc.count } : null, t: r1(c.t), next: r1(c.next - c.t), log: c.log.slice(-6), last: c.last, stake: c.stake };
  });
}

const told = (sim: RaceSim, r: Racer, q: Racer): number => { const n = tellable(sim, r, q); return n.trails.length + n.obstacles.length; };

/** Everything the controlling player needs to make decisions. */
export function selfView(sim: RaceSim, id: number): SelfView | null {
  const r = sim.racers[id];
  if (!r) return null;
  const e = sim.edge(r);
  const nodeId = r.atNode ?? e.to;
  const node = sim.map.nodes[nodeId];
  const dist = r.atNode !== null ? 0 : e.length - r.s;
  const racing = sim.phase === 'racing' && r.finishTime === null;

  let junction: SelfView['junction'] = null;
  if (racing && node.out.length && (dist < 125 || r.atNode !== null)) {
    const exits = sim.exits(r, nodeId);
    const routes: RouteView[] = exits.map((ei) => {
      const q = sim.map.edges[ei];
      const est = estimateRoute(sim, r, ei);
      const to = sim.map.nodes[q.to];
      const k = Math.min(q.pts.length / 2 - 1, 8) * 2;
      return {
        edge: ei, name: q.name, to: to.name, length: Math.round(q.length), terrain: q.terrain, region: q.region, risk: q.risk, reward: q.reward, seconds: Math.round(est.seconds + est.delay),
        hidden: q.hidden, letter: q.route, known: sim.obByEdge[ei].filter((o) => !o.cleared && (r.scouted.has(o.id) || o.seen)).map((o) => OBSTACLES[o.type].name),
        racers: sim.racers.filter((x) => x.edge === ei && x.atNode === null && x.finishTime === null).length, angle: Math.atan2(q.pts[k + 1] - node.y, q.pts[k] - node.x),
        losesVehicle: est.losesVehicle, services: to.buildings.map((b) => BUILDINGS[b.type].name), best: false, score: est.score,
      } as RouteView & { score: number };
    });
    const best = [...routes].sort((a, b) => (a as unknown as { score: number }).score - (b as unknown as { score: number }).score)[0];
    if (best && routes.length > 1) best.best = true;
    junction = {
      node: nodeId, name: node.name, dist: Math.round(dist), here: r.atNode !== null, chosen: r.next, waited: r.atNode !== null ? r1(sim.t - r.waitSince) : 0, routes,
      closed: node.out.filter((q) => sim.closed.has(q)).map((q) => sim.map.edges[q].name),
      buildings: node.buildings.map((b) => ({ id: b.id, type: b.type, name: BUILDINGS[b.type].name, planned: r.planVisit === b.id })),
    };
  }

  let obstacle: SelfView['obstacle'] = null;
  if (r.ob) {
    const o = sim.obstacles.find((q) => q.id === r.ob!.id);
    if (o) {
      const d = OBSTACLES[o.type];
      obstacle = {
        id: o.id, type: o.type, name: d.name, desc: d.desc, diff: Math.round(o.diff), fails: r.ob.fails, waited: r1(sim.t - r.ob.since), options: obstacleOptions(sim, r, o),
        assist: sim.racers.filter((q) => q !== r && q.task?.data.k === 'obstacle' && q.task.data.ob === o.id).map((q) => q.id),
      };
    }
  }

  let building: SelfView['building'] = null;
  if (r.visiting) {
    const b = buildingAt(sim, r.visiting.node, r.visiting.b);
    if (b) {
      const d = BUILDINGS[b.type];
      const stock = sim.shops.get(b.id);
      building = {
        id: b.id, type: b.type, name: d.name, desc: d.desc,
        actions: d.actions.map((a) => { const s = actionState(sim, r, b, a); return { id: a.id, label: a.label, desc: a.desc, time: a.time, price: s.price, ok: s.ok, why: s.why, choose: a.train === 'choose' }; }),
        stock: (stock ?? []).filter((l) => l.qty > 0).map((l) => ({ item: l.item, price: Math.round(l.price * priceMul(r)), qty: l.qty })),
        vehicles: sim.vehicles.filter((v) => v.shop === b.id && v.price > 0 && v.driver < 0).map((v) => ({ id: v.id, type: v.type, price: vehiclePrice(sim, r, v), dur: r3(v.dur / v.maxDur) })),
        sell: stock ? r.inv.map((s) => sellPrice(r, s.item)) : null,
      };
    }
  }
  const v = sim.vehicle(r.vehicle);
  const near: NearView[] = !racing ? [] : sim.racers.filter((q) => q !== r && q.finishTime === null && sim.isNear(r, q, 40)).map((q) => ({
    id: q.id, dist: Math.round(sim.distance(r, q)), aid: canAid(sim, r, q), ride: canRide(sim, r, q), block: challengeBlock(sim, r, q), stakes: stakesAgainst(sim, r, q), allied: sim.allied(r, q), rel: Math.round(q.rel[r.id]),
    assist: r.ob !== null && q.task?.data.k === 'obstacle' && q.task.data.ob === r.ob.id, canAlly: !sim.allied(r, q) && (r.alliance === null || q.alliance === null),
    swap: canSwap(sim, r, q), tell: r.combat === null && sim.isNear(r, q, 30) && sim.t >= (r.used[`told:${q.id}`] ?? 0) ? told(sim, r, q) : 0,
  })).sort((a, b) => a.dist - b.dist);
  const fight = sim.combats.find((c) => c.id === r.combat);
  return {
    id, junction, obstacle, building,
    vehicles: racing && !sim.busy(r) && !r.ob ? sim.vehicles.filter((q) => canTake(sim, r, q)).map((q) => ({ id: q.id, type: q.type, fault: q.fault, dur: r3(q.dur / q.maxDur), fuel: r3(q.fuel) })) : [],
    combat: r.combat, special: r.fightTech, acts: fight?.acts[r.id] ?? null,
    fights: r.combat === null && racing ? sim.combats.filter((c) => sim.isNear(r, sim.racers[c.a[0]], 22)).map((c) => c.id) : [],
    offers: sim.offers.filter((o) => o.to === id || o.from === id).map((o) => ({ ...o, left: r1(o.until - sim.t) })),
    near, repair: v && (v.fault || v.dur < v.maxDur * 0.95) && v.fault !== 'nofuel' && v.fault !== 'nobattery' ? (({ chance, time, kit }) => ({ chance: Math.round(chance), time: r1(time), kit }))(repairOdds(sim, r, v)) : null,
    challengeLeft: Math.max(0, Math.round(r.challengeAt - sim.t)), known: [...r.known], scouted: [...r.scouted], speed: racing ? sim.parts(r) : null, j: journeySelf(sim, r),
  };
}
