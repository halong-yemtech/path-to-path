import { ATTRS, type Attr } from '../data/attributes';
import { BUILDINGS, type BuildingAction } from '../data/buildings';
import { CHARACTERS, type Personality } from '../data/characters';
import { ITEMS } from '../data/items';
import { OBSTACLES } from '../data/obstacles';
import { TERRAIN } from '../data/terrain';
import { VEHICLES } from '../data/vehicles';
import type { MapEdge } from '../map/types';
import { clamp } from '../rng';
import { actionState, canTake, obstacleOptions, priceMul, repairOdds, trailChance, vehiclePrice } from './actions';
import { attrOf, combatScore, darkness, packWeight, carryLimit, skillMul, speedParts, successChance } from './formulas';
import { drift, handled, thinkItems, thinkRoad } from './journey/decide';
import type { RaceSim } from './race';
import { canAid, canRide, canSwap, challengeBlock, stakesAgainst } from './social';
import { STRATEGY_NAMES, type Command, type Obstacle, type Pace, type Racer, type Stack, type Strategy, type VehicleInst } from './types';

/** How strongly each personality cares about the terms of the route score. */
export interface Weights {
  delay: number; energy: number; risk: number; reward: number; skill: number; explore: number; crowd: number; vehicle: number;
  aggression: number; coop: number; buy: number; train: number; noise: number; rest: number; pace: Pace;
}
export const WEIGHTS: Record<Personality, Weights> = {
  aggressive:    { delay: 0.8, energy: 0.7, risk: 0.2, reward: 1.2, skill: 1.1, explore: 0.6, crowd: -0.2, vehicle: 1.0, aggression: 1.0, coop: 0.2, buy: 0.8, train: 0.7, noise: 9, rest: 44, pace: 3 },
  cautious:      { delay: 1.2, energy: 1.2, risk: 1.6, reward: 0.7, skill: 1.1, explore: 0.4, crowd: 0.4, vehicle: 0.8, aggression: 0.05, coop: 0.6, buy: 1.0, train: 0.8, noise: 5, rest: 60, pace: 2 },
  intelligent:   { delay: 1.2, energy: 1.0, risk: 0.9, reward: 1.0, skill: 1.2, explore: 0.7, crowd: 0.2, vehicle: 1.1, aggression: 0.1, coop: 0.6, buy: 1.1, train: 1.1, noise: 3, rest: 58, pace: 2 },
  opportunistic: { delay: 0.9, energy: 0.8, risk: 0.7, reward: 1.5, skill: 0.9, explore: 0.8, crowd: 0.0, vehicle: 1.2, aggression: 0.45, coop: 0.5, buy: 1.3, train: 0.9, noise: 8, rest: 52, pace: 2 },
  vehicle:       { delay: 0.9, energy: 0.9, risk: 0.7, reward: 0.8, skill: 1.4, explore: 0.3, crowd: 0.1, vehicle: 1.8, aggression: 0.4, coop: 0.4, buy: 1.2, train: 0.6, noise: 6, rest: 52, pace: 2 },
  athletic:      { delay: 0.9, energy: 0.7, risk: 0.7, reward: 0.6, skill: 1.3, explore: 0.3, crowd: 0.1, vehicle: 0.6, aggression: 0.25, coop: 0.4, buy: 0.7, train: 0.8, noise: 7, rest: 48, pace: 3 },
  explorer:      { delay: 0.9, energy: 0.8, risk: 0.5, reward: 1.3, skill: 1.1, explore: 1.25, crowd: 0.3, vehicle: 0.7, aggression: 0.1, coop: 0.7, buy: 0.8, train: 0.7, noise: 8, rest: 50, pace: 2 },
  survivor:      { delay: 1.0, energy: 1.4, risk: 1.2, reward: 0.9, skill: 1.2, explore: 0.7, crowd: 0.2, vehicle: 0.7, aggression: 0.1, coop: 0.7, buy: 0.9, train: 0.7, noise: 6, rest: 58, pace: 2 },
  gambler:       { delay: 0.5, energy: 0.6, risk: -0.3, reward: 1.8, skill: 0.7, explore: 1.2, crowd: 0.0, vehicle: 1.0, aggression: 0.5, coop: 0.5, buy: 1.0, train: 1.2, noise: 16, rest: 46, pace: 3 },
  cooperative:   { delay: 1.0, energy: 1.0, risk: 0.9, reward: 0.9, skill: 1.0, explore: 0.5, crowd: -0.6, vehicle: 0.9, aggression: 0.02, coop: 1.5, buy: 1.0, train: 0.8, noise: 6, rest: 55, pace: 2 },
  competitive:   { delay: 1.1, energy: 0.8, risk: 0.7, reward: 0.7, skill: 1.3, explore: 0.2, crowd: 0.5, vehicle: 1.2, aggression: 0.55, coop: 0.2, buy: 1.0, train: 0.7, noise: 5, rest: 50, pace: 3 },
  balanced:      { delay: 1.0, energy: 1.0, risk: 0.9, reward: 1.0, skill: 1.1, explore: 0.6, crowd: 0.1, vehicle: 1.0, aggression: 0.25, coop: 0.6, buy: 1.0, train: 0.9, noise: 6, rest: 54, pace: 2 },
};
/** How each plan bends the personality. Everybody keeps their character, but nobody plays the whole race the same way. */
const PLAN: Record<Strategy, (w: Weights) => Weights> = {
  steady: (w) => w,
  chase: (w) => ({ ...w, risk: w.risk * 0.5, delay: w.delay * 0.9, explore: w.explore * 1.5, reward: w.reward * 1.2, aggression: Math.min(1, w.aggression * 1.3 + 0.08), rest: w.rest - 4, pace: 3 }),
  protect: (w) => ({ ...w, risk: Math.abs(w.risk) * 1.4 + 0.2, delay: w.delay * 1.1, explore: w.explore * 0.6, aggression: w.aggression * 0.4 }),
  conserve: (w) => ({ ...w, energy: w.energy * 1.5, risk: w.risk + 0.3, rest: w.rest + 8, pace: 2 }),
};
const TACTICS = Object.fromEntries(Object.entries(WEIGHTS).map(([p, w]) => [p, Object.fromEntries(Object.entries(PLAN).map(([k, f]) => [k, f(w)]))])) as Record<Personality, Record<Strategy, Weights>>;
export const weightsOf = (r: Racer): Weights => W(r);
const W = (r: Racer) => TACTICS[CHARACTERS[r.id].personality][r.strategy];

