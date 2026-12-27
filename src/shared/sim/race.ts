import { ATTRS, ATTR_LABEL, type Attr, type AttrSet } from '../data/attributes';
import { BUILDINGS } from '../data/buildings';
import { CHARACTERS, type Effect } from '../data/characters';
import { EQUIP_SLOTS, ITEMS, ITEM_LIST, tierOf } from '../data/items';
import { TERRAIN } from '../data/terrain';
import { VEHICLES } from '../data/vehicles';
import { generateMap } from '../map/generate';
import { arrival, heldWay } from '../map/crossroads';
import { worldPos, poseAt, type Pose, GRID_STEP, gridLane } from '../map/geometry';
import type { GameMap, MapEdge } from '../map/types';
import { Rng, clamp, lerp, withA } from '../rng';
import * as actions from './actions';
import { aiThink, chooseRoute } from './ai';
import { stepCombat, combatCommand, joinFight } from './combat';
import * as social from './social';
import { addOf, attrOf, gearMul, hasFlag, mulOf, slotCount, speedParts, weightMultiplier, packWeight, carryLimit, PACE_DRAIN, WEATHER, type SpeedParts } from './formulas';
import { arriveAt, crossed, halted, running, settleBets, stepJourney, stepJourneyWorld, stopFor, width } from './journey';
import { hitTest, plays } from './journey/challenge';
import { choose, join, leave, meetById, talk } from './journey/encounters';
import { rise } from './journey/items';
import { airborne, exchange, jump, REACH, search, swerve } from './journey/move';
import { aim, drive, wrap, type Drive, type Motion, type Stick } from './motion';
import { guardian } from './journey/relations';
import { populate } from './journey/spawn';
import { newJourney, newJourneyWorld, type JourneyWorld } from './journey/state';
import { NPCS } from '../data/npcs';
import { JOURNEY } from '../data/encounters';
import { stepWorld, stepEncounters } from './world';
import type {
  ActivityId, Alliance, Combat, Command, FeedEvent, LogKind, Obstacle, Offer, Pace, Phase, Pickup, Racer, ShopLine, Task, VehicleInst, Weather,
} from './types';

export interface SimOptions {
  seed: number;
  /** Separate seed for race events, so the same island can host different stories. */
  raceSeed?: number;
  humans?: { racer: number; name?: string }[];
  countdown?: number;
  map?: GameMap;
  /** Things to find, people to meet and stories along the road. On unless switched off. */
  journey?: boolean;
}

export const RACERS = 15;

export class RaceSim {
  readonly map: GameMap;
  readonly rng: Rng;
  t: number;
  phase: Phase = 'countdown';
  racers: Racer[] = [];
  obstacles: Obstacle[] = [];
  obByEdge: Obstacle[][] = [];
  pickups: Pickup[] = [];
  pickByEdge: Pickup[][] = [];
  vehicles: VehicleInst[] = [];
  private vehById = new Map<number, VehicleInst>();
  shops = new Map<number, ShopLine[]>();
  /** Edge id to reopening time. */
  closed = new Map<number, number>();
  closedReason = new Map<number, string>();
  /** Hidden trails that are temporarily open to everybody. */
  openTrails = new Map<number, number>();
  weather: Weather = { id: 'clear', until: 120, intensity: 1 };
  fuelShortageUntil = 0;
  nextEvent = 55;
  /** Weather and disasters keep their distance from each other. */
  bigEventAt = 0;
  readonly journey: JourneyWorld;
  combats: Combat[] = [];
  alliances: Alliance[] = [];
  offers: Offer[] = [];
  feed: FeedEvent[] = [];
  ranking: number[] = [];
  /** Bumped whenever shared world objects change, so clients only receive what they need. */
  worldRev = 1;
  leader = -1;
  private leadAt = 0;
  private sampleAt = 10;
  private sampleRank: number[] = [];
  private uid = 1;
  private nightAnnounced = false;
  private pose: Pose = { x: 0, y: 0, tx: 1, ty: 0 };

  constructor(readonly opts: SimOptions) {
    this.map = opts.map ?? generateMap(opts.seed);
    this.rng = new Rng((opts.raceSeed ?? opts.seed * 7919 + 13) >>> 0);
    this.t = -(opts.countdown ?? 3);
    this.journey = newJourneyWorld(this.map.edges.length, opts.journey !== false);
    this.map.edges.forEach(() => { this.obByEdge.push([]); this.pickByEdge.push([]); });
    for (const o of this.map.obstacles) this.addObstacle(o.edge, o.s, o.type, o.diff, false);
    for (const p of this.map.pickups) this.addPickup(p.edge, p.s, p.lat, p.item);
    for (const v of this.map.vehicles) {
      const veh = this.addVehicle(v.type, v.node, -1, 0);
      veh.dur = veh.maxDur * v.condition;
      veh.fuel = this.rng.range(0.35, 1);
      // Whoever left it here did not always empty the boot.
      if (VEHICLES[v.type].storage && this.rng.chance(0.3)) veh.cargo.push({ item: actions.randomLoot(this, 0.3).id, qty: 1, lvl: 1 });
      if (v.broken) veh.fault = this.rng.pick(VEHICLES[v.type].kind === 'motor' ? ['flat', 'mechanical', 'overheat'] as const : VEHICLES[v.type].kind === 'cycle' ? ['flat', 'chain'] as const : ['terrain'] as const);
    }
    for (const n of this.map.nodes) for (const b of n.buildings) this.stockBuilding(n.id, b.id, b.type);
    if (this.journey.on) populate(this);
    for (let i = 0; i < RACERS; i++) this.racers.push(this.makeRacer(i));
    for (const h of opts.humans ?? []) {
      const r = this.racers[h.racer];
      r.human = true; r.ai = false;
      if (h.name) r.name = h.name;
    }
    this.ranking = this.racers.map((r) => r.id);
    this.sampleRank = this.racers.map((r) => r.rank);
  }

  // --- Construction helpers -------------------------------------------------
  id(): number { return this.uid++; }

