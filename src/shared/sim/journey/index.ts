import type { Attr } from '../../data/attributes';
import { TESTS, type TestId } from '../../data/challenges';
import { TERRAIN } from '../../data/terrain';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { GOOD, PERFECT, plays, scoreOf, startTest, stepTest } from './challenge';
import { hazardDone, stepDirector, stepShared } from './director';
import { choose, encOf, ignore, open, openTalk, stepTalk, testDone } from './encounters';
import { stepAuto } from './items';
import { crossHurdles, lockDone, mindFeet } from './move';
import { reachOf } from './spawn';

/** Entry points for the race loop. Everything between two towns goes through here. */

export function stepJourneyWorld(sim: RaceSim, dt: number): void { if (Math.floor(sim.t) !== Math.floor(sim.t - dt)) stepShared(sim); }

export function stepJourney(sim: RaceSim, r: Racer, dt: number): void {
  const j = r.j;
  stepAuto(sim, r);
  if (j.air && sim.t >= j.air.until) j.air = null;
  if (j.test) {
    const k = j.test, q = stepTest(sim, r, dt);
    if (q !== null) {
      if (k.why === 'meet') testDone(sim, r, q, sim.t - k.from);
      else if (k.why === 'hazard') hazardDone(sim, r, k.hazard, q);
      else if (k.why === 'stash') lockDone(sim, r, Number(k.hazard), q);
      else j.knack = knackOf(k.tried, q);
    }
  }
  if (j.talk) stepTalk(sim, r);
  stepDirector(sim, r);
  mindFeet(sim, r);
}
/** Standing still for a conversation or a lock. */
export const halted = (r: Racer): boolean => r.j.talk !== null || (r.j.test !== null && r.j.test.why === 'stash');
export const running = (r: Racer): boolean => r.j.test !== null && !!TESTS[r.j.test.id].moving && r.j.test.why === 'hazard';

/** Stop for somebody on the way from `a` to `b`, if the racer means to or has no choice. Returns where. */
export function stopFor(sim: RaceSim, r: Racer, a: number, b: number): number | null {
  const list = sim.journey.meetByEdge.get(r.edge);
  if (!list) return null;
  for (const m of [...list].sort((x, y) => x.s - y.s)) {
    if (m.s <= a || m.s > b) continue;
    if (r.j.plan?.meet === m.id && !m.done) return m.s;
    if (!open(sim, r, m)) continue;
    if (encOf(m).sudden && !r.j.test) return m.s;
    ignore(sim, r, m);
  }
  return null;
}
export function arriveAt(sim: RaceSim, r: Racer, s: number): void {
  const m = sim.journey.meetByEdge.get(r.edge)?.find((q) => q.s === s && (r.j.plan?.meet === q.id || (encOf(q).sudden && open(sim, r, q))));
  if (!m) return;
  const choice = r.j.plan?.meet === m.id ? r.j.plan.choice : null;
  openTalk(sim, r, m);
  if (choice && !choose(sim, r, choice)) r.aiNext = sim.t;
}
export const crossed = crossHurdles;
/** How far to the side a racer may go. Engines stay on the road. */
export const width = (sim: RaceSim, r: Racer, motor: boolean): number => { const e = sim.edge(r); return motor || TERRAIN[e.terrain].mode !== 'run' ? e.half - 0.6 : reachOf(e); };

// --- Skill beside a longer task -------------------------------------------------------
const SKILL: Partial<Record<Attr, TestId>> = { agility: 'balance', strength: 'lift', mechanical: 'fix', swimming: 'current', climbing: 'holds', intelligence: 'memory', survival: 'reflex', driving: 'steer', cycling: 'steer', speed: 'dash', stamina: 'lift', combat: 'duel' };
/** Points of success chance for a well played, an average and a failed challenge. Not playing costs nothing. */
const knackOf = (tried: boolean, q: number): number => (!tried ? 0 : q >= PERFECT ? 16 : q >= GOOD ? 8 : -6);
export function sideTest(sim: RaceSim, r: Racer, a: Attr | null, why: 'obstacle' | 'repair'): void {
  r.j.knack = 0;
  const id = a && SKILL[a];
  if (id && plays(r) && sim.journey.on) startTest(sim, r, id, why);
}
/** Take the bonus that was earned, even if the task ended before the challenge did. */
export function takeKnack(r: Racer): number {
  const k = r.j.test;
  if (k && (k.why === 'obstacle' || k.why === 'repair')) { r.j.test = null; r.j.knack = knackOf(k.tried, scoreOf(k)); }
  const n = r.j.knack;
  r.j.knack = 0;
  return n;
}
/** A clover turns the next roll of the dice. */
export function takeClover(r: Racer): number { if (!r.j.clover) return 0; r.j.clover = false; return 25; }

/** Whoever reaches the checkpoint of a bet first has won it. */
export function settleBets(sim: RaceSim, r: Racer): void {
  for (const q of sim.racers) for (const b of [...q.j.bets]) {
    if ((q !== r && b.who !== r.id) || r.checkpoint < b.cp) continue;
    q.j.bets.splice(q.j.bets.indexOf(b), 1);
    const other = q === r ? sim.racers[b.who] : q, m = Math.min(b.amount, other.money);
    other.money -= m; r.money += m; r.stats.moneyEarned += m;
    sim.log(r, 'event', `Won the bet against ${other.name}: ${m} coins`); sim.log(other, 'event', `Lost the bet against ${r.name}: ${m} coins`);
    sim.news('race', `${r.name} won a bet against ${other.name}.`, r.id);
  }
}