/** Look at the race as a whole every now and then and change plans when it asks for it. */
function rethink(sim: RaceSim, r: Racer): void {
  if (sim.t < r.strategyAt) return;
  r.strategyAt = sim.t + 20;
  const p = CHARACTERS[r.id].personality, was = r.strategy;
  // Leaving a plan takes more than it took to adopt it, so nobody dithers.
  const worn = r.fatigue > (was === 'conserve' ? 46 : 62) || r.hydration < 15 || r.hunger < 12;
  const behind = r.progress > 0.3 && r.rank >= (was === 'chase' ? 9 : 11) && p !== 'cautious' && p !== 'survivor';
  const ahead = r.progress > 0.45 && r.rank <= (was === 'protect' ? 4 : 2) && p !== 'gambler';
  const now: Strategy = r.progress > 0.92 ? 'steady' : worn ? 'conserve' : behind ? 'chase' : ahead ? 'protect' : 'steady';
  if (now === was) return;
  r.strategy = now;
  note(sim, r, 'Plan', [{ label: `Fatigue ${Math.round(r.fatigue)}`, score: r.fatigue }, { label: `Place ${r.rank}`, score: r.rank }], STRATEGY_NAMES[now]);
  sim.log(r, 'event', `Changed plans: ${STRATEGY_NAMES[now].toLowerCase()}`);
}

/** Keep a readable trail of what the AI considered, for developer mode. */
export function note(sim: RaceSim, r: Racer, kind: string, options: { label: string; score: number }[], pick: string): void {
  r.decisions.push({ t: sim.t, kind, pick, options: options.slice(0, 7) });
  if (r.decisions.length > 10) r.decisions.shift();
}

// =============================================================================
// Route evaluation. Lower is better, in seconds.
// =============================================================================
export interface RouteEstimate {
  edge: number; seconds: number; delay: number; energy: number; risk: number; benefit: number; skill: number; ahead: number; score: number; losesVehicle: boolean;
}

/** Expected seconds lost at one known obstacle. */
export function obstacleCost(sim: RaceSim, r: Racer, o: Obstacle): number {
  let best = Infinity;
  for (const q of obstacleOptions(sim, r, o, 0)) if (q.ok) best = Math.min(best, optionCost(sim, r, q));
  return best;
}

export function estimateRoute(sim: RaceSim, r: Racer, ei: number): RouteEstimate {
  const e = sim.map.edges[ei];
  const to = sim.map.nodes[e.to];
  const w = W(r);
  const v = sim.vehicle(r.vehicle);
  const usable = v && !['mechanical', 'overheat', 'nofuel', 'nobattery'].includes(v.fault ?? '') && TERRAIN[e.terrain].vehicles && VEHICLES[v.type].terrain[e.terrain] ? v : null;
  const plan = { terrain: e.terrain, weather: sim.weather, time: sim.t, pace: 2 as Pace, energy: Math.max(62, r.energy) };
  let speed = speedParts(r, { ...plan, vehicle: usable }).total;
  const foot = speedParts(r, { ...plan, vehicle: null }).total;
  if (usable && speed < foot) speed = foot;
  const seconds = e.length / Math.max(0.6, speed);
  let known = 0, delay = 0;
  for (const o of sim.obByEdge[ei]) if (!o.cleared && (r.scouted.has(o.id) || o.seen)) { known++; delay += obstacleCost(sim, r, o); }
  if (!known) delay += (0.3 + e.risk * 0.12) * 15;
  const T = TERRAIN[e.terrain];
  const energy = (e.length / Math.max(0.6, speed)) * 0.2 * T.drain * (usable && VEHICLES[usable.type].kind === 'motor' ? 0 : 1) * 0.5;
  const risk = (e.risk - 1) * 3;
  // Services at the destination are printed on every map, so they are fair game for planning.
  let benefit = e.reward * 2.2;
  for (const b of to.buildings) {
    if (r.energy < 60 && ['diner', 'restaurant', 'campsite', 'hotel', 'hospital'].includes(b.type)) benefit += 7;
    if (r.hunger < 45 && ['diner', 'restaurant', 'campsite', 'market'].includes(b.type)) benefit += 5;
    if (!v && r.money > 130 && ['dealership', 'garage'].includes(b.type)) benefit += 9 * w.vehicle;
    if (['cave', 'house', 'info'].includes(b.type)) benefit += 3 * w.explore;
  }
  if (e.hidden) benefit += 6 * w.explore;
  if (to.kind === 'explore') benefit += 9 * w.explore;
  // Losing a good vehicle costs the time it would still have saved.
  const losesVehicle = v !== null && !usable;
  const ahead = to.etaFinish / skillMul(attrOf(r, 'speed'));
  if (v && usable && !v.fault) {
    const gain = clamp(speed / foot - 1, 0, 2.2);
    benefit += gain * 26 * w.vehicle * (to.out.some((q) => TERRAIN[sim.map.edges[q].terrain].vehicles) ? 1 : 0.2);
  }
  const relevant = usable ? attrOf(r, VEHICLES[usable.type].skill) : T.mode === 'swim' ? attrOf(r, 'swimming') : T.mode === 'climb' ? attrOf(r, 'climbing') : T.rough > 0.4 ? (attrOf(r, 'agility') + attrOf(r, 'survival')) / 2 : attrOf(r, 'speed');
  const skill = (relevant - 50) * 0.12;
  let crowd = 0;
  for (const q of sim.racers) if (q !== r && q.finishTime === null && q.edge === ei && q.atNode === null) crowd += sim.allied(q, r) ? -5 : 2.2 * w.crowd;
  const score = seconds + ahead + delay * w.delay + energy * w.energy + risk * w.risk - benefit * w.reward * 0.55 - skill * w.skill + crowd;
  return { edge: ei, seconds, delay, energy, risk, benefit, skill, ahead, score, losesVehicle };
}

