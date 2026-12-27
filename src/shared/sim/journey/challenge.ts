import { TESTS, type Key, type TestId } from '../../data/challenges';
import { clamp } from '../../rng';
import { addOf, attrOf } from '../formulas';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import type { TestRun } from './state';

/**
 * Skill challenges. The race itself judges every key press, so nobody can gain anything by changing their own copy of
 * the game. The AI, and players who prefer decisions to reflexes, get a result that follows from their attributes.
 */
export const GOOD = 0.5, PERFECT = 0.85;
/** How far the clock of a player may be off when a key press arrives. */
const LAG = 0.4;

export function startTest(sim: RaceSim, r: Racer, id: TestId, why: TestRun['why'], hazard = ''): TestRun {
  const d = TESTS[id], rng = sim.rng;
  const relaxed = r.j.ease === 'relaxed', slow = relaxed ? 1.35 : 1;
  const skill = clamp((attrOf(r, d.attr) - 50) / 50, -1, 1);
  const from = sim.t, lead = d.lead * slow, gap = d.gap * slow;
  const n = Math.round(d.n[1] - (d.n[1] - d.n[0]) * (0.5 + skill / 2));
  const k: TestRun = {
    id, from, end: from + 4, why, hazard, beats: [], rows: [], lane: 0, window: d.window * (1 + skill * 0.4) * (relaxed ? 1.7 : 1) * (1 + addOf(r, 'jump') * (id === 'leap' ? 1 : 0)),
    tilt: 0, vel: 0, pull: 0, swing: rng.range(0, 6), seen: from, presses: 0, need: 0, last: '', pause: null, idx: 0, showEnd: 0, result: null, tried: false,
  };
  if (d.mode === 'beats') {
    let prev: Key | null = null;
    for (let i = 0; i < n; i++) { const keys: Key[] = d.keys.length > 2 ? d.keys.filter((q) => q !== prev) : d.keys; prev = rng.pick(keys); k.beats.push({ at: from + lead + i * gap, key: prev, got: 0 }); }
    k.end = from + lead + (n - 1) * gap + k.window + 0.25;
  } else if (d.mode === 'order') {
    for (let i = 0; i < n; i++) k.beats.push({ at: from + lead + i * gap, key: rng.pick(d.keys), got: 0 });
    k.showEnd = from + lead + n * gap + 0.15;
    k.end = k.showEnd + d.secs! * slow;
  } else if (d.mode === 'hold') { k.pull = (1.5 - skill * 0.65) * (relaxed ? 0.55 : 1); k.end = from + d.secs!; }
  else if (d.mode === 'lanes') {
    for (let i = 0; i < n; i++) { const free = rng.int(0, 2), more = rng.next() < 0.3 + skill * 0.25 ? rng.int(0, 2) : free; k.rows.push((1 << free) | (1 << more)); k.beats.push({ at: from + lead + i * gap, key: 'left', got: 0 }); }
    k.end = from + lead + (n - 1) * gap + 0.3;
  } else {
    k.need = n * (relaxed ? 0.6 : 1);
    k.end = from + d.lead + d.secs! * (relaxed ? 1.2 : 1);
    if (id === 'feast') { const a = from + d.lead + d.secs! * 0.45; k.pause = [a, a + 1]; }
  }
  r.j.test = k;
  return k;
}

/** How well it is going so far, 0 to 1. */
export function scoreOf(k: TestRun): number {
  if (k.result !== null) return k.result;
  const d = TESTS[k.id];
  if (d.mode === 'beats' || d.mode === 'lanes') return k.beats.reduce((s, b) => s + b.got, 0) / k.beats.length;
  if (d.mode === 'order') return (k.idx / k.beats.length) * (k.idx < k.beats.length ? 0.45 : 1);
  if (d.mode === 'hold') return clamp(1.05 - k.presses * 0.55, 0, 1);
  return clamp((k.presses / k.need) * 0.8, 0, 1);
}

