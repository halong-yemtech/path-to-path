import type { Key, TestId } from '../../data/challenges';
import type { Later, TraitId } from '../../data/journey';
import type { NpcId } from '../../data/npcs';
import type { HurdleId, StashId } from '../../data/roadside';
import type { MomentId } from '../../data/moments';
import type { StoryId } from '../../data/stories';
import type { Tale } from './chronicle';
import { newPulse, type Pulse } from './situation';

/** How a player wants to be challenged: in real time, with more time, or by a plain decision without any timing. */
export type Ease = 'action' | 'relaxed' | 'choice';

/** A person or thing at the roadside. It exists for everybody; what it means to somebody is personal. */
export interface Meet {
  id: number; enc: string; edge: number; s: number; lat: number;
  /** Which of the faces the person has. */
  face: number;
  /** Only this racer can stop here, -1 for everybody. */
  owner: number;
  /** The real racer who is part of it, -1 for none. */
  peer: number;
  until: number;
  /** The situation that brought it about, empty when it was simply on the way. */
  why: MomentId | '';
  /** Who dealt with it first, for things that can only be dealt with once. */
  by: number; done: boolean;
}
export interface Stash {
  id: number; type: StashId; edge: number; s: number; lat: number;
  hidden: number; quality: number; open: boolean; by: number;
  /** Known only to this racer, -1 for everybody who notices it. */
  owner: number;
}
export interface Hurdle { id: number; type: HurdleId; edge: number; s: number; lat: number }

/** What is shared by everybody in the race. */
export interface JourneyWorld {
  on: boolean;
  meets: Meet[]; meetByEdge: Map<number, Meet[]>;
  stashes: Stash[]; stashByEdge: Stash[][];
  hurdles: Hurdle[]; hurdleByEdge: Hurdle[][];
  /** How likely each encounter is in this race. Every race has its own favourites. */
  tint: Map<string, number>;
  /** What people will talk about afterwards. */
  tales: Tale[];
  /** No group is surprised twice in a short time. */
  crowdAt: number;
}

export interface TestRun {
  id: TestId; from: number; end: number; why: 'meet' | 'hazard' | 'stash' | 'repair' | 'obstacle';
  /** Name of the danger, for challenges on the move. */
  hazard: string;
  beats: { at: number; key: Key; got: number }[];
  /** Free lanes per row, as a bit mask of left, middle and right. */
  rows: number[]; lane: number;
  window: number;
  /** Position between -1 and 1 while keeping balance, and how strong the pull is. */
  tilt: number; vel: number; pull: number; swing: number; seen: number;
  /** Key presses, or how long the balance was nearly lost. */
  presses: number; need: number; last: Key | ''; pause: [number, number] | null;
  /** Steps of a sequence that were repeated correctly. */
  idx: number; showEnd: number;
  /** Set when it ended early, 0 to 1. */
  result: number | null;
  /** The player did something at all. */
  tried: boolean;
}

export interface Known { npc: NpcId; face: number; rel: number; met: number }
export interface Quest { id: StoryId; note: string; state: 'open' | 'done' | 'failed'; t: number }
export interface Due { at: number; p: number; from: string; face: number; npc: NpcId | null; later: Later; stash?: number }
/** What happened at the roadside, in a form that is small enough to send: the words are looked up in the data. */
export interface Chapter { t: number; enc: string; pick: string; ok: boolean; page: string; o: number; gains: string[]; peer: number; face: number }
export interface Talk {
  meet: number; page: string; since: number; until: number;
  /** A choice whose skill challenge is still being played. */
  pick: { id: string; helpers: number[]; favor: boolean; dur: number } | null;
}
export interface Note { t: number; title: string; text: string; ok: boolean; gains: string[] }

/** Ability enhancements that wait for the next use, or last for a while. */
export interface Amp { boost: boolean; long: boolean; twice: boolean; again: boolean; evolved: number; fragments: number; awake: boolean; quick: boolean }

/** Everything the journey remembers about one racer. */
export interface Journey {
  ease: Ease;
  talk: Talk | null;
  /** Somebody ahead the racer means to stop for, and what they will say. */
  plan: { meet: number; choice: string | null } | null;
  test: TestRun | null;
  result: Note | null;
  seen: Set<string>;
  passed: Set<number>;
  /** Hidden finds this racer has noticed. */
  spots: Set<number>;
  looked: Set<number>;
  people: Known[];
  traits: Record<TraitId, number>;
  flags: Record<string, number>;
  due: Due[];
  quests: Quest[];
  chapters: Chapter[];
  recent: { item: string; t: number }[];
  amp: Amp;
  /** Items of a group that is active until then. */
  boosts: Record<string, number>;
  clover: boolean; packs: number; gold: boolean; kit: number;
  bets: { who: number; amount: number; cp: number }[];
  air: { from: number; until: number; side: number; ok: boolean } | null;
  jumpAt: number;
  hits: Set<number>;
  /** Extra chance earned with a skill challenge that runs beside a longer task. */
  knack: number;
  /** Pacing. */
  meetAt: number; hazardAt: number; lastHazard: string; storyAt: number; calmUntil: number; rares: number; think: number;
  /** What the adventure director knows about this racer. */
  pulse: Pulse;
}

export const newJourneyWorld = (edges: number, on: boolean): JourneyWorld => ({
  on, meets: [], meetByEdge: new Map(), stashes: [], stashByEdge: Array.from({ length: edges }, () => []), hurdles: [], hurdleByEdge: Array.from({ length: edges }, () => []), tint: new Map(), tales: [], crowdAt: 0,
});

export const newJourney = (first: number): Journey => ({
  ease: 'action', talk: null, plan: null, test: null, result: null, seen: new Set(), passed: new Set(), spots: new Set(), looked: new Set(), people: [],
  traits: { kindness: 0, honesty: 0, courage: 0, generosity: 0, reliability: 0, selfishness: 0 }, flags: {}, due: [], quests: [], chapters: [], recent: [],
  amp: { boost: false, long: false, twice: false, again: false, evolved: 0, fragments: 0, awake: false, quick: false }, boosts: {},
  clover: false, packs: 0, gold: false, kit: 0, bets: [], air: null, jumpAt: 0, hits: new Set(), knack: 0,
  // The first minute belongs to the start and to the first choice of a road. Dangers come after that.
  meetAt: first, hazardAt: first + 12, lastHazard: '', storyAt: 0, calmUntil: 0, rares: 0, think: 0, pulse: newPulse(),
});