/** Seconds a racer expects from what the five opening routes are known for, given who they are and who went there. */
export function routeAppeal(sim: RaceSim, r: Racer, ei: number): number {
  const e = sim.map.edges[ei], w = W(r), taste = CHARACTERS[r.id].routes.indexOf(e.route!);
  let gone = 0;
  for (const q of sim.racers) if (q !== r && q.opening === e.route && !sim.allied(q, r)) gone++;
  /** Seconds the hidden way of a route saves, times the chance to find it. */
  const cut = () => {
    const n = sim.map.nodes[e.to], t = n.out.find((q) => sim.map.edges[q].hidden && sim.map.edges[q].route === e.route);
    if (t === undefined) return 0;
    const q = sim.map.edges[t], run = 5.6 * skillMul(attrOf(r, 'speed'));
    const save = n.etaFinish / skillMul(attrOf(r, 'speed')) - q.length / (run * TERRAIN[q.terrain].mul) - sim.map.nodes[q.to].etaFinish / skillMul(attrOf(r, 'speed'));
    return Math.max(0, save) * trailChance(sim, r, t);
  };
  const worth: Record<string, () => number> = {
    // Secret paths and equipment for those who can read the woods.
    A: () => cut() + 8 * w.explore + (attrOf(r, 'agility') + attrOf(r, 'survival') - 100) * 0.12,
    // Vehicles for everybody who can handle one, while they last.
    B: () => 14 * w.vehicle + (attrOf(r, 'driving') - 50) * 0.15,
    // Shops, food and doctors.
    C: () => 5 * w.buy + 3 * w.train + Math.min(6, r.money * 0.02),
    // Treasure and shortcuts for those who do not fear a fight.
    D: () => cut() + 16 * w.reward * 0.7 + (attrOf(r, 'strength') - 55) * 0.2 + 10 * w.aggression,
    // Water, fish and swimming lessons before two rivers.
    E: () => 9 * w.energy + clamp(62 - attrOf(r, 'swimming'), 0, 25) * 0.35 + 6 * w.coop,
  };
  return worth[e.route!]() + (taste >= 0 ? Math.max(4, 26 - taste * 9) : 0) - gone * 2.6;
}
export function chooseRoute(sim: RaceSim, r: Racer, node: number): number | null {
  const exits = sim.exits(r, node);
  if (!exits.length) return null;
  const w = W(r);
  const fan = sim.map.nodes[node].layer === 1;
  const list = exits.map((ei) => {
    const est = estimateRoute(sim, r, ei);
    let score = est.score + sim.rng.range(-1, 1) * w.noise;
    const e = sim.map.edges[ei];
    if (fan && e.route) score -= routeAppeal(sim, r, ei);
    return { ei, label: e.name, score };
  }).sort((a, b) => a.score - b.score);
  note(sim, r, 'Route', list.map((q) => ({ label: q.label, score: q.score })), list[0].label);
  return list[0].ei;
}

// =============================================================================
// Obstacles
// =============================================================================
type OV = ReturnType<typeof obstacleOptions>[number];
/** Expected seconds until past the obstacle with this option, counting energy, money and lost vehicles. */
function optionCost(sim: RaceSim, r: Racer, q: OV): number {
  const p = q.chance / 100;
  const fail = 13 + q.time;
  let c = q.time + ((1 - p) / Math.max(0.05, p)) * fail;
  c += Math.max(0, q.energy) * 0.42 * (r.energy < 40 ? 1.8 : 1) - Math.max(0, -q.energy) * 0.3;
  c += q.cost * (r.money > 200 ? 0.06 : 0.16);
  const v = sim.vehicle(r.vehicle);
  if (q.foot && v && !v.fault) {
    const d = VEHICLES[v.type];
    c += clamp((d.maxSpeed * clamp(0.82 + (attrOf(r, d.skill) - d.handling) * 0.008, 0.34, 1.14)) / 6 - 1, 0, 3) * 24 * W(r).vehicle;
  }
  return c;
}
export function bestOption(sim: RaceSim, r: Racer, o: Obstacle): string | null {
  const w = W(r);
  const list = obstacleOptions(sim, r, o).filter((q) => q.ok).map((q) => {
    let score = optionCost(sim, r, q);
    const def = OBSTACLES[o.type].opts.find((x) => x.id === q.id);
    if (def?.fight) score -= w.aggression * 14 + (combatScore(r) - (26 + o.diff * 0.42)) * 0.35;
    if (def?.reward) score -= (def.reward === 'rare' ? 9 : 5) * w.reward;
    if (q.clears) score += w.coop > 1 ? -2 : 1;
    if (w.risk < 0) score -= (100 - q.chance) * 0.04;
    return { id: q.id, label: `${q.label} ${Math.round(q.chance)}%`, score: score + sim.rng.range(-1, 1) * w.noise * 0.22 };
  }).sort((a, b) => a.score - b.score);
  if (!list.length) return null;
  note(sim, r, OBSTACLES[o.type].name, list, list[0].label);
  return list[0].id;
}

// =============================================================================
// Vehicles and buildings
// =============================================================================
/** Seconds a vehicle would probably save before the next mandatory crossing. */
export function vehicleValue(sim: RaceSim, r: Racer, v: VehicleInst): number {
  const node = sim.map.nodes[r.atNode ?? sim.edge(r).to];
  const d = VEHICLES[v.type];
  // Walk ahead along the road network until vehicles stop being useful.
  let metres = 0, ground = 0, n = node;
  for (let k = 0; k < 7; k++) {
    const outs = n.out.map((q) => sim.map.edges[q]).filter((q) => !q.hidden && TERRAIN[q.terrain].vehicles && (d.terrain[q.terrain] ?? 0) > 0);
    if (!outs.length) break;
    const e = outs.reduce((a, b) => ((d.terrain[a.terrain] ?? 0) >= (d.terrain[b.terrain] ?? 0) ? a : b));
    metres += e.length; ground += e.length * (d.terrain[e.terrain] ?? 0);
    n = sim.map.nodes[e.to];
  }
  if (metres < 60) return 0;
  const T = ground / metres;
  const skill = clamp(0.82 + (attrOf(r, d.skill) - d.handling) * 0.008, 0.34, 1.14);
  const speed = d.maxSpeed * skill * T * v.tune * 0.92 * (0.7 + 0.3 * clamp(v.dur / v.maxDur, 0, 1));
  const foot = 5.6 * skillMul(attrOf(r, 'speed'));
  let gain = metres / foot - metres / Math.max(1, speed);
  if (d.fuel) gain = Math.min(gain, v.fuel * d.fuel * (1 - foot / Math.max(foot, speed)) + 8);
  if (v.fault) {
    const o = repairOdds(sim, r, v);
    gain -= v.fault === 'nofuel' || v.fault === 'nobattery' ? 60 : o.time / Math.max(0.15, o.chance / 100);
  }
  return gain * 0.78;
}