  private makeRacer(id: number): Racer {
    const c = CHARACTERS[id];
    // Shuffled starting lanes across the wide opening road.
    const lane = gridLane(id);
    const zero = Object.fromEntries(ATTRS.map((a) => [a, 0])) as AttrSet;
    return {
      id, name: c.name, human: false, ai: true, connected: true,
      base: { ...c.attrs }, start: { ...c.attrs }, practice: zero, mods: [],
      energy: 100, wind: 100, hunger: 88, hydration: 90, fatigue: 0, morale: 65, balance: 100, xp: 0, level: 1, points: 0,
      money: 130 + Math.round(c.attrs.negotiation * 0.5), inv: [], equip: {}, itemCd: {}, gear: null, rejected: new Set(),
      vehicle: null, ride: null, edge: this.map.nodes[this.map.start].out[0], s: 0, lat: lane * GRID_STEP, lane: lane / 7.5, latGoal: null,
      atNode: null, next: null, passed: [], pace: 2, sprint: false, resting: false, restTime: 0, input: { x: 0, y: 0 }, autoMove: true, brake: false, speed: 0,
      body: { vs: 0, vl: 0, face: 0, swing: 0, steerAt: -9, inputs: 0, reachUntil: 0, fx: 0, fy: 0, dodge: 0 },
      task: null, combat: null, ob: null, visiting: null, planVisit: null, waitSince: 0,
      known: new Set(), scouted: new Set(), used: {},
      abilityAt: 0, abilityUses: c.ability.uses ?? -1, coopAt: 0,
      protectedUntil: 45, challengeAt: 60 + this.rng.range(0, 60), socialAt: 8 + this.rng.range(0, 25), encounterAt: this.rng.range(60, 160), turnbackAt: 0, fightTech: true,
      rel: Array.from({ length: RACERS }, () => 0), memory: [], alliance: null,
      crossings: { mountain: 0, river: 0 }, checkpoint: 0, splits: [], progress: 0, rank: id + 1, finishTime: null,
      stats: { distance: 0, vehicles: 0, combatWins: 0, combatLosses: 0, obstacles: 0, failures: 0, items: 0, attrGains: 0, coop: 0, restTime: 0, moneyEarned: 0, shortcuts: 0, bestRank: 15, worstRank: 1, overtakes: 0, repairs: 0, rescues: 0, buildings: 0, recoveries: 0, encounters: 0, dodges: 0, stumbles: 0 },
      log: [], lastCmd: 0, aiNext: this.rng.range(0.1, 0.9), mood: this.rng.range(-1, 1), decisions: [], rep: 0, strategy: 'steady', strategyAt: 60 + this.rng.range(0, 20), opening: null,
      j: newJourney(this.journey.on ? this.rng.range(28, 60) : Infinity),
    };
  }

  addObstacle(edge: number, s: number, type: string, diff: number, dynamic: boolean, dur = Infinity): Obstacle {
    const o: Obstacle = { id: this.id(), edge, s, type, diff, cleared: false, by: -1, dynamic, until: this.t + dur, seen: dynamic };
    this.obstacles.push(o);
    this.obByEdge[edge].push(o);
    this.obByEdge[edge].sort((a, b) => a.s - b.s);
    this.worldRev++;
    return o;
  }
  addPickup(edge: number, s: number, lat: number, item: string, drop = false): Pickup {
    const p: Pickup = { id: this.id(), edge, s, lat, item, taken: false, drop };
    this.pickups.push(p);
    this.pickByEdge[edge].push(p);
    this.worldRev++;
    return p;
  }
  addVehicle(type: VehicleInst['type'], node: number, edge: number, s: number): VehicleInst {
    const d = VEHICLES[type];
    const v: VehicleInst = { id: this.id(), type, node, edge, s, lat: this.rng.range(-0.8, 0.8), driver: -1, passengers: [], dur: d.durability, maxDur: d.durability, fuel: 1, fault: null, tune: 1, tires: false, price: 0, shop: -1, usedBy: [], cargo: [] };
    this.vehicles.push(v);
    this.vehById.set(v.id, v);
    this.worldRev++;
    return v;
  }

  stockBuilding(node: number, b: number, type: keyof typeof BUILDINGS): void {
    const d = BUILDINGS[type];
    if (d.stock) {
      const lines: ShopLine[] = [];
      const pool = ITEM_LIST.filter((i) => d.stock!.cats.includes(i.category) && tierOf(i.rarity) < 4 && i.price > 6);
      const w = { common: 6, uncommon: 4, rare: 1.6, epic: 0.5, legendary: 0, mythical: 0 };
      for (let k = 0; k < d.stock.count; k++) {
        const it = this.rng.weighted(pool.filter((i) => !lines.some((l) => l.item === i.id)), (i) => w[i.rarity]);
        lines.push({ item: it.id, price: Math.round(it.price * this.rng.range(0.85, 1.2)), qty: it.kind === 'consumable' ? this.rng.int(3, 6) : this.rng.int(1, 2) });
      }
      this.shops.set(b, lines);
    }
    if (d.vehicles) for (let k = 0; k < d.vehicles.count; k++) {
      const v = this.addVehicle(this.rng.pick(d.vehicles.ids), node, -1, 0);
      v.price = Math.round(VEHICLES[v.type].price * this.rng.range(0.75, 1.1));
      v.shop = b;
    }
  }

  vehicle(id: number | null): VehicleInst | null { return id === null ? null : this.vehById.get(id) ?? null; }
  edge(r: Racer): MapEdge { return this.map.edges[r.edge]; }

  /** World position of a racer. */
  posOf(r: Racer): Pose { return worldPos(this.edge(r), r.s, r.lat, { x: 0, y: 0, tx: 1, ty: 0 }); }

