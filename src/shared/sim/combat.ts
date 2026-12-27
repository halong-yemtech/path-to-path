import { ITEMS } from '../data/items';
import { VEHICLES } from '../data/vehicles';
import { poseAt } from '../map/geometry';
import { clamp } from '../rng';
import { addItem, canDrive, clearObstacle, consumeItem, giveLoot, leaveVehicle } from './actions';
import { attrOf, combatScore, combinedAbility } from './formulas';
import { aim, wrap } from './motion';
import type { RaceSim } from './race';
import { campHere } from './journey/camp';
import { bond, remember } from './social';
import { COMBAT_ACTIONS, type Combat, type CombatAction, type Obstacle, type Racer, type Stake } from './types';

export const ROUND = 1.15;
export const MAX_FIGHT = 15;

function open(sim: RaceSim, c: Omit<Combat, 'id' | 't' | 'next' | 'round' | 'acts' | 'timed' | 'log' | 'last' | 'form'>): Combat {
  const f: Combat = { ...c, id: sim.id(), t: 0, next: 0.9, round: 0, acts: {}, timed: {}, log: [], last: {}, form: {} };
  sim.combats.push(f);
  for (const id of [...f.a, ...f.b]) {
    const r = sim.racers[id];
    r.combat = f.id;
    r.balance = Math.max(r.balance, 70);
    f.form[id] = formOf(sim, r); still(r);
    r.resting = false; r.speed = 0; r.fightTech = true;
  }
  return f;
}

// --- Footwork -------------------------------------------------------------------------
/** How close and how far somebody can get to the opponent, in metres from where the fight began, and how far aside. */
const NEAR = 1, FAR = -1.4, ASIDE = 1.5, STEP = 3.4;
/** Which way along the road the opponent stands. Bandits always come from the front. */
export function foeSide(sim: RaceSim, c: Combat, r: Racer): 1 | -1 {
  const foes = c.a.includes(r.id) ? c.b : c.a, f = foes.length ? sim.racers[foes[0]] : null;
  return f && f.edge === r.edge && f.s < r.s - 0.05 ? -1 : 1;
}
/**
 * The movement keys in a fight. Up close a racer hits harder and is hit harder, further away it is the other way round,
 * and whoever is on the move sideways is harder to hit. Without a key the feet come back to where they were.
 */
function footwork(sim: RaceSim, c: Combat, r: Racer, dt: number): void {
  const b = r.body, way = foeSide(sim, c, r); let x = 0, y = 0;
  if (!r.ai && (r.input.x || r.input.y)) {
    const k = aim(r.input.x, r.input.y);
    if (r.input.road) { x = k.x; y = k.y; } else { const p = poseAt(sim.edge(r), r.s); x = -k.x * p.ty + k.y * p.tx; y = (k.x * p.tx + k.y * p.ty) * way; }
  }
  const move = (v: number, k: number, lo: number, hi: number): number => (k ? clamp(v + k * STEP * dt, lo, hi) : v * Math.exp(-2.2 * dt));
  const was = b.fx; b.fx = move(b.fx, x, -ASIDE, ASIDE); b.fy = move(b.fy, y, FAR, NEAR);
  const on = x !== 0 && Math.abs(b.fx - was) > STEP * dt * 0.3 ? 1 : 0;
  b.dodge += (on - b.dodge) * (1 - Math.exp(-dt / (on ? 0.08 : 0.3)));
  b.face = wrap(b.face + wrap((way > 0 ? 0 : Math.PI) - b.face) * (1 - Math.exp(-dt / 0.06)));
}
/** What footwork makes of a blow: how hard this racer hits, and how much of a blow reaches them. */
export const handing = (r: Racer): number => 1 + r.body.fy * 0.12;
export const taking = (r: Racer): number => (1 + r.body.fy * 0.1) * (1 - r.body.dodge * 0.2);
const still = (r: Racer): void => { r.body.fx = r.body.fy = r.body.dodge = 0; };

const formOf = (sim: RaceSim, r: Racer) => sim.rng.range(0.55, 1.45) + (attrOf(r, 'intelligence') - 50) / 500;