/** One key press. `at` is when the player pressed it, according to their own screen. */
export function hitTest(sim: RaceSim, r: Racer, key: Key, at: number): boolean {
  const k = r.j.test;
  if (!k || k.result !== null) return false;
  const d = TESTS[k.id];
  if (!d.keys.includes(key)) return false;
  const t = Number.isFinite(at) ? clamp(at, sim.t - LAG, sim.t + 0.1) : sim.t;
  k.tried = true;
  if (d.mode === 'beats') {
    const b = k.beats.filter((q) => q.got === 0).sort((x, y) => Math.abs(x.at - t) - Math.abs(y.at - t))[0];
    if (!b) return false;
    const off = Math.abs(b.at - t);
    // Far too early does nothing. A little too early, or the wrong key, spoils this one.
    if (off > k.window * 2.2 && t < b.at) return false;
    b.got = off <= k.window && key === b.key ? 1 - (off / k.window) * 0.45 : -0.001;
    if (k.beats.every((q) => q.got !== 0)) k.result = Math.max(0, scoreOf(k));
    return true;
  }
  if (d.mode === 'order') {
    if (t < k.showEnd) return false;
    if (key !== k.beats[k.idx].key) { k.result = (k.idx / k.beats.length) * 0.45; return true; }
    k.idx++;
    if (k.idx >= k.beats.length) k.result = clamp(1.05 - ((t - k.showEnd) / (k.end - k.showEnd)) * 0.45, GOOD, 1);
    return true;
  }
  if (d.mode === 'hold') { k.vel += key === 'left' ? -0.55 : 0.55; return true; }
  if (d.mode === 'lanes') { k.lane = clamp(k.lane + (key === 'left' ? -1 : 1), -1, 1); return true; }
  if (t < k.from + d.lead - 0.15) return false;
  if (d.keys.length > 1 && key === k.last) return false;
  k.last = key;
  if (k.pause && t >= k.pause[0] && t <= k.pause[1]) { k.presses = Math.max(0, k.presses - 1.5); return true; }
  k.presses++;
  if (k.presses >= k.need * 1.25) k.result = 1;
  return true;
}

/** Advance a running challenge. Returns its result once it is over. */
export function stepTest(sim: RaceSim, r: Racer, dt: number): number | null {
  const k = r.j.test;
  if (!k) return null;
  const d = TESTS[k.id];
  if (d.mode === 'hold' && k.result === null && sim.t > k.from + d.lead) {
    const w = sim.t * 1.7 + k.swing, gust = Math.sin(w) * 0.8 + Math.sin(w * 2.3 + 1) * 0.5;
    // Held keys work as well as taps.
    const held = Math.abs(r.input.x) > 0.3 ? Math.sign(r.input.x) : 0;
    if (held) k.tried = true;
    k.vel += (k.tilt * 1.6 * k.pull + gust * k.pull + held * 4.2 - k.vel * 0.9) * dt;
    k.tilt += k.vel * dt;
    k.presses += Math.max(0, Math.abs(k.tilt) - 0.45) * dt * 0.7;
    if (Math.abs(k.tilt) >= 1) { k.tilt = Math.sign(k.tilt); k.result = clamp((sim.t - k.from) / (k.end - k.from), 0, 1) * 0.45; }
  }
  if (d.mode === 'lanes') for (let i = 0; i < k.beats.length; i++) { const b = k.beats[i]; if (b.got === 0 && sim.t >= b.at) b.got = k.rows[i] & (1 << (k.lane + 1)) ? 1 : -0.001; }
  if (k.result === null && sim.t < k.end) return null;
  const q = clamp(k.result ?? scoreOf(k), 0, 1);
  r.j.test = null;
  return q;
}

/** What somebody with these attributes would achieve, for the AI and for players who chose decisions over reflexes. */
export function rollTest(sim: RaceSim, r: Racer, id: TestId): number {
  return clamp(0.32 + attrOf(r, TESTS[id].attr) * 0.0056 + (sim.luck(r) - 50) * 0.0008 + sim.rng.range(-0.27, 0.27), 0, 1);
}
/** Chance to succeed for the same people, 0 to 1. */
export const testOdds = (sim: RaceSim, r: Racer, id: TestId): number => clamp((0.32 + attrOf(r, TESTS[id].attr) * 0.0056 + (sim.luck(r) - 50) * 0.0008 + 0.27 - GOOD) / 0.54, 0, 1);
/** Seconds a challenge takes for somebody average. */
export function testSecs(id: TestId): number {
  const d = TESTS[id], n = (d.n[0] + d.n[1]) / 2;
  return d.mode === 'beats' || d.mode === 'lanes' ? d.lead + (n - 1) * d.gap + 0.6 : d.mode === 'order' ? d.lead + n * d.gap + 3.5 : d.mode === 'hold' ? d.secs! : d.lead + d.secs!;
}
/** Whether this racer plays challenges by hand. */
export const plays = (r: Racer): boolean => !r.ai && r.j.ease !== 'choice';
