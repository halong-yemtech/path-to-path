import type { Attr } from '../../data/attributes';
import { CHARACTERS, type Personality } from '../../data/characters';
import { JOURNEY } from '../../data/encounters';
import { ITEMS } from '../../data/items';
import type { Fx, Outcome, Taste } from '../../data/journey';
import { TERRAIN } from '../../data/terrain';
import { VEHICLES } from '../../data/vehicles';
import { clamp } from '../../rng';
import { bestTraining, itemValue, note, trainingValue, weightsOf } from '../ai';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { ahead, choicesOf, encOf, holds, meetById, pageOf } from './encounters';
import { useBlock } from './items';
import { reachOf, visible } from './spawn';
import { stashNear } from './move';
import type { Meet } from './state';

/**
 * How the AI deals with everything at the roadside. It sees what a player sees, weighs it in seconds, and then lets
 * its character have the last word: some cannot run past a person in need, others cannot run past an open box.
 */
const TASTE: Record<Personality, Partial<Record<Taste, number>>> = {
  cooperative: { kind: 20, honest: 10, social: 7, mean: -30, greedy: -3 },
  survivor: { kind: 12, careful: 6, clever: 4, honest: 5, mean: -14, risky: -4 },
  aggressive: { fight: 17, risky: 6, mean: 5, sport: 5, kind: -7, social: -5, careful: -5 },
  intelligent: { clever: 10, mystery: 4, honest: 3, risky: -4, fight: -6 },
  opportunistic: { greedy: 15, risky: 4, clever: 4, mean: 2, kind: -4 },
  explorer: { mystery: 13, risky: 5, kind: 6, clever: 3, careful: -2 },
  gambler: { risky: 13, greedy: 9, mystery: 7, social: 5, careful: -6 },
  vehicle: { vehicle: 15, greedy: 5, sport: 2, kind: -1 },
  athletic: { sport: 12, risky: 3, social: 2, careful: -2 },
  competitive: { sport: 7, careful: 0, social: -9, kind: -6, mystery: -5, greedy: 1 },
  cautious: { careful: 8, honest: 6, clever: 4, kind: 3, risky: -11, fight: -12, mystery: -7 },
  balanced: { kind: 5, social: 5, sport: 4, honest: 4, mystery: 3 },
};
/** Olivia is careful with strangers, but everybody likes a festival now and then. */
const WARMTH: Partial<Record<number, number>> = { 9: 10, 12: 4, 14: 4, 0: 3 };
/** How much each personality hates to stand still at the roadside, on top of its general patience in `ai.ts`. */
const HURRY: Partial<Record<Personality, number>> = { competitive: 1.5, athletic: 1.15, gambler: 1.9, explorer: 1.3, opportunistic: 1.25, intelligent: 1.2, cooperative: 0.95 };