/** Fight bandits blocking a road, or the arena champion when there is no obstacle. */
export function startNpcFight(sim: RaceSim, r: Racer, allies: Racer[], o: Obstacle | null, road?: { name: string; power: number; count: number }): Combat {
  const team = [r, ...allies];
  const power = road ? road.power : o ? 26 + o.diff * 0.42 : 52 + sim.rng.range(0, 14);
  const count = road ? road.count : o ? sim.rng.int(2, 4) : 1;
  const f = open(sim, {
    kind: o || road ? 'bandits' : 'arena', a: team.map((q) => q.id), b: [],
    npc: { name: road?.name ?? (o ? 'Bandit crew' : 'House champion'), power, balance: 100, count },
    edge: r.edge, s: r.s, node: r.atNode ?? -1, stake: { k: 'none' }, ob: o?.id ?? -1,
  });
  for (const q of allies) if (q.task?.data.k === 'assist') q.task = null;
  sim.news('combat', o || road ? `${team.map((q) => q.name).join(' and ')} ${team.length > 1 ? 'are' : 'is'} fighting bandits${team.length > 1 ? ' together' : ''}.` : `${r.name} enters the arena.`, r.id);
  return f;
}

export function startContest(sim: RaceSim, a: Racer, b: Racer, stake: Stake): Combat {
  // Loyal allies standing nearby step in to protect their friend.
  const guard = (x: Racer, foe: Racer) => sim.racers.filter((q) => q !== x && q !== foe && q.ai && !sim.busy(q) && !q.ob && sim.allied(q, x) && !sim.allied(q, foe) && sim.isNear(q, x, 22)).slice(0, 1);
  const A = [a, ...guard(a, b)], B = [b, ...guard(b, a)];
  const f = open(sim, { kind: 'contest', a: A.map((q) => q.id), b: B.map((q) => q.id), npc: null, edge: b.edge, s: b.s, node: b.atNode ?? -1, stake, ob: -1 });
  sim.news('combat', `${a.name} challenges ${b.name} for ${stakeName(sim, stake)}.`, a.id);
  return f;
}
export function stakeName(sim: RaceSim, s: Stake): string {
  if (s.k === 'vehicle') { const v = sim.vehicle(s.id); return v ? `the ${VEHICLES[v.type].name.toLowerCase()}` : 'a vehicle'; }
  if (s.k === 'item') return ITEMS[s.item].name;
  if (s.k === 'money') return `${s.amount} coins`;
  return 'pride';
}

export function combatCommand(sim: RaceSim, r: Racer, act: CombatAction): boolean {
  const c = sim.combats.find((q) => q.id === r.combat);
  if (!c || !COMBAT_ACTIONS.includes(act)) return false;
  if (act === 'special' && !r.fightTech) return false;
  c.acts[r.id] = act;
  // Striking right on the beat is worth more than hammering the keys.
  const wait = c.next - c.t;
  c.timed[r.id] = !r.ai && r.j.ease !== 'choice' && wait > 0 && wait <= (r.j.ease === 'relaxed' ? 0.6 : 0.38) + attrOf(r, 'agility') * 0.001 ? 1 : 0;
  return true;
}
export function joinFight(sim: RaceSim, r: Racer, id: number): boolean {
  const c = sim.combats.find((q) => q.id === id);
  if (!c || sim.busy(r)) return false;
  const host = sim.racers[c.a[0]];
  if (!sim.isNear(r, host, 22)) return false;
  const side = c.b.some((q) => sim.allied(sim.racers[q], r)) ? c.b : c.a;
  if (side.length >= 4) return false;
  side.push(r.id);
  r.combat = c.id; still(r); c.form[r.id] = formOf(sim, r); r.balance = Math.max(r.balance, 70); r.speed = 0; r.fightTech = true;
  sim.news('combat', `${r.name} joins the fight beside ${sim.racers[side[0]].name}.`, r.id);
  return true;
}

function aiAction(sim: RaceSim, r: Racer, c: Combat): CombatAction {
  const iq = attrOf(r, 'intelligence') / 100;
  const foes = c.a.includes(r.id) ? c.b : c.a;
  const foeBal = c.npc && c.a.includes(r.id) ? c.npc.balance : Math.max(0, ...foes.map((f) => sim.racers[f].balance));
  const foePow = c.npc && c.a.includes(r.id) ? c.npc.power : Math.max(1, ...foes.map((f) => combatScore(sim.racers[f])));
  const edge = combatScore(r) / foePow;
  const w: [CombatAction, number][] = [
    ['attack', 4], ['heavy', edge > 1 ? 3 : 1.5], ['defend', r.balance < 45 ? 2.4 : 0.8], ['dodge', attrOf(r, 'agility') / 38],
    ['counter', 0.4 + iq * iq * 5], ['intimidate', edge > 1.15 && c.round < 3 ? 1.6 : 0.3], ['special', r.fightTech && (foeBal < 55 || r.balance < 50) ? 3.5 : 0.6],
    ['escape', r.balance < 26 && edge < 0.95 ? 1.5 + iq * 2 : 0], ['surrender', r.balance < 14 && edge < 0.8 ? 1 : 0],
  ];
  return sim.rng.weighted(w, (x) => (x[0] === 'special' && !r.fightTech ? 0 : x[1]))[0];
}