  /** The node a racer is standing at or within reach of. */
  nearNode(r: Racer, reachM = 26): number | null {
    if (r.atNode !== null) return r.atNode;
    const e = this.edge(r);
    if (e.length - r.s < reachM) return e.to;
    if (r.s < reachM && e.from !== this.map.start) return e.from;
    return null;
  }
  distance(a: Racer, b: Racer): number {
    const p = this.posOf(a), q = this.posOf(b);
    return Math.hypot(p.x - q.x, p.y - q.y);
  }
  isNear(a: Racer, b: Racer, m = 18): boolean {
    if (a.atNode !== null && a.atNode === b.atNode) return true;
    return this.distance(a, b) <= m;
  }
  allied(a: Racer, b: Racer): boolean { return a.alliance !== null && a.alliance === b.alliance; }
  busy(r: Racer): boolean { return r.finishTime !== null || r.task !== null || r.combat !== null || r.ride !== null || r.j.talk !== null; }

  // --- Reporting ------------------------------------------------------------
  log(r: Racer, kind: LogKind, text: string): void {
    r.log.push({ t: this.t, kind, text });
    if (r.log.length > 60) r.log.shift();
  }
  news(kind: FeedEvent['kind'], text: string, racer = -1, extra: { x?: number; y?: number; big?: boolean } = {}): void {
    let { x, y } = extra;
    if (x === undefined && racer >= 0) { const p = this.posOf(this.racers[racer]); x = p.x; y = p.y; }
    this.feed.push({ id: this.id(), t: this.t, text, kind, racer, x, y, big: extra.big });
    if (this.feed.length > 160) this.feed.splice(0, this.feed.length - 160);
  }

  // --- Growth ---------------------------------------------------------------
  gainXp(r: Racer, n: number): void {
    r.xp += n;
    while (r.xp >= r.level * 100) {
      r.level++; r.points++;
      this.log(r, 'attr', `Reached level ${r.level} and gained an enhancement point`);
    }
  }
  improve(r: Racer, a: Attr, n: number, why: string): void {
    const before = r.base[a];
    r.base[a] = clamp(before + n, 1, 100);
    const d = r.base[a] - before;
    if (!d) return;
    if (d > 0) r.stats.attrGains += d;
    this.log(r, 'attr', `${ATTR_LABEL[a]} ${d > 0 ? '+' : ''}${Math.round(d)} (${why})`);
    if (Math.abs(d) >= 5) this.news('attr', `${r.name}'s ${ATTR_LABEL[a].toLowerCase()} has ${d > 0 ? 'increased' : 'dropped'} by ${Math.abs(Math.round(d))}.`, r.id);
  }
  practise(r: Racer, a: Attr, n: number): void {
    r.practice[a] += n;
    if (r.practice[a] >= 1) {
      const k = Math.floor(r.practice[a]);
      r.practice[a] -= k;
      this.improve(r, a, k, 'practice');
    }
  }
  addMod(r: Racer, key: string, value: number, dur: number, label: string, good: boolean): void {
    const same = r.mods.find((m) => m.key === key && m.label === label);
    if (same) { same.until = this.t + dur; same.value = value; } else r.mods.push({ key, value, until: this.t + dur, label, good });
  }
  applyEffects(r: Racer, effects: Effect[] | undefined, label: string): void {
    for (const e of effects ?? []) this.addMod(r, e.key, e.value, e.dur, label, e.key === 'drain' || e.key === 'price' ? e.value < 1 : e.value > (e.key.startsWith('mul') ? 1 : 0));
  }
  restore(r: Racer, v: Partial<Record<'energy' | 'hunger' | 'hydration' | 'fatigue' | 'morale' | 'wind' | 'balance', number>> | undefined): void {
    if (!v) return;
    for (const k in v) {
      const key = k as keyof typeof v;
      r[key] = clamp(r[key] + v[key]!, 0, 100);
    }
  }
  /** Spend energy outside movement. Never drops below 1, only movement triggers recovery. */
  spend(r: Racer, n: number): void { r.energy = clamp(r.energy - n, n > 0 ? Math.min(1, r.energy) : 0, 100); }

  startTask(r: Racer, act: ActivityId, label: string, dur: number, data: Task['data']): void {
    r.task = { act, label, t: 0, dur: Math.max(0.05, dur), data };
    r.speed = 0;
    r.resting = false;
  }

  recover(r: Racer): void {
    if (rise(this, r)) return;
    r.stats.recoveries++;
    const v = this.vehicle(r.vehicle);
    if (v) v.passengers.length && actions.ejectPassengers(this, v);
    // Somebody who made good friends on the way is not left lying there.
    const friend = guardian(r);
    if (friend) this.log(r, 'coop', `${NPCS[friend.npc].names[friend.face]} is there and helps you up`);
    this.startTask(r, 'recovering', 'Recovering from exhaustion', (15 - attrOf(r, 'recovery') * 0.07) * (friend ? 0.55 : 1), { k: 'recover' });
    this.log(r, 'rest', 'Ran out of energy and collapsed for a moment');
    this.news('race', `${r.name} is exhausted and needs to recover.`, r.id);
  }

  // --- Main loop ------------------------------------------------------------
  step(dt: number): void {
    if (this.phase === 'finished') return;
    this.t += dt;
    if (this.phase === 'countdown') {
      if (this.t < 0) return;
      this.phase = 'racing';
      this.news('race', 'The Great Wild Race has started. Fifteen racers, one lighthouse.', -1, { big: true });
    }
    stepWorld(this, dt);
    if (this.journey.on) stepJourneyWorld(this, dt);
    if (!this.nightAnnounced && this.t > DAY_NIGHTFALL) { this.nightAnnounced = true; this.news('world', 'Night is falling. Flashlights will help.', -1, { big: true }); }
    for (const r of this.racers) {
      if (r.finishTime !== null) continue;
      r.gear = null;
      this.stepCondition(r, dt);
      if (r.ai && this.t >= r.aiNext) { r.aiNext = this.t + 0.45 + this.rng.next() * 0.6; aiThink(this, r); }
      if (this.journey.on) stepJourney(this, r, dt);
      if (r.task) this.stepTask(r, dt); else this.stepMove(r, dt);
      if (r.finishTime === null) stepEncounters(this, r);
    }
    for (const c of [...this.combats]) stepCombat(this, c, dt);
    social.stepOffers(this);
    this.stepRanking();
  }