/** What a sum of coins is worth in seconds. The first hundred buys food and shoes, the fifth hundred mostly makes noise. */
export function worth(money: number, sum: number, left: number): number {
  const total = (m: number) => 0.13 * Math.min(m, 120) + 0.08 * clamp(m - 120, 0, 180) + 0.04 * Math.max(0, m - 300);
  return (total(Math.max(0, money + sum)) - total(money)) * (0.4 + left);
}
/** What an outcome is worth to this racer, in seconds. */
function fxValue(sim: RaceSim, r: Racer, fx: Fx | undefined): number {
  if (!fx) return 0;
  const w = weightsOf(r), left = 1 - r.progress, mean = (v: number | [number, number]) => (typeof v === 'number' ? v : (v[0] + v[1]) / 2);
  const coin = (r.money < 120 ? 0.13 : r.money < 300 ? 0.08 : 0.04) * (0.4 + left);
  let v = 0;
  if (fx.money) v += worth(r.money, mean(fx.money), left);
  if (fx.tax) v -= r.money * fx.tax * coin * 1.2;
  if (fx.item) { const l = [fx.item].flat(); v += l.reduce((s, i) => s + Math.min(30, itemValue(sim, r, i)), 0) / l.length; }
  if (fx.loot !== undefined) v += (3 + fx.loot * 13) * w.reward * (0.35 + left * 0.8);
  if (fx.stash !== undefined) v += (3 + fx.stash * 12) * w.reward;
  if (fx.attr) v += fx.attr[0] === 'random' ? fx.attr[1] * 1.5 * left : trainingValue(sim, r, fx.attr[0], fx.attr[1]);
  if (fx.restore) { const q = fx.restore; v += (q.energy ?? 0) * (q.energy! < 0 ? 0.45 : r.energy < 45 ? 0.6 : r.energy < 70 ? 0.4 : 0.12) - (q.fatigue ?? 0) * (r.fatigue > 40 ? 0.3 : 0.08) + (q.morale ?? 0) * 0.06 + (q.hunger ?? 0) * (r.hunger < 40 ? 0.2 : 0.02); }
  for (const m of [fx.mod, ...(fx.mods ?? [])]) if (m) v += m.key.startsWith('mul') ? (m.value - 1) * Math.min(m.dur, 120) * 0.8 : m.key === 'price' ? (1 - m.value) * 14 : clamp(m.value * 0.12, -4, 4);
  if (fx.xp) v += fx.xp * 0.1;
  if (fx.skip) v += fx.skip / 5.6;
  if (fx.trail) v += 9 * w.explore + 3;
  if (fx.reveal) v += fx.reveal * 1.2;
  if (fx.vehicle) v += r.vehicle === null && TERRAIN[sim.edge(r).terrain].vehicles ? 24 * w.vehicle : 6;
  if (fx.repair) v += sim.vehicle(r.vehicle)?.fault ? 22 : 3;
  if (fx.tune) v += r.vehicle !== null ? 6 : 0;
  if (fx.shield) v += 2;
  if (fx.ally) v += 5 * w.coop;
  if (fx.bet && fx.flag !== 'bet_open') v += fx.bet * coin;
  if (fx.crew) v += 2 + 5 * w.coop;
  if (fx.wear) v -= fx.wear * 0.4;
  if (fx.delay) v -= mean(fx.delay);
  if (fx.stumble) v -= fx.stumble;
  if (fx.fight) v += w.aggression * 24 - 14;
  if (fx.rep) v += fx.rep * 0.25;
  if (fx.later) v += 3;
  return v;
}
/** What it costs somebody honest or kind to do something that is neither, in seconds. Others lose no sleep over it. */
function conscience(p: Personality, fx: Fx | undefined): number {
  const t = fx?.trait, T = TASTE[p];
  return t ? (Math.max(0, -(t.honesty ?? 0)) * Math.max(0, T.honest ?? 0) + Math.max(0, t.selfishness ?? 0, -(t.kindness ?? 0)) * Math.max(0, T.kind ?? 0)) * 0.1 : 0;
}
const listValue = (sim: RaceSim, r: Racer, l: Outcome[] | undefined): number => {
  const fit = (l ?? []).filter((o) => holds(sim, r, o.if)), sum = fit.reduce((s, o) => s + (o.w ?? 1), 0);
  return sum ? fit.reduce((s, o) => s + (fxValue(sim, r, o.fx) - conscience(CHARACTERS[r.id].personality, o.fx)) * (o.w ?? 1), 0) / sum : 0;
};

/** The choice this racer would make, or null for running on. */
export function pickChoice(sim: RaceSim, r: Racer, m: Meet, page: string): string | null {
  const enc = encOf(m), p = CHARACTERS[r.id].personality, w = weightsOf(r), T = TASTE[p];
  const leader = r.rank <= 3 ? 1.15 : r.rank > 9 ? 0.9 : 1, hurry = (HURRY[p] ?? 1) * w.delay * leader * (r.progress > 0.88 ? 1.6 : 1);
  const defs = pageOf(enc, page).choices;
  const list = choicesOf(sim, r, m, page).filter((c) => c.ok).map((c) => {
    const d = defs.find((q) => q.id === c.id)!, odds = c.chance / 100;
    let v = odds * listValue(sim, r, d.out) + (1 - odds) * listValue(sim, r, d.bad ?? d.out);
    v -= c.time * hurry + c.cost * (r.money > 300 ? 0.04 : 0.09) + Math.max(0, c.energy) * 0.42 * (r.energy < 40 ? 2 : 1);
    if (!c.pass) for (const t of d.tags ?? []) v += (T[t] ?? 0) * 0.9 + (t === 'social' ? WARMTH[r.id] ?? 0 : 0);
    // Looking costs little, and there may be something behind it.
    if (d.go) v += 5 * w.reward;
    // Nobody enjoys being held up. In danger there is no way around choosing.
    if (!c.pass && !enc.sudden) v -= 3;
    return { id: c.favor && odds < 0.45 ? `${c.id}+` : c.id, label: c.label, score: v + sim.rng.range(-1, 1) * (3 + w.noise * 0.7), pass: c.pass };
  }).sort((a, b) => b.score - a.score);
  if (!list.length) return null;
  note(sim, r, enc.name, list, list[0].label);
  return list[0].pass && !enc.sudden && !page ? null : list[0].id;
}