function considerVehicles(sim: RaceSim, r: Racer): boolean {
  const here = sim.vehicles.filter((v) => !r.rejected.has(v.id) && canTake(sim, r, v));
  if (!here.length) return false;
  const own = sim.vehicle(r.vehicle);
  // Both sides use the same yardstick, or a racer who loves vehicles swaps two equal ones for ever.
  const w = W(r), taste = 0.75 + w.vehicle * 0.25;
  const mine = own ? vehicleValue(sim, r, own) * taste : 0;
  const best = here.map((v) => ({ v, score: vehicleValue(sim, r, v) * taste - 5 })).sort((a, b) => b.score - a.score)[0];
  if (best.score <= mine + (own ? 12 : 3)) return false;
  note(sim, r, 'Vehicle', here.map((v) => ({ label: VEHICLES[v.type].name, score: vehicleValue(sim, r, v) })), VEHICLES[best.v.type].name);
  if (!sim.command(r.id, { t: 'take', id: best.v.id })) return false;
  if (own) r.rejected.add(own.id);
  return true;
}

/** Seconds one attribute point saves over a whole race, for everything that is not a fixed crossing. */
const WORTH: Record<Attr, number> = { speed: 4.5, stamina: 2.4, recovery: 1.7, agility: 1.7, driving: 1.6, cycling: 1.6, intelligence: 1.5, strength: 1.3, survival: 1.3, luck: 0.9, mechanical: 0.8, combat: 0.6, negotiation: 0.6, swimming: 0.4, climbing: 0.5 };
/** Seconds saved by improving an attribute now. Weak swimmers gain far more from a lesson than strong ones. */
export function trainingValue(sim: RaceSim, r: Racer, a: Attr, gain: number): number {
  const g = Math.min(gain, 100 - r.base[a]);
  if (g <= 0) return 0;
  const w = W(r), left = 1 - r.progress, x = attrOf(r, a);
  let v = g * WORTH[a] * left;
  if (a === 'swimming') { const m = 96 * Math.max(0, 2 - r.crossings.river), t = (q: number) => m / (1.45 * (0.55 + q / 111)); v += t(x) - t(x + g); }
  if (a === 'climbing') { const m = (r.crossings.mountain ? 0 : 220) + (r.crossings.mountain < 2 ? 130 : 0), t = (q: number) => m / (1.78 * (0.52 + (q * 0.8 + attrOf(r, 'strength') * 0.2) / 107)); v += t(x) - t(x + g); }
  if (a === 'driving' || a === 'cycling') { const own = sim.vehicle(r.vehicle); v *= w.vehicle * (own && VEHICLES[own.type].skill === a ? 1.7 : 1); }
  if (a === 'combat') v += g * w.aggression * left;
  return v;
}
/** What each personality likes to get better at, beyond what the stopwatch says. */
const TASTE: Record<Personality, Partial<Record<Attr, number>>> = {
  aggressive: { combat: 2.4, strength: 2.4 }, cautious: { stamina: 1.8, recovery: 2 }, intelligent: { intelligence: 2.4, stamina: 1.5 }, opportunistic: { luck: 2.6, negotiation: 3, stamina: 1.5 },
  vehicle: { driving: 1.7, cycling: 1.4 }, athletic: { stamina: 1.8, agility: 2 }, explorer: { survival: 2.6, agility: 2.2 }, survivor: { stamina: 1.8, recovery: 2.2, survival: 2 },
  gambler: { luck: 4, agility: 1.8 }, cooperative: { strength: 2.4, stamina: 1.7 }, competitive: { stamina: 1.7, cycling: 1.6 }, balanced: { stamina: 1.6, agility: 1.8, swimming: 1.4, climbing: 1.4 },
};
/** The attribute that would help most from here on. Personalities are not all equally rational about it. */
export function bestTraining(sim: RaceSim, r: Racer, gain: number): Attr {
  const wobble = 0.1 + W(r).noise * 0.02;
  return ATTRS.map((a) => ({ a, v: trainingValue(sim, r, a, gain) * (CHARACTERS[r.id].focus.includes(a) ? 1.1 : 1) * (TASTE[CHARACTERS[r.id].personality][a] ?? 1) * sim.rng.range(1 - wobble, 1 + wobble) })).sort((p, q) => q.v - p.v)[0].a;
}
/** Seconds saved by one more level on something the racer wears. */
function levelValue(r: Racer, s: Stack): number {
  const left = 1 - r.progress;
  let v = 0;
  for (const p of ITEMS[s.item].passive ?? []) {
    if (p.key === 'combat') v += p.value * 0.35 * (0.3 + W(r).aggression);
    if (p.value <= 1 || !p.key.startsWith('mul:')) continue;
    const up = (p.value - 1) * 0.35;
    v += up * (p.key === 'mul:run' ? 1300 * left : p.key === 'mul:all' ? 1700 * left : p.key === 'mul:climb' ? 75 * Math.max(0, 2 - r.crossings.mountain) : p.key === 'mul:swim' ? 60 * Math.max(0, 2 - r.crossings.river) : p.key === 'mul:steps' ? 70 : 0);
  }
  return v;
}