  private stepCondition(r: Racer, dt: number): void {
    if (r.mods.length) {
      const now = this.t;
      if (r.mods.some((m) => m.until <= now)) r.mods = r.mods.filter((m) => m.until > now);
    }
    const W = WEATHER[this.weather.id];
    r.hunger = Math.max(0, r.hunger - 0.052 * dt);
    r.hydration = Math.max(0, r.hydration - 0.078 * dt * lerp(1, W.thirst, W.key ? gearMul(r, W.key) : 1));
    r.morale += (58 + (15 - r.rank) * 0.7 - r.morale) * 0.004 * dt;
    if (r.combat === null) r.balance = Math.min(100, r.balance + 3.2 * dt);

    const moving = r.speed > 0.2 && !r.task;
    if (r.resting && !r.task && r.ride === null && !moving) {
      r.restTime += dt; r.stats.restTime += dt;
      const ramp = clamp(0.3 + r.restTime * 0.18, 0.3, 1);
      r.energy = Math.min(100, r.energy + (1.6 + attrOf(r, 'recovery') * 0.011) * (1 - r.fatigue * 0.005) * ramp * dt);
      r.fatigue = Math.max(0, r.fatigue - 0.22 * dt);
      r.wind = Math.min(100, r.wind + 9 * dt);
      if (!r.ai && r.energy >= 99.5) r.resting = false;
    } else {
      r.restTime = 0;
      if (!moving) {
        const passenger = r.ride !== null;
        if (!r.task || r.task.data.k === 'building') r.energy = Math.min(100, r.energy + (passenger ? 0.45 : 0.22) * dt);
        if (r.task && r.task.act === 'resting') r.stats.restTime += dt;
        r.fatigue = Math.max(0, r.fatigue - (passenger ? 0.06 : 0.03) * dt);
        r.wind = Math.min(100, r.wind + 7 * dt);
      }
    }
  }

  parts(r: Racer, edge = this.edge(r), veh = this.vehicle(r.vehicle), pace = this.paceOf(r), energy?: number): SpeedParts {
    const ally = (TERRAIN[edge.terrain].mode === 'climb' || TERRAIN[edge.terrain].mode === 'swim') && r.alliance !== null
      && this.racers.some((q) => q !== r && this.allied(q, r) && q.edge === r.edge && Math.abs(q.s - r.s) < 25);
    return speedParts(r, { terrain: edge.terrain, weather: this.weather, time: this.t, pace, vehicle: veh, allyNear: ally, energy });
  }
  paceOf(r: Racer): Pace {
    if ((r.sprint || r.pace === 4) && r.wind > 0.5) return 4;
    return Math.min(3, r.pace) as Pace;
  }

  /** What the player asks the body to do, seen from the road. Nobody steers a racer whose hands are busy. */
  stickOf(r: Racer): Stick {
    if (r.ai || r.resting || (running(r) && plays(r)) || (!r.input.x && !r.input.y)) return { x: 0, y: 0 };
    const k = aim(r.input.x, r.input.y);
    if (r.input.road) return k;
    const p = poseAt(this.edge(r), r.s, this.pose);
    return { x: -k.x * p.ty + k.y * p.tx, y: k.x * p.tx + k.y * p.ty };
  }
  /** What the body of a racer can do at this moment. The page of a player reckons with the same numbers, so that it can show their racer without delay. */
  driveOf(r: Racer, P: SpeedParts, veh = this.vehicle(r.vehicle)): Drive {
    const e = this.edge(r), T = TERRAIN[e.terrain], d = veh && T.vehicles ? VEHICLES[veh.type] : null, engine = d?.kind === 'motor', W = this.weather, wet = W.id === 'rain' || W.id === 'storm' || W.id === 'snow' ? 0.18 * W.intensity : 0;
    let goal: number | null = null;
    if (r.ai || r.latGoal !== null || this.t < 4) goal = r.latGoal ?? r.lane * (e.half - 1);
    // Left alone, auto-run finds its way back from the verge to the road.
    else if (this.journey.on && r.autoMove && Math.abs(r.lat) > e.half - 0.8) goal = Math.sign(r.lat) * (e.half - 0.9);
    return {
      kind: d ? d.kind : T.mode === 'swim' ? 'swim' : T.mode === 'climb' ? 'climb' : 'foot', top: P.total + (this.t < r.body.reachUntil ? REACH : 0), grip: clamp(T.grip - wet + (veh?.tires ? 0.15 : 0), 0.12, 1),
      skill: d ? clamp(0.5 + (attrOf(r, d.skill) - d.handling) / 70, 0, 1) : 1, accel: d?.accel ?? 0, radius: d?.turn ?? 0, auto: !r.resting && (r.ai || r.autoMove || running(r)), brake: r.brake,
      wide: this.journey.on ? width(this, r, engine) : e.half - 0.6, half: e.half, push: r.j.air && airborne(this, r) ? r.j.air.side * 5.5 : 0, goal,
    };
  }

