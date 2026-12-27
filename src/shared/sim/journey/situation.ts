import { ATTRS, type Attr } from '../../data/attributes';
import { TESTS } from '../../data/challenges';
import { friendId } from '../../data/encounters/friends';
import { JOURNEY, JOURNEY_LIST } from '../../data/encounters';
import { ITEMS, type ItemTag } from '../../data/items';
import type { Encounter, Taste } from '../../data/journey';
import { FLAVOURS, MOMENT_LIST, MOMENTS, flavourOf, type Flavour, type MomentId } from '../../data/moments';
import { VEHICLES } from '../../data/vehicles';
import { Rng, clamp } from '../../rng';
import { attrOf } from '../formulas';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { holds } from './encounters';
import type { Known } from './state';

/**
 * How a racer is doing, seen from outside. The adventure director keeps a finger on everybody's pulse and reads their
 * situation before it lets anything happen. Nothing in this file changes the race: it only looks.
 */
export interface Pulse {
  t: number;
  /** Excitement and bad luck. Both fade with time. */
  heat: number; rough: number;
  /** When the current drive began and when the current group came together, 0 for neither. */
  wheels: number; group: number;
  /** When this racer last decided something that mattered. */
  decided: number;
  /** How many people in a row were left standing at the roadside. */
  skipped: number;
  /** How often every other racer turned up again, and when they were last close. */
  runs: number[]; near: number[];
  /** What the last minutes were like, in portions that fade. */
  taste: Record<Flavour, number>;
  /** What this racer likes to do, learned from their own choices. */
  likes: Partial<Record<Taste, number>>;
  last: [Flavour | '', Flavour | ''];
  /** Counters at the previous look. */
  seen: number[];
  /** When each kind of moment came last, and since when one has been called for without an answer. */
  at: Partial<Record<MomentId, number>>; since: Partial<Record<MomentId, number>>;
  /** When the director last put something on the road for them. */
  offered: number;
  /** When the director takes the next close look. */
  look: number;
  /** The latest ideas of the director, for anybody who wants to know. */
  diary: { t: number; why: MomentId | ''; enc: string }[];
}
export const newPulse = (n = 15): Pulse => ({
  t: 0, heat: 0, rough: 0, wheels: 0, group: 0, decided: 0, skipped: 0, runs: Array<number>(n).fill(0), near: Array<number>(n).fill(-99),
  taste: Object.fromEntries(FLAVOURS.map((f) => [f, 0])) as Record<Flavour, number>, likes: {}, last: ['', ''], seen: [], at: {}, since: {}, offered: -99, look: 0, diary: [],
});

export const ramp = (v: number, a: number, b: number): number => clamp((v - a) / (b - a), 0, 1);
/** Metres within which racers count as travelling together. */
export const TOGETHER = 50;
const driving = (sim: RaceSim, r: Racer): boolean => { const v = sim.vehicle(r.vehicle); return v !== null && VEHICLES[v.type].kind === 'motor'; };
export const company = (sim: RaceSim, r: Racer, m = TOGETHER): Racer[] => sim.racers.filter((q) => q !== r && q.finishTime === null && sim.isNear(q, r, m));