/** One look at the roadside while running. Returns true when it led to a decision. */
export function thinkRoad(sim: RaceSim, r: Racer): boolean {
  const j = r.j;
  if (j.talk) {
    if (r.task || j.talk.pick) return true;
    const m = meetById(sim, j.talk.meet);
    const id = m && pickChoice(sim, r, m, j.talk.page);
    if (!id || !sim.command(r.id, { t: 'choose', id })) sim.command(r.id, { t: 'pass' });
    return true;
  }
  const m = ahead(sim, r);
  if (m && !j.plan && !j.looked.has(m.id)) {
    j.looked.add(m.id);
    // In danger there is nothing to think about beforehand.
    if (!encOf(m).sudden) { const id = r.energy < 12 ? null : pickChoice(sim, r, m, ''); if (id) sim.command(r.id, { t: 'choose', id }); }
  }
  // Somebody else is already lending a hand nearby.
  if (!j.plan && weightsOf(r).coop > 0.9 && r.energy > 45 && r.rank > 1) {
    const q = sim.racers.find((x) => x !== r && x.task?.data.k === 'meet' && x.task.data.helpers.length < 1 && x.task.dur - x.task.t > 5 && !j.looked.has(-x.task.data.meet) && sim.isNear(x, r, 17));
    if (q && q.task?.data.k === 'meet') { j.looked.add(-q.task.data.meet); if (r.rel[q.id] + r.mood * 12 > -2 && sim.command(r.id, { t: 'join', target: q.id })) return true; }
  }
  const x = stashNear(sim, r);
  if (x && !j.looked.has(-x.id) && wantStash(sim, r)) { j.looked.add(-x.id); if (sim.command(r.id, { t: 'search', id: x.id })) return true; }
  return false;
}
const wantStash = (sim: RaceSim, r: Racer): boolean => {
  const v = sim.vehicle(r.vehicle);
  // With a full pack, or close to the finish, a box is only a box.
  return sim.freeSlots(r) > (weightsOf(r).reward > 1.1 ? 0 : 1) && r.energy > 18 && r.progress < 0.88 && !(v && VEHICLES[v.type].kind === 'motor' && r.speed > 11) && weightsOf(r).reward * 8 + r.mood * 3 > (HURRY[CHARACTERS[r.id].personality] ?? 1) * 4.4;
};
/** Lateral position worth steering to: something to pick up, something to open, or a way around what lies ahead. */
export function drift(sim: RaceSim, r: Racer): number | null {
  const e = sim.edge(r), w = weightsOf(r), v = sim.vehicle(r.vehicle), fast = v !== null && VEHICLES[v.type].kind === 'motor' && r.speed > 11;
  let goal: number | null = null, best = 0;
  const reach = reachOf(e);
  for (const p of sim.pickByEdge[r.edge]) {
    if (p.taken || p.s < r.s + 2 || p.s > r.s + 36) continue;
    const need = Math.abs(p.lat - r.lat), off = Math.abs(p.lat) > e.half - 0.4;
    // There has to be time to get over there.
    if (need > (p.s - r.s) * (fast ? 0.35 : 0.62) + 1.6 || (fast && off) || (sim.freeSlots(r) <= 0 && !(ITEMS[p.item].kind === 'equip' && !r.equip[ITEMS[p.item].slot!]))) continue;
    const s = 3 + itemValue(sim, r, p.item) * 0.4 - (off ? Math.max(4.2, 5.5 / w.explore) : 0) - need * 0.25 - (p.s - r.s) * 0.05;
    if (s > best) { best = s; goal = clamp(p.lat, -reach, reach); }
  }
  if (!fast) for (const x of sim.journey.stashByEdge[r.edge]) {
    if (!visible(r, x) || r.j.looked.has(-x.id) || x.s < r.s - 3 || x.s > r.s + 34 || !wantStash(sim, r)) continue;
    // A box beside the road is a stop, one out in the meadow is a detour.
    const worth = 4 + w.reward * 2 - Math.max(0, Math.abs(x.lat) - e.half - 1) * 2.4;
    if (worth > best) { best = worth; goal = clamp(x.lat, -reach, reach); }
  }
  return goal;
}