  private stepMove(r: Racer, dt: number): void {
    const b = r.body;
    b.swing *= Math.exp(-dt / 0.07);
    if (r.combat !== null || r.ride !== null || r.ob || r.visiting || halted(r)) { r.speed = 0; this.waitCheck(r); return; }
    const k = this.stickOf(r), manual = k.x !== 0 || k.y !== 0;
    if (r.atNode !== null) {
      if (!this.leaveNode(r, r.input.x !== 0 || r.input.y !== 0)) { r.speed = 0; this.waitCheck(r); return; }
    }
    // Whoever lets go comes to a stop over a step or two, or rolls out on wheels.
    if ((r.resting || (!manual && !r.autoMove && !r.ai && !running(r))) && r.speed < 0.06) { r.speed = 0; if (!r.resting) this.waitCheck(r); return; }

    let veh = this.vehicle(r.vehicle);
    // Whatever happened before, nobody ever sits in a vehicle that cannot move on this road.
    if (veh && !actions.canDrive(this, r, veh)) { this.log(r, 'vehicle', `Left the ${VEHICLES[veh.type].name.toLowerCase()}: it cannot drive on this road`); actions.leaveVehicle(this, r); veh = null; }
    const pace = this.paceOf(r);
    const P = this.parts(r, undefined, veh, pace);
    if (P.total <= 0.01) { r.speed = 0; this.waitCheck(r); return; }
    const e = this.edge(r);
    // Whatever slowed the racer down since the last step slowed them in every direction.
    const was = Math.hypot(b.vs, b.vl), kept = was > 1e-3 ? r.speed / was : 0, m: Motion = { s: r.s, lat: r.lat, vs: was > 1e-3 ? b.vs * kept : r.speed, vl: b.vl * kept, face: b.face };
    drive(m, k, this.driveOf(r, P, veh), dt);
    b.vs = m.vs; b.vl = m.vl; b.face = m.face; r.lat = m.lat; r.speed = Math.hypot(m.vs, m.vl);

    let ds = m.s - r.s;
    const from = r.s;
    // Stop at the next unresolved obstacle.
    if (ds > 0) {
      if (this.journey.on) {
        const wall = this.obByEdge[r.edge].find((o) => !o.cleared && o.s > from && !r.passed.includes(o.id));
        const at = stopFor(this, r, from, Math.min(from + ds, wall ? wall.s : Infinity));
        if (at !== null) { r.s = at; this.moved(r, at - from, dt, P, veh, pace); if (!r.task) arriveAt(this, r, at); return; }
      }
      for (const o of this.obByEdge[r.edge]) {
        if (o.cleared || o.s <= from || r.passed.includes(o.id)) continue;
        if (o.s <= from + ds) { ds = o.s - from; r.s = o.s; this.moved(r, ds, dt, P, veh, pace); actions.meetObstacle(this, r, o); return; }
        break;
      }
    }
    r.s = Math.max(0, from + ds);
    if (r.s === 0 && b.vs < 0) { b.vs = 0; r.speed = Math.abs(b.vl); }
    this.moved(r, Math.abs(r.s - from), dt, P, veh, pace);
    if (r.task) return;
    this.collect(r, from, r.s);
    if (this.journey.on && r.s > from) { crossed(this, r, from, r.s); if (r.task) return; }
    if (r.s >= e.length) {
      const extra = r.s - e.length;
      r.s = e.length;
      this.arrive(r, e, extra / Math.max(0.5, r.speed));
    }
  }

  /** Costs and training that come with covering ground. */
  private moved(r: Racer, ds: number, dt: number, P: SpeedParts, veh: VehicleInst | null, pace: Pace): void {
    r.stats.distance += ds;
    const T = TERRAIN[this.edge(r).terrain];
    const hard = 1.25 - attrOf(r, 'stamina') * 0.005;
    const need = (r.hunger < 25 ? 1.25 : 1) * (r.hydration < 25 ? 1.3 : 1) * lerp(1, 2 - weightMultiplier(r), 1);
    const drainMod = mulOf(r, 'drain');
    if (P.mode === 'drive') {
      r.energy = Math.min(100, r.energy + 0.1 * dt);
      r.wind = Math.min(100, r.wind + 6 * dt);
      r.fatigue = Math.max(0, r.fatigue - 0.01 * dt);
      this.practise(r, 'driving', dt / 45);
    } else {
      const tireless = hasFlag(r, 'tireless');
      let drain = 0.2 * PACE_DRAIN[pace] * T.drain * hard * need * drainMod;
      if (P.mode === 'cycle') { drain *= hasFlag(r, 'freeCycle') ? 0 : veh && VEHICLES[veh.type].energy === 'battery' ? 0.35 : 0.62; this.practise(r, 'cycling', dt / 45); }
      else if (P.mode === 'board') { drain *= 0.6; this.practise(r, 'agility', dt / 90); }
      else if (P.mode === 'swim') { drain *= gearMul(r, 'swimdrain'); r.hydration = Math.min(100, r.hydration + 0.35 * dt); this.practise(r, 'swimming', dt / 22); }
      else if (P.mode === 'climb') this.practise(r, 'climbing', dt / 30);
      else { this.practise(r, 'speed', dt / 330); this.practise(r, 'stamina', dt / 420); }
      if (tireless) drain = 0;
      r.energy = Math.max(0, r.energy - drain * dt);
      r.fatigue = Math.min(100, r.fatigue + 0.016 * [0, 0.2, 1, 2.1, 4.2][pace] * (1.3 - attrOf(r, 'recovery') * 0.006) * dt);
      const sprintCost = 8.6 - attrOf(r, 'stamina') * 0.045;
      r.wind = clamp(r.wind + (pace === 4 ? (tireless ? 0 : -sprintCost) : pace === 3 ? 0.4 : pace === 2 ? 2.4 : 6) * dt, 0, 100);
      if (r.energy <= 0) { this.recover(r); return; }
    }
    if (veh) actions.wearVehicle(this, r, veh, ds, dt);
    if (veh) for (const p of veh.passengers) { const q = this.racers[p]; q.edge = r.edge; q.s = r.s; q.lat = r.lat; q.stats.distance += ds; }
  }

  private collect(r: Racer, a: number, b: number): void {
    const list = this.pickByEdge[r.edge];
    if (!list.length) return;
    const lo = Math.min(a, b) - 0.6, hi = Math.max(a, b) + 0.6;
    for (const p of list) {
      if (p.taken || p.s < lo || p.s > hi || Math.abs(p.lat - r.lat) > 1.7) continue;
      const v = this.vehicle(r.vehicle);
      if (v && VEHICLES[v.type].kind === 'motor' && r.speed > 13) continue;
      if (!actions.addItem(this, r, p.item, 1)) continue;
      p.taken = true;
      this.worldRev++;
      const d = ITEMS[p.item];
      this.log(r, 'item', `Picked up ${d.name}`);
      if (tierOf(d.rarity) >= 3) this.news('item', `${r.name} has obtained ${withA(d.rarity)} item: ${d.name}.`, r.id, { big: tierOf(d.rarity) >= 4 });
    }
  }