/** Take in what has happened since the last look. */
export function feelPulse(sim: RaceSim, r: Racer): void {
  const p = r.j.pulse, dt = sim.t - p.t, s = r.stats;
  p.t = sim.t;
  p.heat *= Math.exp(-dt / 75);
  p.rough *= Math.exp(-dt / 210);
  for (const f of FLAVOURS) p.taste[f] *= Math.exp(-dt / 330);
  const now = [s.combatWins, s.combatLosses, s.obstacles, s.failures, s.encounters, s.dodges, s.stumbles, s.recoveries, s.overtakes], was = p.seen.length ? p.seen : now;
  const [won, lost, solved, failed, met, dodged, fell, collapsed, passed] = now.map((v, i) => Math.max(0, v - was[i]));
  p.seen = now;
  p.heat = Math.min(4, p.heat + (won + lost) * 1.3 + solved * 0.5 + failed * 0.4 + met * 0.35 + dodged * 0.2 + fell * 0.4 + collapsed + passed * 0.06);
  p.rough = Math.min(8, p.rough + lost * 1.5 + failed + fell + collapsed * 2);
  if (won) p.rough *= 0.6;
  if (won + lost) { p.taste.contest += 1; p.taste.thrill += 0.5; p.decided = sim.t; }
  if (solved) { p.taste.thrill += 0.5; p.decided = sim.t; }
  p.wheels = !driving(sim, r) ? 0 : p.wheels || sim.t;
  // The first minute everybody runs together. That is a start, not a group.
  const near = r.progress > 0.04 ? company(sim, r) : [];
  p.group = near.length < 2 ? 0 : p.group || sim.t;
  for (const q of near) {
    // Meeting again after losing sight of each other. Friends who travel together do not count.
    if (sim.t - p.near[q.id] > 45 && !sim.allied(r, q)) p.runs[q.id] += p.near[q.id] < 0 ? 0.5 : 1;
    p.near[q.id] = sim.t;
  }
}
/** A choice at the roadside says something about somebody. */
export function learn(sim: RaceSim, r: Racer, e: Encounter, tags: Taste[] | undefined, passed: boolean): void {
  const p = r.j.pulse, f = flavourOf(e);
  if (passed) { p.skipped++; return; }
  p.skipped = 0; p.decided = sim.t;
  p.taste[f] += 1;
  p.last = [p.last[1], f];
  for (const t of tags ?? []) p.likes[t] = Math.min(6, (p.likes[t] ?? 0) + 1);
}

export type Need = 'energy' | 'food' | 'water' | 'rest' | 'spirits' | 'vehicle' | '';
export interface Situation {
  place: number;
  /** Points of the course behind the middle of the field, and ahead of whoever comes next. */
  behind: number; lead: number;
  speed: number;
  /** Seconds at the wheel, in company, and since the last decision that mattered. */
  driving: number; together: number; idle: number;
  crowd: Racer[];
  /** Physical condition from 0 to 1, and what is missing most. */
  body: number; need: Need;
  money: number; tags: Set<ItemTag>; items: Set<string>;
  /** What this character is made for, and what they would rather avoid. */
  best: Attr[]; weak: Attr[];
  /** How helpful they have been, and who remembers it. */
  kind: number; friends: Known[];
  /** The racer they keep running into, if that one is close by. */
  rival: Racer | null; score: number;
  heat: number; rough: number; skipped: number;
  /** How much there is, from 0 to 1, that only this weather or hour, this pack or this reputation makes possible. */
  sky: number; gear: number; habit: number;
}
/** Whoever helps everybody is remembered sooner: from 28 points of affection down to 14. */
export const remembered = (kind: number): number => clamp(28 - kind * 0.35, 14, 28);
/** What the director could still bring about for a racer, by kind of moment. */
const KIND = Object.fromEntries(MOMENT_LIST.map((m) => [m.id, JOURNEY_LIST.filter((e) => e.moment === m.id)])) as Record<MomentId, Encounter[]>;
export const inStore = (sim: RaceSim, r: Racer, id: MomentId): Encounter[] => KIND[id].filter((e) => !r.j.seen.has(e.id) && holds(sim, r, e.when));

/** Encounters between two racers, fights included. */
export const rivalry = (r: Racer, id: number): number => r.j.pulse.runs[id] + 1.6 * r.memory.filter((m) => m.who === id && (m.kind === 'fought' || m.kind === 'betrayed')).length;