/** Net seconds gained by a building action, considering time, money and need. */
function actionValue(sim: RaceSim, r: Racer, a: BuildingAction, price: number): number {
  const w = W(r);
  const left = 1 - r.progress;
  const cash = price * (r.money > 220 ? 0.05 : r.money > 110 ? 0.1 : 0.18);
  let v = 0;
  if (a.restore) {
    const q = a.restore;
    const lack = (x: number | undefined, cur: number) => Math.min(x ?? 0, 100 - cur);
    v += lack(q.energy, r.energy) * (r.energy < 45 ? 0.75 : r.energy < 65 ? 0.52 : 0.28);
    v += lack(q.hunger, r.hunger) * (r.hunger < 30 ? 0.35 : 0.06) + lack(q.hydration, r.hydration) * (r.hydration < 30 ? 0.35 : 0.05);
    if (q.fatigue) v += Math.min(-q.fatigue, r.fatigue) * (r.fatigue > 45 ? 0.42 : 0.12) * Math.min(1, left * 2);
  }
  if (a.hook === 'cleanse') v += r.mods.filter((m) => !m.good).length * 6;
  if (a.train && a.train !== 'choose') v += trainingValue(sim, r, a.train, a.gain ?? 0) * Math.sqrt(TASTE[CHARACTERS[r.id].personality][a.train] ?? 1) * (0.35 + w.train * 0.65);
  if (a.hook === 'lab') v += 7.6 * 4.4 * left * w.train * (w.risk > 1.2 ? 0.75 : 1);
  if (a.hook === 'mission' && a.check) { const p = successChance(r, a.check.attr, a.check.diff, sim.weather, { outdoors: false }).chance / 100; v += p * (r.money < 120 ? 17 : 10) * w.reward; }
  if (a.hook === 'explore' && a.check) { const p = successChance(r, a.check.attr, a.check.diff, sim.weather, { outdoors: false }).chance / 100; v += p * 15 * w.reward * (0.6 + w.explore * 0.5) - (1 - p) * 6 * Math.max(0, w.risk); }
  if (a.hook === 'arena') v += combatScore(r) > 62 ? 26 * w.aggression * w.reward : -20;
  if (a.hook === 'info' || a.hook === 'rumour') v += 6 + w.explore * 5;
  if (a.hook === 'sellall') v += r.inv.filter((s) => ITEMS[s.item].category === 'treasure').length * (r.money < 200 ? 12 : 5);
  const veh = sim.vehicle(r.vehicle);
  // A sound vehicle is faster and breaks down less.
  if (veh && a.hook === 'repair') { const dur = a.id === 'coolant' ? Math.min(veh.maxDur, veh.dur + 25) : veh.maxDur; v += Math.max(0, vehicleValue(sim, r, { ...veh, fault: null, dur }) - (veh.fault ? 0 : vehicleValue(sim, r, veh))) + ((dur - veh.dur) / veh.maxDur) * 16 * w.vehicle; }
  if (veh && a.hook === 'refuel') v += (1 - veh.fuel) * 24 * w.vehicle;
  if (veh && a.hook === 'upgrade' && a.activity === 'repairing') v += (vehicleValue(sim, r, { ...veh, tune: veh.tune * 1.1 }) - vehicleValue(sim, r, veh)) * w.vehicle + 4;
  if (a.hook === 'upgrade' && a.activity === 'shopping') { const s = Object.values(r.equip).filter((q) => q && q.lvl < 3).sort((x, y) => ITEMS[y!.item].price - ITEMS[x!.item].price)[0]; if (s) v += levelValue(r, s); }
  if (a.hook === 'fish') { const p = successChance(r, 'survival', a.check!.diff, sim.weather, { outdoors: false }).chance / 100; v += p * (9 + (r.hunger < 50 ? 8 : 0)) * w.reward; }
  if (a.hook === 'gather') v += sim.freeSlots(r) > 1 ? 6 + w.explore * 3 : 0;
  return v - a.time - cash;
}

const WISH: Record<string, number> = { expeditionpack: 12, gauntlets: 13, helmet: 5, machete: 5, gasmask: 4, umbrella: 4, parka: 6, battery: 5, offroadtires: 8, armorplate: 6, runshoes: 30, prospikes: 46, climbgloves: 14, hikingboots: 15, fins: 13, goggles: 8, lifejacket: 10, rope: 13, backpack: 7, energydrink: 11, superfood: 18, coffee: 9, toolbox: 9, flashlight: 7, grapple: 22, map: 8, cloak: 55, firstaid: 11, adrenaline: 22, turbo: 12, repairkit: 8, book_speed: 24, book_climb: 14, book_swim: 13, gloves: 9, vest: 7, raincoat: 5, compass: 5, water: 6, sandwich: 6, fuelcan: 6,
  speedpotion: 9, turboshoes: 13, rocketboots: 12, staminacandy: 7, featherboots: 34, springsoles: 33, mudboots: 20, luckysocks: 23, windcape: 16, stormsuit: 11, mountaingloves: 19, exoband: 26, charm: 9, goldshoes: 45, teleport: 12, booster: 7, longpotion: 7, cooldowncrystal: 8, doublestone: 12, fragment: 9, evolution: 18, xpbook: 10, mastery: 18, clover: 5, capsule: 5,
  combatpotion: 4, strengthtonic: 4, mindtonic: 4, survivalguide: 6, sparetire: 5, emergencyfood: 10, medkit: 14, ladder: 7, trailmap: 9, universalkey: 11, disguise: 6, coupon: 4, mealticket: 5, rentalticket: 17, packextension: 8, detector: 8, bridgekit: 6, recoverykit: 9, favortoken: 6, ducttape: 5, honey: 11, whistle: 4, smokebomb: 4, rubberduck: 1, token: 2, phoenix: 28, starcompass: 26, hourglass: 24 };
export function itemValue(sim: RaceSim, r: Racer, id: string): number {
  const d = ITEMS[id];
  let v = (WISH[id] ?? 3) * (1.25 - r.progress * 0.75);
  if (d.kind === 'equip') { const cur = r.equip[d.slot!]; if (cur) v = Math.max(0, v - (WISH[cur.item] ?? 3) * (1.25 - r.progress * 0.75) * 1.1); }
  else if (d.kind === 'tool' && r.inv.some((s) => s.item === id)) v *= 0.1;
  if (d.restore?.energy && d.restore.energy > 0) v *= r.energy < 60 ? 1.5 : r.inv.filter((s) => ITEMS[s.item].category === 'food').length > 2 ? 0.2 : 0.8;
  if (id === 'water' && r.hydration < 40) v *= 3;
  if (d.restore?.hunger && r.hunger < 35) v *= 2.2;
  if (id === 'flashlight' && darkness(sim.t) > 0.1) v *= 2.5;
  if (d.category === 'vehicle' && r.vehicle === null) v *= 0.15;
  if ((id === 'gloves' || id === 'vest') && W(r).aggression > 0.4) v *= 2;
  return v;
}