  private arrive(r: Racer, e: MapEdge, late: number): void {
    const n = this.map.nodes[e.to];
    r.atNode = n.id;
    r.waitSince = this.t;
    if (e.hidden) { r.stats.shortcuts++; this.log(r, 'route', `Came out of the hidden trail at ${n.name}`); }
    if (e.crossing) {
      r.crossings[e.crossing]++;
      this.gainXp(r, 20);
      this.log(r, 'route', e.crossing === 'mountain' ? `Completed mountain crossing ${r.crossings.mountain}` : `Swam across the river at ${n.name}`);
    }
    if (n.checkpoint > r.checkpoint) { r.checkpoint = n.checkpoint; r.splits.push(this.t); this.gainXp(r, 8); }
    if (this.journey.on && n.checkpoint) settleBets(this, r);
    if (n.checkpoint) this.log(r, 'route', `Checkpoint ${n.checkpoint}: ${n.name}`); else this.log(r, 'route', `Reached ${n.name}`);
    const v = this.vehicle(r.vehicle);
    if (v) for (const p of [...v.passengers]) {
      const q = this.racers[p];
      if (n.checkpoint > q.checkpoint) { q.checkpoint = n.checkpoint; q.splits.push(this.t); }
    }
    if (n.id === this.map.finish) { this.finish(r, this.t - late); return; }
    actions.scoutFrom(this, r, n.id);
    if (r.planVisit !== null) { const b = r.planVisit; r.planVisit = null; actions.enterBuilding(this, r, b); return; }
    if (!r.ai) this.leaveNode(r, r.input.x !== 0 || r.input.y !== 0);
  }

  /** Start along the chosen road. Returns false while the racer still has to decide. */
  private leaveNode(r: Racer, manual: boolean): boolean {
    const n = this.map.nodes[r.atNode!];
    const exits = this.exits(r, n.id);
    if (r.next !== null && !exits.includes(r.next)) r.next = null;
    // The road the held direction stands for. Two keys never go down at exactly the same moment, so a direction counts once it has been held for a blink.
    if (r.next === null && manual && !r.ai && this.t - r.body.steerAt > CHORD) { const c = this.edge(r); r.next = heldWay(this.map, n.id, c.to === n.id ? c.id : null, exits, r.input.x, r.input.y, r.input.road === true); }
    if (r.next === null && exits.length === 1 && (r.ai || r.autoMove)) r.next = exits[0];
    if (r.next === null) {
      // Humans get time to think, then the racer follows their own instincts.
      if (!r.ai && r.autoMove && this.t - r.waitSince > 15) r.next = chooseRoute(this, r, n.id);
      if (r.next === null) return false;
    }
    this.depart(r, r.next);
    return true;
  }

  /** Roads a racer may take from a node right now. */
  exits(r: Racer, node: number): number[] {
    const out = this.map.nodes[node].out.filter((ei) => !this.closed.has(ei) && (!this.map.edges[ei].hidden || r.known.has(ei) || this.openTrails.has(ei)));
    // Validation guarantees an open road, but never rely on it for the last step.
    return out.length ? out : this.map.nodes[node].out.filter((ei) => !this.map.edges[ei].hidden);
  }

  depart(r: Racer, ei: number): void {
    const e = this.map.edges[ei];
    const v = this.vehicle(r.vehicle);
    if (v && (!TERRAIN[e.terrain].vehicles || !VEHICLES[v.type].terrain[e.terrain])) {
      this.log(r, 'vehicle', `Left the ${VEHICLES[v.type].name.toLowerCase()} at ${this.map.nodes[e.from].name}: ${TERRAIN[e.terrain].name.toLowerCase()} ahead`);
      const riders = [...v.passengers];
      actions.leaveVehicle(this, r);
      for (const q of riders) { this.racers[q].atNode = e.from; this.racers[q].waitSince = this.t; }
    }
    // The body keeps looking where it looked, and turns into the new road with its next steps.
    const look = arrival(this.map, e.from, this.edge(r).to === e.from ? r.edge : null), p = poseAt(e, 0, this.pose);
    r.body.swing = wrap(look + r.body.face + r.body.swing - Math.atan2(p.ty, p.tx)); r.body.face = 0; r.body.vs = r.speed; r.body.vl = 0;
    r.edge = ei; r.s = 0; r.atNode = null; r.next = null; r.passed = []; r.latGoal = null;
    r.lat = clamp(r.lat, -(e.half - 0.6), e.half - 0.6);
    const v2 = this.vehicle(r.vehicle);
    if (v2) for (const p of v2.passengers) { const q = this.racers[p]; q.edge = ei; q.s = 0; q.atNode = null; q.next = null; q.passed = []; q.opening ??= e.route; }
    r.opening ??= e.route;
    if (e.route) { this.log(r, 'route', `Took Route ${e.route}: ${e.name.replace(/^Route .: /, '')}`); } else this.log(r, 'route', `Took ${e.name}`);
  }

  /** Humans who walk away from the keyboard never hold up their own race. */
  private waitCheck(r: Racer): void {
    if (r.ai) return;
    if (this.t - r.lastCmd > IDLE_LIMIT) { this.command(r.id, { t: 'autopilot', on: true }); this.log(r, 'event', 'Autopilot took over after a long pause'); return; }
    if (!r.autoMove) return;
    if (r.visiting && !r.task && this.t - r.waitSince > 60) r.visiting = null;
    if (r.ob && !r.task && this.t - r.ob.since > 22) actions.autoOption(this, r);
    const v = this.vehicle(r.vehicle);
    if (v && v.fault && !r.task && r.combat === null && !r.ob && !r.visiting && this.t - r.waitSince > 20) actions.leaveVehicle(this, r);
  }