export function read(sim: RaceSim, r: Racer): Situation {
  const p = r.j.pulse, racing = sim.racers.filter((q) => q.finishTime === null).map((q) => q.progress).sort((a, b) => a - b), v = sim.vehicle(r.vehicle);
  const crowd = company(sim, r), all = [...ATTRS].sort((a, b) => attrOf(r, b) - attrOf(r, a));
  const wants: [Need, number][] = [['energy', r.energy], ['food', r.hunger + 12], ['water', r.hydration + 12], ['rest', 100 - r.fatigue], ['spirits', r.morale + 25], ['vehicle', v ? (v.fault ? 10 : (v.dur / v.maxDur) * 100) : 100]];
  const low = wants.sort((a, b) => a[1] - b[1])[0];
  const foes = crowd.filter((q) => !sim.allied(q, r)).map((q) => [q, rivalry(r, q.id)] as const).sort((a, b) => b[1] - a[1])[0];
  const next = sim.racers[sim.ranking[r.rank]], kind = r.j.traits.kindness + r.j.traits.generosity * 0.7, bar = remembered(kind);
  // No need to look for what could not come yet anyway.
  const ripe = (id: MomentId): Encounter[] => (sim.t - (p.at[id] ?? -Infinity) < MOMENTS[id].rest ? [] : inStore(sim, r, id));
  const sky = ripe('sky'), gear = ripe('gear'), fame = ripe('habit').map((e) => (e.when!.like ? p.likes[e.when!.like[0]]! - e.when!.like[1] : e.when!.skipped ? p.skipped - e.when!.skipped : 1));
  return {
    place: r.rank, behind: ((racing[racing.length >> 1] ?? r.progress) - r.progress) * 100, lead: r.rank === 1 && next ? (r.progress - next.progress) * 100 : 0,
    speed: r.speed, driving: p.wheels ? sim.t - p.wheels : 0, together: p.group ? sim.t - p.group : 0, idle: sim.t - Math.max(p.decided, 0), crowd,
    body: clamp(low[1] / 100, 0, 1), need: low[1] < 60 ? low[0] : '',
    money: r.money, tags: new Set(r.inv.flatMap((s) => ITEMS[s.item].tags ?? [])), items: new Set(r.inv.map((s) => s.item)),
    best: all.slice(0, 3), weak: all.slice(-3),
    kind, friends: r.j.people.filter((q) => q.rel >= bar && JOURNEY[friendId(q.npc)] !== undefined && sim.t - q.met > 150),
    rival: foes && foes[1] >= 3 ? foes[0] : null, score: foes?.[1] ?? 0,
    heat: p.heat, rough: p.rough, skipped: p.skipped,
    // These are possible most of the time, so they never count as clear: whoever is in real trouble comes first.
    // Weather passes, night comes for everybody: the rarer of the two calls louder.
    sky: !sky.length ? 0 : sky.some((e) => e.when!.weather) ? 0.46 : 0.34,
    gear: gear.length ? 0.28 + Math.min(0.12, gear.length * 0.04) : 0, habit: fame.length ? clamp(0.34 + Math.max(...fame) * 0.05, 0.34, 0.48) : 0,
  };
}

/** How strongly a situation calls for each kind of moment, from 0 to 1. */
const CALL: Record<MomentId, (x: Situation) => number> = {
  wheels: (x) => ramp(x.driving, 60, 140),
  rich: (x) => ramp(x.money, 230, 560),
  friends: (x) => (x.friends.length || x.kind > 24 ? ramp(x.kind + x.friends.length * 6, 8, 46) : 0),
  rivals: (x) => (x.rival ? ramp(x.score, 2.5, 7) : 0),
  together: (x) => (x.crowd.length >= 2 ? ramp(x.together + x.crowd.length * 4, 14, 60) : 0),
  luck: (x) => ramp(x.rough, 1.7, 4),
  behind: (x) => (x.place >= 9 ? ramp(x.behind, 2.5, 9) : 0),
  front: (x) => (x.place === 1 ? ramp(x.lead, 0.5, 3) : 0),
  worn: (x) => ramp(1 - x.body, 0.45, 0.72),
  sky: (x) => x.sky,
  gear: (x) => x.gear,
  habit: (x) => x.habit,
  calm: (x) => 0.24 * (1 - ramp(x.heat, 0.5, 1.4)),
};
export interface Call { id: MomentId; want: number; /** Seconds it has been this clear without an answer. */ wait: number }
/** A situation is clear from here on, and nobody should have to live with it for minutes before something comes of it. */
export const CLEAR = 0.5;
export function calls(sim: RaceSim, r: Racer, x: Situation): Call[] {
  const { at, since } = r.j.pulse;
  return MOMENT_LIST.map((m) => {
    const want = sim.t - (at[m.id] ?? -Infinity) < m.rest ? 0 : CALL[m.id](x), wait = want >= CLEAR && since[m.id] !== undefined ? sim.t - since[m.id]! : 0;
    // The longer it waits, the louder it gets. Peace and quiet never raises its voice.
    return { id: m.id, want: Math.min(1, want * (1 + 0.45 * ramp(wait, 25, 130))), wait };
  }).filter((c) => c.want > 0.12).sort((a, b) => b.want - a.want);
}
/** Remember since when each situation has been clear. */
export function listen(sim: RaceSim, r: Racer, list: Call[]): void {
  const s = r.j.pulse.since;
  for (const m of MOMENT_LIST) { if ((list.find((c) => c.id === m.id)?.want ?? 0) < CLEAR) delete s[m.id]; else s[m.id] ??= sim.t; }
}