interface Plan { b: number; label: string; score: number; go: () => boolean }
function buildingPlans(sim: RaceSim, r: Racer, node: number): Plan[] {
  const out: Plan[] = [];
  const w = W(r);
  for (const b of sim.map.nodes[node].buildings) {
    const def = BUILDINGS[b.type];
    for (const a of def.actions) {
      const st = actionState(sim, r, b, a);
      if (!st.ok) continue;
      const arg = a.train === 'choose' ? bestTraining(sim, r, 10) : undefined;
      out.push({ b: b.id, label: a.label, score: actionValue(sim, r, a, st.price), go: () => sim.command(r.id, { t: 'do', act: a.id, arg }) });
    }
    for (const l of sim.shops.get(b.id) ?? []) {
      const price = Math.round(l.price * priceMul(r));
      if (l.qty <= 0 || price > r.money || (sim.freeSlots(r) <= 0 && ITEMS[l.item].kind !== 'equip')) continue;
      out.push({ b: b.id, label: `Buy ${ITEMS[l.item].name}`, score: itemValue(sim, r, l.item) * w.buy - price * (r.money > 250 ? 0.05 : 0.11) - 1, go: () => sim.command(r.id, { t: 'buy', item: l.item }) });
    }
    for (const v of sim.vehicles) {
      if (v.shop !== b.id || v.price <= 0 || v.driver >= 0) continue;
      const price = vehiclePrice(sim, r, v);
      if (price > r.money) continue;
      const own = sim.vehicle(r.vehicle);
      out.push({ b: b.id, label: `Buy ${VEHICLES[v.type].name}`, score: (vehicleValue(sim, r, v) - (own ? vehicleValue(sim, r, own) + 10 : 0)) * (0.7 + w.vehicle * 0.3) - price * 0.05 - 3, go: () => sim.command(r.id, { t: 'buyveh', id: v.id }) });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Threshold falls as the finish gets close: nobody shops on the last straight. */
const stopCost = (r: Racer) => 2.5 + r.progress * 5 + (r.stats.buildings > 9 ? 6 : 0);

function atNode(sim: RaceSim, r: Racer): boolean {
  const node = r.atNode!;
  if (considerVehicles(sim, r)) return true;
  const plans = buildingPlans(sim, r, node);
  if (plans.length && plans[0].score > stopCost(r) && !(r.used[`skip:${node}`] ?? 0)) {
    note(sim, r, `Stop in ${sim.map.nodes[node].name}`, plans, plans[0].label);
    if (sim.command(r.id, { t: 'visit', b: plans[0].b })) return true;
  }
  return false;
}
function inBuilding(sim: RaceSim, r: Racer): void {
  const v = r.visiting!;
  const plans = buildingPlans(sim, r, v.node).filter((p) => p.b === v.b);
  const best = plans[0];
  const key = `n:${v.b}`;
  if (best && best.score > 1.5 && (r.used[key] ?? 0) < 5) {
    r.used[key] = (r.used[key] ?? 0) + 1;
    note(sim, r, 'Inside', plans, best.label);
    if (best.go()) return;
  }
  r.used[`skip:${v.node}`] = 1;
  sim.command(r.id, { t: 'leave' });
}

// =============================================================================
// Upkeep, tactics and people
// =============================================================================
function upkeep(sim: RaceSim, r: Racer): void {
  // Spend points where they help this character most.
  if (r.points > 0) sim.command(r.id, { t: 'enhance', attr: bestTraining(sim, r, 5) });
  const boot = sim.vehicle(r.vehicle);
  // Bring food and drink forward from the boot while there is room for it.
  if (boot?.cargo.length && sim.freeSlots(r) > 1) { const k = boot.cargo.findIndex((s) => ITEMS[s.item].kind !== 'tool' && ITEMS[s.item].kind !== 'part' && packWeight(r) + ITEMS[s.item].weight * s.qty <= carryLimit(r)); if (k >= 0) sim.command(r.id, { t: 'unstow', slot: k }); }
  for (let i = 0; i < r.inv.length; i++) {
    const s = r.inv[i], d = ITEMS[s.item];
    if (d.kind === 'equip') {
      const cur = r.equip[d.slot!];
      if (!cur || (WISH[d.id] ?? 3) > (WISH[cur.item] ?? 3) * 1.05) { sim.command(r.id, { t: 'use', slot: i }); return; }
    }
    if (d.kind === 'part' && r.vehicle !== null) { if (sim.command(r.id, { t: 'use', slot: i })) return; }
    if (d.kind === 'book' && !sim.busy(r) && r.progress < 0.8 && r.speed < 9 && !r.ob) { sim.command(r.id, { t: 'use', slot: i }); return; }
    if (d.kind !== 'consumable') continue;
    if (handled(d.id)) continue;
    const q = d.restore ?? {};
    const bad = r.mods.some((m) => !m.good);
    const want = (q.energy && q.energy >= 10 && r.energy < 100 - q.energy - (d.rarity === 'common' ? 14 : 24)) || (q.hunger && r.hunger < 42) || (q.hydration && q.hydration > 10 && r.hydration < 42)
      || (d.cleanse && bad) || (q.fatigue && q.fatigue < -15 && r.fatigue > 45) || (r.progress > 0.93 && (q.energy || d.effects) && r.energy < 92);
    if (want && sim.command(r.id, { t: 'use', slot: i })) return;
  }
  // Shed weight that slows the racer down.
  if (packWeight(r) > carryLimit(r) + 1 && r.inv.length) {
    const i = r.inv.map((s, k) => [itemValue(sim, r, s.item) - ITEMS[s.item].weight * 3, k]).sort((a, b) => a[0] - b[0])[0][1];
    if (!boot || !sim.command(r.id, { t: 'stow', slot: i })) sim.command(r.id, { t: 'drop', slot: i });
  }
}

function paceAndRest(sim: RaceSim, r: Racer): void {
  const w = W(r);
  const e = sim.edge(r);
  const v = sim.vehicle(r.vehicle);
  const motor = v !== null && VEHICLES[v.type].kind === 'motor' && !v.fault;
  const finale = r.progress > 0.9;
  if (r.resting) {
    const goal = finale ? 64 : Math.min(97, w.rest + 34);
    if (r.energy >= goal) sim.command(r.id, { t: 'rest', on: false });
    return;
  }
  const floor = finale ? 30 : w.rest;
  if (!motor && r.energy < floor && TERRAIN[e.terrain].mode !== 'swim' && r.rank < 16) { sim.command(r.id, { t: 'rest', on: true }); return; }
  let pace: Pace = r.energy > 82 ? Math.max(2, w.pace) as Pace : 2;
  if (motor) pace = attrOf(r, 'driving') > VEHICLES[v!.type].handling + 5 ? 3 : 2;
  if (finale && r.energy > 45) pace = 3;
  if (r.pace !== pace) sim.command(r.id, { t: 'pace', pace });
  const rival = sim.racers.some((q) => q !== r && q.finishTime === null && q.edge === r.edge && Math.abs(q.s - r.s) < 14 && !sim.allied(q, r));
  // Once started, a sprint is kept up until the wind runs out.
  const go = !motor && (r.sprint ? r.wind > 8 && r.energy > (finale ? 24 : 66) : r.energy > (finale ? 30 : 74) && r.wind > 80 && (finale || (rival && w.pace === 3) || r.wind > 97));
  if (go !== r.sprint) sim.command(r.id, { t: 'sprint', on: go });
}

function abilities(sim: RaceSim, r: Racer): void {
  if (sim.t < 6) return;
  const T = TERRAIN[sim.edge(r).terrain].mode;
  const v = sim.vehicle(r.vehicle);
  const moving = r.speed > 1;
  if (sim.t >= r.abilityAt && r.abilityUses !== 0) {
    let go = false;
    switch (r.id) {
      case 0: go = moving && T === 'run' && !v && sim.edge(r).length - r.s > 60; break;
      case 1: go = r.ob !== null || (r.atNode === null && sim.edge(r).length - r.s < 40); break;
      case 2: go = r.ob !== null; break;
      case 3: go = T === 'swim'; break;
      case 4: go = v !== null && VEHICLES[v.type].kind === 'motor' && !v.fault && r.speed > 6; break;
      case 5: go = (T === 'climb' || T === 'steps') && moving; break;
      case 6: go = v !== null ? v.fault !== null || v.dur < v.maxDur * 0.3 : sim.vehicles.some((q) => q.fault && canTake(sim, r, q) && vehicleValue(sim, r, { ...q, fault: null }) > 12); break;
      case 7: go = sim.freeSlots(r) >= 1; break;
      case 8: go = v !== null && VEHICLES[v.type].kind === 'cycle' && !v.fault && moving; break;
      case 9: go = r.ob !== null || (moving && T === 'run' && !v); break;
      case 10: go = r.combat !== null; break;
      case 11: go = r.visiting !== null || (r.ob !== null && r.money > 40); break;
      case 12: go = r.ob !== null || sim.t > r.abilityAt + 40; break;
      case 13: go = r.energy < 52; break;
      case 14: go = moving || r.ob !== null; break;
    }
    if (go) sim.command(r.id, { t: 'ability' });
  }
  if (sim.t >= r.coopAt && W(r).coop > 0.15) {
    const mode = r.id === 3 ? T === 'swim' : r.id === 5 ? T === 'climb' : r.id === 10 ? r.combat !== null : r.id === 2 || r.id === 9 || r.id === 1 ? r.ob !== null : moving;
    if (mode && sim.racers.some((q) => q !== r && q.finishTime === null && (sim.allied(q, r) || (W(r).coop > 1 && r.rel[q.id] > 10)) && sim.isNear(q, r, 30))) sim.command(r.id, { t: 'coop' });
  }
}

function people(sim: RaceSim, r: Racer): void {
  if (sim.t < r.socialAt || sim.busy(r)) return;
  r.socialAt = sim.t + sim.rng.range(7, 15);
  const w = W(r);
  for (const q of sim.racers) {
    if (q === r || q.finishTime !== null) continue;
    if (canAid(sim, r, q) && r.energy > 45 && (sim.allied(q, r) || r.rel[q.id] + w.coop * 25 + r.mood * 8 > 24)) { if (sim.command(r.id, { t: 'aid', target: q.id })) return; }
    if (r.vehicle === null && canRide(sim, r, q) && (sim.allied(q, r) || r.rel[q.id] > 2 || w.vehicle > 1.1)) { if (sim.command(r.id, { t: 'ride', target: q.id })) return; }
  }
  const near = sim.racers.filter((q) => q !== r && q.finishTime === null && sim.isNear(q, r, 16));
  if (!near.length) return;
  // Two drivers may both be better off in the other's seat.
  const own = sim.vehicle(r.vehicle);
  if (own && !own.fault) for (const q of near) {
    if (!canSwap(sim, r, q)) continue;
    const theirs = sim.vehicle(q.vehicle)!, gain = vehicleValue(sim, r, theirs) - vehicleValue(sim, r, own), loss = vehicleValue(sim, q, own) - vehicleValue(sim, q, theirs);
    if (gain > 8 && loss > -3 && sim.command(r.id, { t: 'swap', target: q.id })) return;
  }
  if (w.coop > 0.5 && sim.rng.chance(0.4)) for (const q of near) if (!sim.allied(q, r) && r.rel[q.id] + w.coop * 6 > 10 && sim.command(r.id, { t: 'guide', target: q.id })) break;
  // Alliances get less attractive as the finish approaches.
  if (r.alliance === null && r.progress < 0.8 && sim.rng.chance(0.16 * w.coop)) {
    const q = near.filter((x) => x.alliance === null || x.rel[r.id] > 0).sort((a, b) => r.rel[b.id] - r.rel[a.id])[0];
    if (q && r.rel[q.id] > -10) { sim.command(r.id, { t: 'ally', target: q.id }); return; }
  }
  if (r.alliance !== null && r.progress > 0.93 && sim.rng.chance(0.3)) { sim.command(r.id, { t: 'unally' }); return; }
  if (w.aggression > 0.2 && r.energy > 45) {
    let best: { q: Racer; s: ReturnType<typeof stakesAgainst>[number]; score: number } | null = null;
    for (const q of near) {
      if (challengeBlock(sim, r, q) || (sim.allied(r, q) && w.aggression < 0.9) || r.rel[q.id] > 45) continue;
      const adv = combatScore(r) / combatScore(q);
      if (adv < 1.08 - w.aggression * 0.12) continue;
      for (const s of stakesAgainst(sim, r, q)) {
        let val = s.k === 'vehicle' ? vehicleValue(sim, r, sim.vehicle(s.id)!) * (r.vehicle === null ? 1 : 0.2) : s.k === 'item' ? ITEMS[s.item].price / 14 : s.k === 'money' ? s.amount / 6 : 0;
        val = val * (adv - 0.75) * 2.6 * w.aggression - 4 - Math.max(0, r.rel[q.id]) * 0.2;
        if (!best || val > best.score) best = { q, s, score: val };
      }
    }
    if (best && best.score > 1) {
      note(sim, r, 'Challenge', [{ label: `Challenge ${best.q.name}`, score: best.score }], best.q.name);
      sim.command(r.id, { t: 'challenge', target: best.q.id, stake: best.s });
      return;
    }
  }
  // Share spare food with a friend, or buy what is missing.
  if (w.coop > 0.5 && r.inv.length > 3) {
    const pal = near.find((q) => q.energy < 50 && r.rel[q.id] > 15);
    const spare = r.inv.find((s) => ITEMS[s.item].category === 'food');
    if (pal && spare && r.energy > 65) sim.command(r.id, { t: 'trade', target: pal.id, give: { item: spare.item } });
  } else if (r.energy < 50 && r.money > 60) {
    const seller = near.find((q) => q.inv.some((s) => ITEMS[s.item].restore?.energy));
    const it = seller?.inv.find((s) => ITEMS[s.item].restore?.energy);
    if (seller && it) sim.command(r.id, { t: 'trade', target: seller.id, give: { money: Math.min(r.money, Math.round(ITEMS[it.item].price * 1.4)) }, want: { item: it.item } });
  }
}

/** Steer toward useful pickups within easy reach. */
function steer(sim: RaceSim, r: Racer, e: MapEdge): void {
  if (sim.journey.on) { r.latGoal = drift(sim, r); return; }
  const p = sim.pickByEdge[r.edge].find((q) => !q.taken && q.s > r.s + 2 && q.s < r.s + 34);
  r.latGoal = p && (sim.freeSlots(r) > 0 || ITEMS[p.item].kind === 'equip') ? clamp(p.lat, -(e.half - 0.8), e.half - 0.8) : null;
}

function brokenDown(sim: RaceSim, r: Racer, v: VehicleInst): boolean {
  if (!v.fault) return false;
  const c = (cmd: Command) => sim.command(r.id, cmd);
  if (v.fault === 'nofuel' || v.fault === 'nobattery') {
    if (c({ t: 'refuel' })) return true;
    return discard(sim, r);
  }
  const o = repairOdds(sim, r, v);
  const value = vehicleValue(sim, r, { ...v, fault: null });
  const cost = o.time / Math.max(0.1, o.chance / 100);
  note(sim, r, 'Breakdown', [{ label: 'Repair', score: value - cost }, { label: 'Abandon', score: 0 }], value > cost + 4 ? 'Repair' : 'Abandon');
  if (value > cost + 4) return c({ t: 'repair' });
  return discard(sim, r);
}
/** Give up on a vehicle for good, so the same one is never claimed twice in a row. */
function discard(sim: RaceSim, r: Racer): boolean {
  if (r.vehicle !== null) r.rejected.add(r.vehicle);
  return sim.command(r.id, { t: 'exit' });
}

/** One decision step. The AI only ever acts through `sim.command`, exactly like a human player. */
export function aiThink(sim: RaceSim, r: Racer): void {
  if (sim.phase !== 'racing') return;
  rethink(sim, r);
  if (r.combat !== null) { abilities(sim, r); thinkItems(sim, r); return; }
  if (r.task) { if (r.id === 13 && r.task.act !== 'recovering') abilities(sim, r); return; }
  if (r.ride !== null) {
    const d = sim.racers[r.ride];
    // Hop off when the driver is stuck.
    if (d.ob && d.ob.fails > 1) sim.command(r.id, { t: 'exit' });
    upkeep(sim, r);
    return;
  }
  if (r.j.talk) { thinkRoad(sim, r); return; }
  // Nobody leaves a friend to fight alone.
  if (r.alliance !== null && !r.ob && !r.visiting && r.energy > 35) { const c = sim.combats.find((q) => [...q.a, ...q.b].some((i) => sim.allied(sim.racers[i], r))); if (c && sim.command(r.id, { t: 'joinfight', id: c.id })) return; }
  const v = sim.vehicle(r.vehicle);
  if (r.ob) {
    abilities(sim, r);
    if (sim.combats.length && !v) { const c = sim.combats.find((q) => q.ob === r.ob!.id && q.a.length < 3); if (c && (W(r).aggression + W(r).coop > 0.9)) { if (sim.command(r.id, { t: 'joinfight', id: c.id })) return; } }
    const busyHere = sim.racers.find((q) => q !== r && q.task?.data.k === 'obstacle' && q.task.data.ob === r.ob!.id && q.task.dur - q.task.t > 2);
    if (busyHere && (sim.allied(busyHere, r) || r.rel[busyHere.id] + W(r).coop * 28 + r.mood * 8 > 16)) { if (sim.command(r.id, { t: 'assist', target: busyHere.id })) return; }
    const o = sim.obstacles.find((q) => q.id === r.ob!.id);
    if (!o) { r.ob = null; return; }
    // A short breather beats a doomed attempt.
    if (r.resting) { if (r.energy < 48) return; sim.command(r.id, { t: 'rest', on: false }); }
    else if (r.energy < 18 && !r.inv.some((s) => ITEMS[s.item].restore?.energy)) { sim.command(r.id, { t: 'rest', on: true }); return; }
    upkeep(sim, r);
    if (r.task || thinkItems(sim, r)) return;
    const id = bestOption(sim, r, o);
    if (id) sim.command(r.id, { t: 'option', id });
    return;
  }
  if (r.visiting) { abilities(sim, r); if (!r.task) inBuilding(sim, r); return; }
  if (v && brokenDown(sim, r, v)) return;
  upkeep(sim, r);
  if (r.task) return;
  if (sim.journey.on) { thinkItems(sim, r); if (r.task || thinkRoad(sim, r)) return; }
  people(sim, r);
  if (sim.busy(r)) return;
  if (r.atNode !== null) {
    abilities(sim, r);
    if (r.resting && r.energy < 90) { paceAndRest(sim, r); return; }
    if (atNode(sim, r)) return;
    const next = chooseRoute(sim, r, r.atNode);
    if (next !== null) {
      sim.command(r.id, { t: 'route', edge: next });
      // On broken ground a slow vehicle is worse than running.
      if (v) { const e = sim.map.edges[next]; const pv = sim.parts(r, e, v, 2).total, pf = sim.parts(r, e, null, 2).total; if (pv > 0 && pv < pf * 0.96) discard(sim, r); }
    }
    return;
  }
  const near = sim.vehicles.find((q) => q.node < 0 && !q.fault && !r.rejected.has(q.id) && canTake(sim, r, q));
  if (near && r.vehicle === null && vehicleValue(sim, r, near) > 6 && sim.command(r.id, { t: 'take', id: near.id })) return;
  if (v) { const pv = sim.parts(r, undefined, v, 2).total, pf = sim.parts(r, undefined, null, 2).total; if (pv < pf * 0.9 && !v.fault) { const e = sim.edge(r); if (e.length - r.s > 40) { discard(sim, r); return; } } }
  steer(sim, r, sim.edge(r));
  paceAndRest(sim, r);
  abilities(sim, r);
}