  private finish(r: Racer, at: number): void {
    r.finishTime = at;
    r.progress = 1;
    r.speed = 0;
    r.task = null;
    r.j.talk = null; r.j.test = null; r.j.plan = null;
    if (r.alliance !== null) social.leaveAlliance(this, r, true);
    const place = this.racers.filter((q) => q.finishTime !== null && (q.finishTime < at || (q.finishTime === at && q.id <= r.id))).length;
    r.rank = place;
    this.log(r, 'finish', `Rang the golden bell in place ${place}`);
    this.news('finish', place === 1 ? `${r.name} rings the golden bell and wins The Great Wild Race!` : `${r.name} reaches the Golden Lighthouse in place ${place}.`, r.id, { big: place <= 3 });
    if (this.racers.every((q) => q.finishTime !== null)) {
      this.stepRanking();
      this.phase = 'finished';
      this.news('race', 'All fifteen racers have reached the Golden Lighthouse.', -1, { big: true });
    }
  }

  private stepTask(r: Racer, dt: number): void {
    const k = r.task!;
    r.speed = 0;
    if (r.combat !== null) return;
    k.t += dt;
    if (k.t >= k.dur) { r.task = null; actions.completeTask(this, r, k); }
  }

  private stepRanking(): void {
    for (const r of this.racers) {
      if (r.finishTime !== null) continue;
      const e = this.edge(r), a = this.map.nodes[e.from].progress, b = this.map.nodes[e.to].progress;
      r.progress = lerp(a, b, r.s / e.length);
    }
    this.ranking.sort((x, y) => {
      const a = this.racers[x], b = this.racers[y];
      if (a.finishTime !== null || b.finishTime !== null) return (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity) || x - y;
      return b.progress - a.progress || a.rank - b.rank;
    });
    this.ranking.forEach((id, i) => { this.racers[id].rank = i + 1; });
    if (this.t > 25) for (const r of this.racers) { if (r.finishTime === null || r.rank) { r.stats.bestRank = Math.min(r.stats.bestRank, r.rank); r.stats.worstRank = Math.max(r.stats.worstRank, r.rank); } }
    const lead = this.ranking[0];
    if (lead !== this.leader && this.t > 25 && this.t > this.leadAt + 9 && this.racers[lead].finishTime === null) {
      if (this.leader >= 0) this.news('race', `${this.racers[lead].name} takes the lead from ${this.racers[this.leader].name}.`, lead);
      this.leader = lead; this.leadAt = this.t;
    }
    if (this.t >= this.sampleAt) {
      this.sampleAt = this.t + 8;
      for (const r of this.racers) {
        const gain = this.sampleRank[r.id] - r.rank;
        this.sampleRank[r.id] = r.rank;
        if (r.finishTime !== null || this.t < 30) continue;
        if (gain > 0) { r.stats.overtakes += gain; this.log(r, 'overtake', `Moved up to place ${r.rank}`); }
        if (gain >= 3) this.news('race', `${r.name} has overtaken ${NUM[gain] ?? gain} competitors.`, r.id);
      }
    }
  }

  /** Shortest visible distance left. */
  remaining(r: Racer): number {
    if (r.finishTime !== null) return 0;
    const e = this.edge(r);
    return e.length - r.s + this.map.nodes[e.to].toFinish;
  }

  activity(r: Racer): { act: ActivityId; label: string } {
    if (this.phase === 'countdown') return { act: 'ready', label: 'Ready' };
    if (r.finishTime !== null) return { act: 'finished', label: 'Finished' };
    if (r.combat !== null) return { act: 'fighting', label: 'Fighting' };
    if (r.task) return { act: r.task.act, label: r.task.label };
    if (r.j.talk) { const m = meetById(this, r.j.talk.meet), enc = m && JOURNEY[m.enc]; return { act: 'talking', label: enc?.npc ? `With ${NPCS[enc.npc].names[m!.face]}` : enc?.name ?? 'Talking' }; }
    if (r.j.test?.why === 'stash') return { act: 'puzzle', label: 'Picking a lock' };
    if (airborne(this, r)) return { act: 'jumping', label: 'Jumping' };
    if (r.ride !== null) return { act: 'riding', label: `Riding with ${this.racers[r.ride].name}` };
    if (r.ob) return { act: 'choosing', label: 'Facing an obstacle' };
    if (r.visiting) return { act: 'shopping', label: 'Looking around' };
    const v = this.vehicle(r.vehicle);
    if (v && v.fault && r.speed < 0.2) return { act: 'stranded', label: 'Broken down' };
    if (r.resting) return { act: 'resting', label: 'Resting' };
    if (r.atNode !== null && r.speed < 0.2) return { act: 'choosing', label: 'Choosing a route' };
    const T = TERRAIN[this.edge(r).terrain];
    if (T.mode === 'swim') return { act: 'swimming', label: 'Swimming' };
    if (T.mode === 'climb') return { act: 'climbing', label: 'Climbing' };
    if (T.mode === 'steps') return { act: 'stairs', label: 'Climbing the 999 steps' };
    if (v) return VEHICLES[v.type].kind === 'cycle' ? { act: 'cycling', label: 'Cycling' } : { act: 'driving', label: VEHICLES[v.type].kind === 'board' ? 'Skating' : 'Driving' };
    if (r.speed < 0.2) return { act: 'choosing', label: 'Standing still' };
    const p = this.paceOf(r);
    return p === 4 ? { act: 'sprinting', label: 'Sprinting' } : p === 1 ? { act: 'walking', label: 'Walking' } : { act: 'running', label: p === 3 ? 'Running fast' : 'Running' };
  }