/** Outcome of one racer acting against a defending score. */
function strike(sim: RaceSim, power: number, act: CombatAction, foePower: number, foeAct: CombatAction, agility: number): { dmg: number; self: number; note: string } {
  const ratio = clamp(Math.pow(power / foePower, 0.3), 0.5, 1.9);
  const roll = sim.rng.range(0.55, 1.45);
  let base = 0, self = 0, note = '';
  if (act === 'attack') base = 13;
  if (act === 'heavy') { base = sim.rng.chance(0.72) ? 23 : 0; note = base ? 'heavy hit' : 'missed'; if (!base) self = 4; }
  if (act === 'special') { base = 30; note = 'special technique'; }
  if (act === 'defend') base = 3;
  if (act === 'dodge') base = 5;
  if (act === 'counter') { if (foeAct === 'attack' || foeAct === 'heavy') { base = foeAct === 'heavy' ? 26 : 18; note = 'countered'; } else { base = 2; self = 5; note = 'waited in vain'; } }
  if (act === 'intimidate') { base = sim.rng.chance(clamp(0.2 + ratio * 0.3, 0.1, 0.85)) ? 17 : 0; note = base ? 'intimidated' : 'ignored'; }
  let cut = 1;
  if (foeAct === 'defend') cut = act === 'heavy' ? 0.55 : 0.38;
  if (foeAct === 'dodge' && act !== 'intimidate' && sim.rng.chance(clamp(0.3 + agility / 220, 0.3, 0.75))) { cut = 0; note = 'dodged'; }
  if (foeAct === 'counter' && (act === 'attack' || act === 'heavy')) cut = 0.5;
  return { dmg: base * ratio * roll * cut, self, note };
}

/** Good timing, and the counter of the training master, make a move count for more. */
const edgeOf = (c: Combat, r: Racer, act: CombatAction): number => (c.timed[r.id] ? 1.15 : 1) * (act === 'counter' && r.j.flags.counter ? 1.4 : 1);