/** Use what is in the pack when the moment is right. Returns true when something was used. */
export function thinkItems(sim: RaceSim, r: Racer): boolean {
  const e = sim.edge(r), T = TERRAIN[e.terrain], moving = r.speed > 1 && T.mode === 'run' && r.vehicle === null, left = e.length - r.s, w = weightsOf(r), late = r.progress > 0.85;
  const rival = sim.racers.some((q) => q !== r && q.finishTime === null && q.edge === r.edge && Math.abs(q.s - r.s) < 20 && !sim.allied(q, r));
  const free = !r.task && r.combat === null && !r.ob && !r.visiting && !r.j.talk;
  for (let i = 0; i < r.inv.length; i++) {
    const d = ITEMS[r.inv[i].item];
    if (!NEW.has(d.id) || useBlock(sim, r, d) || (r.itemCd[d.id] ?? 0) > sim.t) continue;
    let go = false, arg: string | undefined;
    switch (d.id) {
      case 'speedpotion': go = moving && left > 80 && (rival || late || r.rank > 5); break;
      case 'turboshoes': go = moving && left > 150; break;
      case 'rocketboots': go = moving && left > 50 && r.energy > 45 && (rival || late); break;
      case 'staminacandy': go = free && r.speed > 1 && (T.drain > 1.2 || r.energy < 60 || late); break;
      case 'goldshoes': case 'packextension': case 'starcompass': case 'fragment': go = true; break;
      case 'xpbook': go = free && r.speed < 9; break;
      case 'mastery': go = true; arg = bestTraining(sim, r, 5) as Attr; break;
      case 'teleport': go = free && left > 50 && (rival || T.mul < 0.85 || late); break;
      case 'booster': case 'longpotion': case 'doublestone': go = r.abilityAt <= sim.t + 12; break;
      case 'evolution': go = r.abilityAt <= sim.t + 6; break;
      case 'cooldowncrystal': go = r.abilityAt - sim.t > 35; break;
      case 'hourglass': go = r.abilityAt - sim.t > 25 || !r.j.amp.quick; break;
      case 'clover': go = r.ob !== null || r.j.plan !== null; break;
      case 'capsule': go = free && moving && w.risk < 1.1; break;
      case 'combatpotion': go = r.combat !== null || (r.ob !== null && w.aggression > 0.6); break;
      case 'strengthtonic': go = r.combat !== null || r.ob !== null; break;
      case 'mindtonic': go = r.ob !== null; break;
      case 'trailmap': go = r.progress < 0.9; break;
      case 'rentalticket': go = free && left > 110 && r.speed > 0; break;
      case 'whistle': go = moving && rival && w.coop < 1.2; break;
      case 'smokebomb': go = r.combat !== null && r.balance < 32; break;
      case 'sparetire': go = true; break;
      case 'coupon': go = r.visiting !== null || (r.j.plan !== null && JOURNEY[meetById(sim, r.j.plan.meet)?.enc ?? '']?.choices.some((c) => c.cost) === true); break;
      default:
    }
    if (go && sim.command(r.id, { t: 'use', slot: i, arg })) return true;
  }
  return false;
}
const NEW = new Set(['speedpotion', 'turboshoes', 'rocketboots', 'staminacandy', 'goldshoes', 'packextension', 'starcompass', 'fragment', 'xpbook', 'mastery', 'teleport', 'booster', 'longpotion', 'doublestone', 'evolution', 'cooldowncrystal', 'hourglass', 'clover', 'capsule', 'combatpotion', 'strengthtonic', 'mindtonic', 'trailmap', 'rentalticket', 'whistle', 'smokebomb', 'sparetire', 'coupon']);
export const handled = (id: string): boolean => NEW.has(id);