// --- How well an encounter suits somebody ----------------------------------------------
const ASKS = new Map<string, { attrs: Attr[]; tags: ItemTag[]; items: string[]; tastes: Taste[]; quick: boolean }>();
function asks(e: Encounter) {
  let a = ASKS.get(e.id);
  if (!a) {
    const all = [e.choices, ...Object.values(e.pages ?? {}).map((p) => p.choices)].flat();
    a = {
      attrs: [...new Set(all.flatMap((c) => [c.check?.attr, c.test && TESTS[c.test].attr, c.need?.attr?.[0]]).filter((q): q is Attr => !!q))],
      tags: all.flatMap((c) => [c.need?.tag, c.check?.tag]).filter((q): q is ItemTag => !!q), items: all.flatMap((c) => c.need?.item ?? []),
      tastes: [...new Set(all.filter((c) => !c.pass).flatMap((c) => c.tags ?? []))],
      quick: e.choices.filter((c) => !c.pass && [c.time ?? 0].flat()[0] <= 5).length >= 2,
    };
    ASKS.set(e.id, a);
  }
  return a;
}
/** Around 1. Higher when a racer's talents, their pack and their habits have something to do with it. */
export function suits(r: Racer, x: Situation, e: Encounter): number {
  const a = asks(e), p = r.j.pulse, f = flavourOf(e);
  let w = 1;
  if (a.attrs.some((q) => x.best.includes(q))) w *= 1.3;
  // Now and then everybody meets the thing they are bad at.
  if (a.attrs.some((q) => x.weak.includes(q))) w *= 1.12;
  if (a.tags.some((q) => x.tags.has(q)) || a.items.some((q) => x.items.has(q))) w *= 1.5;
  w *= 1 + Math.min(0.4, a.tastes.reduce((s, t) => s + (p.likes[t] ?? 0), 0) * 0.04);
  // At full speed nobody stops for long. Somebody who can barely walk is glad of a kind word.
  if (x.speed > 10) w *= a.quick ? 1.3 : 0.85;
  else if (x.speed < 3) w *= f === 'people' || f === 'calm' ? 1.3 : f === 'contest' ? 0.7 : 1;
  // Whoever leaves everybody standing gets things to look at instead of people to talk to.
  if (x.skipped >= 3) w *= f === 'people' ? 0.5 : f === 'wonder' || f === 'laugh' ? 1.4 : 1;
  return w * mixture(r, f);
}
/** People are everywhere on the island, dares and dangers are not. This evens out what there is to choose from. */
const SHARE: Record<Flavour, number> = { people: 0.68, laugh: 1, wonder: 1, calm: 1, thrill: 1.4, contest: 1.4 };
/** Keeps the mixture right: what has been missing for a while becomes likelier, and nothing comes three times in a row. */
export const mixture = (r: Racer, f: Flavour): number => SHARE[f] * (r.j.pulse.last[0] === f && r.j.pulse.last[1] === f ? 0.12 : 1) * (0.12 + 1.5 / (1 + 1.6 * r.j.pulse.taste[f]));

/** Every race has its own favourites, so that the island feels different each time. Between a half and twice the usual chance. */
export function tint(sim: RaceSim, id: string): number {
  let v = sim.journey.tint.get(id);
  if (v === undefined) { let h = ((sim.opts.raceSeed ?? sim.opts.seed) * 2654435761) >>> 0; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0; sim.journey.tint.set(id, (v = 0.5 + new Rng(h).next() * 1.5)); }
  return v;
}