export function stepCombat(sim: RaceSim, c: Combat, dt: number): void {
  c.t += dt;
  for (const i of [...c.a, ...c.b]) if (sim.racers[i].combat === c.id) footwork(sim, c, sim.racers[i], dt);
  if (c.t < c.next) return;
  c.next += ROUND;
  c.round++;
  const live = (ids: number[]) => ids.map((i) => sim.racers[i]).filter((r) => r.combat === c.id);
  let A = live(c.a), B = live(c.b);
  const pick = (r: Racer): CombatAction => { const a = c.acts[r.id]; if (a) { delete c.acts[r.id]; return a; } return aiAction(sim, r, c); };
  const acts = new Map<number, CombatAction>();
  for (const r of [...A, ...B]) {
    const act = pick(r);
    acts.set(r.id, act);
    c.last[r.id] = act;
    if (act === 'special') r.fightTech = false;
    sim.spend(r, act === 'heavy' || act === 'special' ? 1.6 : 0.7);
  }
  const npcAct: CombatAction = c.npc ? sim.rng.weighted([['attack', 6], ['heavy', 2.4], ['defend', 1.6], ['dodge', 0.8]] as [CombatAction, number][], (x) => x[1])[0] : 'attack';
  if (c.npc) c.last.npc = npcAct;

  // Leaving the fight comes first: nobody is ever forced to keep fighting.
  for (const r of [...A, ...B]) {
    const act = acts.get(r.id)!;
    if (act === 'surrender') { drop(sim, c, r, 'surrendered', false); continue; }
    if (act === 'escape') {
      const foes = A.includes(r) ? (c.npc ? c.npc.power : Math.max(1, ...B.map((q) => attrOf(q, 'agility')))) : Math.max(1, ...A.map((q) => attrOf(q, 'agility')));
      if (sim.rng.next() * 100 < clamp(50 + (attrOf(r, 'agility') - foes) * 0.7 + (r.body.fy < -0.9 ? 12 : 0), 20, 92)) drop(sim, c, r, 'escaped', false); else c.log.push(`${r.name} could not get away`);
    }
  }
  A = live(c.a); B = live(c.b);

  const teamPower = (t: Racer[]) => combinedAbility(t.map(combatScore));
  if (c.npc && A.length) {
    const P = teamPower(A);
    for (const r of A) {
      const s = strike(sim, P, acts.get(r.id)!, c.npc.power, npcAct, 45);
      c.npc.balance -= (s.dmg * (c.form[r.id] ?? 1) * edgeOf(c, r, acts.get(r.id)!) * handing(r)) / Math.sqrt(A.length);
      r.balance -= s.self;
      if (s.note) c.log.push(`${r.name}: ${s.note}`);
    }
    const target = sim.rng.pick(A);
    const s = strike(sim, c.npc.power, npcAct, P, acts.get(target.id)!, attrOf(target, 'agility'));
    target.balance -= s.dmg * taking(target);
  } else if (A.length && B.length) {
    const pa = teamPower(A), pb = teamPower(B);
    const hit = (from: Racer[], to: Racer[], p: number, q: number) => {
      for (const r of from) {
        const target = to[c.round % to.length];
        const s = strike(sim, p, acts.get(r.id)!, q, acts.get(target.id)!, attrOf(target, 'agility'));
        target.balance -= (s.dmg * (c.form[r.id] ?? 1) * edgeOf(c, r, acts.get(r.id)!) * handing(r) * taking(target)) / Math.sqrt(from.length);
        r.balance -= s.self;
        if (s.note) c.log.push(`${r.name}: ${s.note}`);
      }
    };
    hit(A, B, pa, pb); hit(B, A, pb, pa);
  }
  c.timed = {};
  if (c.log.length > 8) c.log.splice(0, c.log.length - 8);
  // When both sides would fall in the same round, the better balanced racer stays up.
  if (!c.npc && A.length && B.length && [...A, ...B].every((r) => r.balance <= 0)) [...A, ...B].sort((x, y) => y.balance - x.balance || sim.rng.next() - 0.5)[0].balance = 1;
  for (const r of [...A, ...B]) if (r.combat === c.id && r.balance <= 0) drop(sim, c, r, 'was knocked off balance', true);
  A = live(c.a); B = live(c.b);

  const npcDown = c.npc !== null && c.npc.balance <= 0;
  if (!A.length || npcDown || (!c.npc && !B.length)) { finish(sim, c, A.length ? 'a' : 'b'); return; }
  if (c.t >= MAX_FIGHT) {
    const ba = A.reduce((s, r) => s + r.balance, 0) / A.length;
    const bb = c.npc ? c.npc.balance : B.reduce((s, r) => s + r.balance, 0) / B.length;
    finish(sim, c, ba >= bb ? 'a' : 'b');
  }
}

/** Get out of a fight at once, with no harm done. */
export function quitFight(sim: RaceSim, r: Racer): void {
  const c = sim.combats.find((q) => q.id === r.combat);
  if (c) drop(sim, c, r, 'vanished', false);
}

/** A racer leaves the fight. Balance reaching zero staggers them, it never eliminates anybody. */
function drop(sim: RaceSim, c: Combat, r: Racer, how: string, hurt: boolean): void {
  r.combat = null;
  c.log.push(`${r.name} ${how}`);
  sim.log(r, 'combat', `${how[0].toUpperCase()}${how.slice(1)} in a fight`);
  r.protectedUntil = sim.t + 80;
  if (hurt) {
    r.balance = 20;
    r.stats.combatLosses++;
    sim.spend(r, 9);
    sim.addMod(r, 'mul:all', 0.92, 30, 'Shaken', false);
    sim.startTask(r, 'staggered', 'Regaining balance', 5, { k: 'stagger' });
  }
  if (r.ob) { r.ob.fails++; r.ob.since = sim.t; }
}

