import type { Key, TestId } from '../../data/challenges';
import type { NpcId } from '../../data/npcs';
import type { HurdleId, StashId } from '../../data/roadside';
import type { StoryId } from '../../data/stories';
import { TRAITS } from '../../data/journey';
import { FLAVOURS, type MomentId } from '../../data/moments';
import { ITEMS } from '../../data/items';
import type { RaceSim } from '../race';
import type { Racer } from '../types';
import { ampOf } from './enhance';
import { scoreOf } from './challenge';
import { ahead, canJoin, choicesOf, encOf, meetById, type ChoiceView } from './encounters';
import { count, useBlock } from './items';
import { hurdleAhead, stashNear } from './move';
import { standing } from './relations';
import { calls, read, type Need } from './situation';
import type { Chapter, Ease, Note, TestRun } from './state';

/** What the journey looks like from outside. Words that never change stay in the data files; only their ids travel. */
export interface MeetCard {
  id: number; enc: string; face: number; peer: number; page: string;
  /** Metres to go, 0 while standing there. */
  dist: number; talking: boolean;
  /** Somebody who can be spoken to but does not call out, so that the road stays peaceful for a while. */
  quiet: boolean;
  /** Seconds left to answer, 0 when there is no hurry. */
  left: number; sudden: boolean; rel: number; choices: ChoiceView[];
  /** The situation that brought this about, if there was one. */
  why: MomentId | '';
  /** The choice that was already made from afar. */
  plan: string | null; stop: boolean; pick: string | null;
}
export interface TestView {
  id: TestId; why: TestRun['why']; hazard: string; from: number; end: number; beats: [at: number, key: Key, got: number][]; rows: number[]; lane: number; window: number;
  tilt: number; presses: number; need: number; idx: number; showEnd: number; pause: [number, number] | null; score: number; last: string;
}
export interface JourneySelf {
  card: MeetCard | null; test: TestView | null;
  stash: { id: number; type: StashId } | null;
  /** Something on the ground that does not fit into the pack. */
  swap: { id: number; item: string } | null;
  joins: number[]; result: Note | null; spots: number[]; ease: Ease;
  /** Why the item in each slot cannot be used, empty when it can. */
  blocks: string[];
  /** Metres to something on the road that calls for a jump or a side step, -1 for none. */
  hurdle: number;
  /** Seconds until the next jump, dodge or reach is possible. */
  hop: number;
}
export interface JourneyDetail {
  talk: null | { enc: string; face: number; peer: number; why: MomentId | ''; page: string; options: string[]; pick: string | null; test: TestId | null };
  amp: { boost: boolean; long: boolean; twice: boolean; evolved: number; fragments: number; awake: boolean; quick: boolean; clover: boolean; power: number };
  recent: { item: string; t: number }[];
  traits: number[];
  people: { npc: NpcId; face: number; rel: number }[];
  quests: { id: StoryId; note: string; state: 'open' | 'done' | 'failed' }[];
  chapters: Chapter[];
  /** What is still to come from earlier decisions: where it began, and in how many seconds at the earliest. */
  due: { from: string; left: number }[];
  bets: { who: number; amount: number; cp: number }[];
}
/** What the adventure director sees in a racer. Only shown in developer mode. */
export interface DirectorView {
  heat: number; rough: number; idle: number; next: number; need: Need; behind: number; company: number; taste: number[];
  calls: [id: MomentId, want: number][]; diary: { t: number; why: MomentId | ''; enc: string }[];
}
export function directorView(sim: RaceSim, r: Racer): DirectorView {
  const p = r.j.pulse, x = read(sim, r);
  return {
    heat: r2(p.heat), rough: r2(p.rough), idle: Math.round(x.idle), next: Math.max(0, Math.round(Math.max(r.j.meetAt, r.j.calmUntil) - sim.t)), need: x.need, behind: r1(x.behind), company: x.crowd.length,
    taste: FLAVOURS.map((f) => r2(p.taste[f])), calls: calls(sim, r, x).slice(0, 5).map((c) => [c.id, r2(c.want)]), diary: p.diary.slice(-5),
  };
}
export interface MeetView { id: number; enc: string; edge: number; s: number; lat: number; face: number; owner: number; peer: number; by: number; done: boolean }
export interface StashView { id: number; type: StashId; edge: number; s: number; lat: number; hid: boolean; open: boolean; owner: number }
export interface HurdleView { id: number; type: HurdleId; edge: number; s: number; lat: number }

const r2 = (v: number) => Math.round(v * 100) / 100, r1 = (v: number) => Math.round(v * 10) / 10;