  // --- Commands -------------------------------------------------------------
  /**
   * The only way anyone changes the race. Humans, the AI and remote clients all come through here,
   * so everybody is bound by the same rules. Returns true when the command was accepted.
   */
  command(id: number, c: Command): boolean {
    const r = this.racers[id];
    if (!r || this.phase === 'finished' || r.finishTime !== null) return false;
    // Commands also arrive from other computers, so every index is checked before anything uses it.
    if ('target' in c && !Number.isInteger(c.target)) return false;
    if (c.t === 'unequip' ? !EQUIP_SLOTS.includes(c.slot) : 'slot' in c && !Number.isInteger(c.slot)) return false;
    r.gear = null;
    if (!r.ai) r.lastCmd = this.t;
    if (WEIGHTY.has(c.t)) r.j.pulse.decided = this.t;
    if (c.t === 'autopilot') { if (!r.human) return false; r.ai = !!c.on; r.lastCmd = this.t; r.input = { x: 0, y: 0 }; r.brake = false; r.latGoal = null; return true; }
    if (c.t === 'automove') { r.autoMove = !!c.on; return true; }
    if (c.t === 'pace') { if (![1, 2, 3, 4].includes(c.pace)) { if (c.pace === 0) return this.command(id, { t: 'rest', on: true }); return false; } r.pace = c.pace; r.resting = false; return true; }
    if (c.t === 'ease') { if (!['action', 'relaxed', 'choice'].includes(c.mode)) return false; r.j.ease = c.mode; return true; }
    if (c.t === 'sprint') { r.sprint = !!c.on; if (c.on) r.resting = false; return true; }
    if (c.t === 'brake') { r.brake = !!c.on; if (c.on) swerve(this, r); return true; }
    if (c.t === 'move') {
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return false;
      const x = clamp(c.x, -1, 1), y = clamp(c.y, -1, 1), road = c.road === true;
      if (x !== r.input.x || y !== r.input.y || road !== (r.input.road === true)) r.body.steerAt = this.t;
      r.input = { x, y, road };
      if (c.n !== undefined && Number.isInteger(c.n)) r.body.inputs = c.n;
      if (c.x || c.y) r.resting = false;
      return true;
    }
    if (this.phase !== 'racing') return false;
    switch (c.t) {
      case 'rest': if (this.busy(r)) return false; r.resting = !!c.on; if (r.resting && r.vehicle !== null) r.speed = 0; return true;
      case 'route': {
        const e = this.map.edges[c.edge];
        const node = r.atNode ?? this.edge(r).to;
        if (!e || e.from !== node || !this.exits(r, node).includes(e.id)) return false;
        r.next = e.id;
        if (r.visiting && !r.task) r.visiting = null;
        return true;
      }
      case 'visit': {
        if (c.b === null) { r.planVisit = null; return true; }
        return actions.planVisit(this, r, c.b);
      }
      case 'leave': if (r.task) return false; r.visiting = null; r.waitSince = this.t; return true;
      case 'do': return actions.doAction(this, r, c.act, c.arg);
      case 'buy': return actions.buyItem(this, r, c.item);
      case 'sell': return actions.sellItem(this, r, c.slot);
      case 'buyveh': return actions.buyVehicle(this, r, c.id);
      case 'option': return actions.startOption(this, r, c.id);
      case 'assist': return actions.assist(this, r, c.target);
      case 'use': return actions.useSlot(this, r, c.slot, typeof c.arg === 'string' ? c.arg : undefined);
      case 'jump': return jump(this, r, c.side);
      case 'hit': return hitTest(this, r, c.key, c.at);
      case 'talk': return talk(this, r, c.id);
      case 'choose': return choose(this, r, c.id);
      case 'pass': return leave(this, r);
      case 'join': return join(this, r, c.target);
      case 'search': return search(this, r, c.id);
      case 'exchange': return exchange(this, r, c.id, c.slot);
      case 'drop': return actions.dropSlot(this, r, c.slot);
      case 'unequip': return actions.unequip(this, r, c.slot);
      case 'stow': return actions.stow(this, r, c.slot);
      case 'unstow': return actions.unstow(this, r, c.slot);
      case 'enhance': {
        if (r.points <= 0 || !ATTRS.includes(c.attr) || r.base[c.attr] >= 100) return false;
        r.points--; this.improve(r, c.attr, 5, 'enhancement point'); return true;
      }
      case 'take': return actions.takeVehicle(this, r, c.id);
      case 'exit': return actions.exitVehicle(this, r);
      case 'repair': return actions.repairVehicle(this, r);
      case 'refuel': return actions.refuelVehicle(this, r);
      case 'combat': return combatCommand(this, r, c.act);
      case 'joinfight': return joinFight(this, r, c.id);
      case 'challenge': return social.challenge(this, r, c.target, c.stake);
      case 'ally': return social.proposeAlliance(this, r, c.target);
      case 'unally': return social.leaveAlliance(this, r);
      case 'aid': return social.giveAid(this, r, c.target);
      case 'ride': return social.askRide(this, r, c.target);
      case 'swap': return social.proposeSwap(this, r, c.target);
      case 'guide': return social.guide(this, r, c.target);
      case 'trade': return social.trade(this, r, c.target, c.give, c.want);
      case 'offer': return social.answer(this, r, c.id, !!c.accept);
      case 'ability': return actions.useAbility(this, r);
      case 'coop': return actions.useCoopAbility(this, r);
      default: return false;
    }
  }

  /** Unused inventory slots. */
  freeSlots(r: Racer): number { return slotCount(r) - r.inv.length; }
  overloaded(r: Racer): boolean { return packWeight(r) > carryLimit(r); }
  luck(r: Racer): number { return attrOf(r, 'luck') + addOf(r, 'luck'); }
}

/** How long a direction has to be held at a junction before it counts, so that W and A together are not taken for W. */
export const CHORD = 0.11;
/** Seconds without any input before the AI steps in, so an absent player can never stall a race. */
const IDLE_LIMIT = 180;
/** Commands that count as a decision, so that the road knows when somebody has had nothing to decide for a while. */
const WEIGHTY = new Set<Command['t']>(['route', 'visit', 'option', 'take', 'challenge', 'offer', 'ally', 'trade', 'buyveh']);
/** 18:15 on the race clock. */
const DAY_NIGHTFALL = ((18.25 - 8) / 24) * 2400;
const NUM: Record<number, string> = { 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' };