function finish(sim: RaceSim, c: Combat, side: 'a' | 'b'): void {
  sim.combats = sim.combats.filter((q) => q !== c);
  const win = (side === 'a' ? c.a : c.b).map((i) => sim.racers[i]).filter((r) => r.combat === c.id);
  const lose = (side === 'a' ? c.b : c.a).map((i) => sim.racers[i]);
  for (const r of lose) if (r.combat === c.id) drop(sim, c, r, 'lost', true);
  for (const r of win) {
    r.combat = null;
    r.stats.combatWins++;
    r.protectedUntil = Math.max(r.protectedUntil, sim.t + 45);
    sim.gainXp(r, 26);
    sim.practise(r, 'combat', 1.6);
    r.morale = Math.min(100, r.morale + 7);
    r.waitSince = sim.t;
  }
  const lead = win[0];
  if (c.kind === 'bandits') {
    const o = sim.obstacles.find((q) => q.id === c.ob);
    if (side === 'a' && o && lead) {
      for (const r of win) { r.stats.obstacles++; r.passed.push(o.id); if (r.ob?.id === o.id) r.ob = null; sim.log(r, 'combat', 'Drove off the bandits'); }
      clearObstacle(sim, o, lead);
      const m = sim.rng.int(25, 60);
      for (const r of win) { r.money += Math.round(m / win.length); r.stats.moneyEarned += Math.round(m / win.length); }
      giveLoot(sim, lead, 0.45, 'bandit stash');
      if (win.length > 1) for (const r of win) for (const q of win) if (r !== q) { r.stats.coop++; bond(r, q, 7); remember(sim, r, q, 'cooperated', 14); }
      sim.news('combat', `${win.map((r) => r.name).join(' and ')} drove off the bandits on ${sim.map.edges[o.edge].name}.`, lead.id);
    } else if (side === 'a' && lead) {
      // Beaten at the roadside: they run, and leave their camp behind.
      for (const r of win) sim.log(r, 'combat', `Drove off ${c.npc?.name ?? 'the bandits'}`);
      const m = sim.rng.int(25, 60);
      lead.money += m; lead.stats.moneyEarned += m;
      campHere(sim, lead);
      sim.news('combat', `${lead.name} drove off ${c.npc?.name ?? 'the bandits'}.`, lead.id);
    }
    return;
  }
  if (c.kind === 'arena') {
    if (side === 'a' && lead) {
      lead.money += 110; lead.stats.moneyEarned += 110;
      giveLoot(sim, lead, 0.8, 'arena prize');
      sim.news('combat', `${lead.name} wins the arena purse.`, lead.id);
    }
    return;
  }
  if (!lead || !lose.length) return;
  const a = sim.racers[c.a[0]], b = sim.racers[c.b[0]];
  remember(sim, b, a, 'fought', -22); remember(sim, a, b, 'fought', -8);
  const winner = side === 'a' ? a : b, loser = side === 'a' ? b : a;
  settleStake(sim, winner, loser, c.stake, side === 'a');
  sim.log(winner, 'combat', `Beat ${loser.name}`); sim.log(loser, 'combat', `Lost to ${winner.name}`);
  sim.news('combat', `${winner.name} beat ${loser.name}${side === 'a' && c.stake.k !== 'none' ? ` and took ${stakeName(sim, c.stake)}` : ''}.`, winner.id);
}

/** Hand over what was fought for. Defenders who win simply keep it. */
export function settleStake(sim: RaceSim, winner: Racer, loser: Racer, s: Stake, challengerWon: boolean): void {
  if (!challengerWon) return;
  if (s.k === 'money') { const m = Math.min(loser.money, s.amount); loser.money -= m; winner.money += m; winner.stats.moneyEarned += m; }
  if (s.k === 'item' && consumeItem(loser, s.item)) { if (!addItem(sim, winner, s.item, 1)) addItem(sim, loser, s.item, 1); }
  if (s.k === 'vehicle') {
    const v = sim.vehicle(s.id);
    if (!v) return;
    if (loser.vehicle === v.id) leaveVehicle(sim, loser);
    if (v.driver >= 0) return;
    // A prize that cannot drive here stays where the loser got out of it.
    if (!canDrive(sim, winner, v)) { sim.log(winner, 'vehicle', `Had to leave the ${VEHICLES[v.type].name.toLowerCase()}: it cannot drive on this road`); return; }
    if (winner.vehicle !== null) leaveVehicle(sim, winner);
    v.driver = winner.id; v.node = -1; v.edge = -1; winner.vehicle = v.id;
    if (!v.usedBy.includes(winner.id)) { v.usedBy.push(winner.id); winner.stats.vehicles++; }
    sim.worldRev++;
  }
}