export function journeySelf(sim: RaceSim, r: Racer): JourneySelf | null {
  if (!sim.journey.on) return null;
  const j = r.j, racing = sim.phase === 'racing' && r.finishTime === null;
  const met = !racing ? null : j.talk ? meetById(sim, j.talk.meet) ?? null : ahead(sim, r) ?? (j.plan && meetById(sim, j.plan.meet)) ?? null, m = met ?? (racing ? ahead(sim, r, true) : null);
  const enc = m && encOf(m), k = j.test;
  const full = sim.freeSlots(r) <= 0;
  const p = !full || !racing ? undefined : sim.pickByEdge[r.edge].find((q) => !q.taken && Math.abs(q.s - r.s) < 4.5 && Math.abs(q.lat - r.lat) < 3.5);
  const x = racing && !sim.busy(r) && !r.ob ? stashNear(sim, r) : null, h = racing && r.vehicle === null ? hurdleAhead(sim, r, 26) : null;
  return {
    card: m && enc ? {
      id: m.id, enc: m.enc, face: m.face, peer: m.peer, page: j.talk?.page ?? '', dist: j.talk ? 0 : Math.max(0, Math.round(m.s - r.s)), talking: j.talk !== null, quiet: met === null,
      left: enc.sudden && j.talk && !j.talk.pick && !r.task ? Math.max(0, r1(j.talk.until - sim.t)) : 0, sudden: !!enc.sudden, rel: Math.round(standing(r, enc.npc, m.face)), why: m.why,
      choices: choicesOf(sim, r, m, j.talk?.page ?? ''), plan: j.plan?.choice ?? null, stop: j.plan !== null, pick: j.talk?.pick?.id ?? (r.task?.data.k === 'meet' ? r.task.data.choice : null),
    } : null,
    test: k && {
      id: k.id, why: k.why, hazard: k.why === 'stash' ? '' : k.hazard, from: r2(k.from), end: r2(k.end), beats: k.beats.map((b) => [r2(b.at), b.key, r2(b.got)]), rows: k.rows, lane: k.lane, window: r2(k.window),
      tilt: r2(k.tilt), presses: r2(k.presses), need: r2(k.need), idx: k.idx, showEnd: r2(k.showEnd), pause: k.pause, score: r2(scoreOf(k)), last: k.last,
    },
    stash: x && { id: x.id, type: x.type }, swap: p ? { id: p.id, item: p.item } : null,
    joins: racing && j.talk === null ? sim.racers.filter((q) => canJoin(sim, r, q)).map((q) => q.id) : [],
    result: j.result, spots: [...j.spots], ease: j.ease, blocks: r.inv.map((s) => useBlock(sim, r, ITEMS[s.item])), hurdle: h ? r1(h.s - r.s) : -1, hop: Math.max(0, r1(j.jumpAt - sim.t)),
  };
}

export function journeyDetail(sim: RaceSim, r: Racer): JourneyDetail {
  const j = r.j, a = j.amp, m = j.talk && meetById(sim, j.talk.meet);
  return {
    talk: m && j.talk ? {
      enc: m.enc, face: m.face, peer: m.peer, why: m.why, page: j.talk.page, options: choicesOf(sim, r, m, j.talk.page).filter((c) => c.ok).map((c) => c.id),
      pick: j.talk.pick?.id ?? (r.task?.data.k === 'meet' ? r.task.data.choice : null), test: j.test?.why === 'meet' ? j.test.id : null,
    } : null,
    amp: { boost: a.boost, long: a.long, twice: a.twice || a.again, evolved: Math.max(0, Math.round(a.evolved - sim.t)), fragments: count(r, 'fragment'), awake: a.awake, quick: a.quick, clover: j.clover, power: r2(ampOf(sim, r).power) },
    recent: j.recent.slice(-5), traits: TRAITS.map((t) => Math.round(j.traits[t])),
    people: [...j.people].sort((p, q) => Math.abs(q.rel) - Math.abs(p.rel)).slice(0, 7).map((p) => ({ npc: p.npc, face: p.face, rel: Math.round(p.rel) })),
    quests: j.quests.slice(-6).map(({ id, note, state }) => ({ id, note, state })), chapters: j.chapters.slice(-6).map((c) => ({ ...c, t: Math.round(c.t) })),
    due: j.due.slice(0, 6).map((d) => ({ from: d.from, left: Math.max(0, Math.round(d.at - sim.t)) })), bets: j.bets,
  };
}
export const meetViews = (sim: RaceSim): MeetView[] => sim.journey.meets.map((m) => ({ id: m.id, enc: m.enc, edge: m.edge, s: r1(m.s), lat: r1(m.lat), face: m.face, owner: m.owner, peer: m.peer, by: m.by, done: m.done }));
export const stashViews = (sim: RaceSim): StashView[] => sim.journey.stashes.map((x) => ({ id: x.id, type: x.type, edge: x.edge, s: r1(x.s), lat: r1(x.lat), hid: x.hidden > 0, open: x.open, owner: x.owner }));
export const hurdleViews = (sim: RaceSim): HurdleView[] => sim.journey.hurdles.map((h) => ({ id: h.id, type: h.type, edge: h.edge, s: r1(h.s), lat: r1(h.lat) }));
