import type { ActivityId, WeatherId } from '../sim/types';
import type { Attr } from './attributes';
import type { Effect } from './characters';
import type { TestId } from './challenges';
import type { ItemTag } from './items';
import type { Flavour, MomentId } from './moments';
import type { NpcId } from './npcs';
import type { StoryId } from './stories';
import type { RegionId, TerrainId } from './terrain';
import type { VehicleId } from './vehicles';

/**
 * The language in which roadside encounters are written. An encounter is pure data: what is going on, who is there,
 * what can be done about it and what comes of it. Adding one to a file in `data/encounters` is all it takes to put it
 * on the island for players, the AI, observers and online races alike.
 */

/** What people say about a racer, each from -100 to 100. */
export type TraitId = 'kindness' | 'honesty' | 'courage' | 'generosity' | 'reliability' | 'selfishness';
export const TRAITS: TraitId[] = ['kindness', 'honesty', 'courage', 'generosity', 'reliability', 'selfishness'];
export const TRAIT_LABEL: Record<TraitId, string> = { kindness: 'Kindness', honesty: 'Honesty', courage: 'Courage', generosity: 'Generosity', reliability: 'Reliability', selfishness: 'Selfishness' };

export type Tier = 'Hostile' | 'Unfriendly' | 'Neutral' | 'Friendly' | 'Trusted' | 'Close';
export const tierName = (v: number): Tier => (v <= -60 ? 'Hostile' : v <= -20 ? 'Unfriendly' : v < 20 ? 'Neutral' : v < 60 ? 'Friendly' : v < 90 ? 'Trusted' : 'Close');

/** Why somebody would pick a choice, matched against the personalities of the AI racers. */
export type Taste = 'kind' | 'greedy' | 'mystery' | 'social' | 'fight' | 'risky' | 'honest' | 'sport' | 'mean' | 'clever' | 'careful' | 'vehicle';

/** Circumstances under which something can happen. Every line that is given has to be true. */
export interface Cond {
  night?: boolean; weather?: WeatherId[]; veh?: boolean; motor?: boolean; foot?: boolean;
  /** Course progress, 0 to 1. */
  from?: number; to?: number;
  flag?: string; not?: string; rel?: [NpcId, number]; trait?: [TraitId, number];
  money?: number; rank?: [number, number]; pack?: boolean;
  /** Another racer is within reach. */
  mate?: boolean;
  item?: string;
  /** Carries or wears something of this kind. */
  tag?: ItemTag;
  /** Has chosen like this at least so often, or has left so many people in a row standing. */
  like?: [Taste, number]; skipped?: number;
}

/** Everything an outcome can do to the race. Numbers in pairs are ranges. */
export interface Fx {
  money?: number | [number, number];
  /** Share of all money that is lost, 0 to 1. */
  tax?: number;
  item?: string | string[];
  /** A random find of this quality, 0 to 1. */
  loot?: number;
  take?: 'item' | 'food' | (string & {});
  restore?: Partial<Record<'energy' | 'hunger' | 'hydration' | 'fatigue' | 'morale' | 'wind' | 'balance', number>>;
  attr?: [Attr | 'random', number];
  xp?: number;
  mod?: Effect; mods?: Effect[]; label?: string;
  rel?: number | [NpcId, number];
  trait?: Partial<Record<TraitId, number>>;
  rep?: number;
  /** Learn about the obstacles this many roads ahead. */
  reveal?: number;
  trail?: boolean;
  vehicle?: VehicleId[]; repair?: boolean; tune?: boolean;
  /** Seconds of standing still, or of getting up again. */
  delay?: number | [number, number]; stumble?: number;
  /** Metres gained by a shortcut on this road. */
  skip?: number;
  fight?: number; shield?: number; token?: number;
  /** Seconds taken off the ability cooldown. */
  ability?: number;
  flag?: string | string[];
  later?: Later | Later[];
  story?: [StoryId, string, ('done' | 'failed')?];
  /** Effects on the other racer who is part of this. */
  peer?: Fx; bond?: number; ally?: boolean; bet?: number;
  /** Effects on every racer close by who is free to enjoy them. */
  crew?: Fx;
  /** Damage to the vehicle, in points of its durability. */
  wear?: number;
  /** Puts a stash on the road ahead that only this racer knows about. */
  stash?: number;
  cleanse?: boolean;
  news?: string;
}
/** Something that comes back to a racer minutes later. */
export interface Later {
  /** Seconds from now. */
  in: [number, number];
  /** Not before this much of the course is done. */
  p?: number;
  /** Another encounter that will be waiting on the road. */
  enc?: string;
  /** Or something that simply happens. */
  say?: string; fx?: Fx;
}

export interface Outcome { w?: number; if?: Cond; say: string; fx?: Fx }

export interface Choice {
  id: string; label: string;
  /** Seconds it takes. In pairs: for the slowest and for the most able. */
  time?: number | [number, number];
  act?: ActivityId;
  energy?: number; cost?: number;
  need?: { attr?: [Attr, number]; item?: string; tag?: ItemTag; veh?: boolean; foot?: boolean; token?: number; rel?: number; flag?: string; mate?: boolean; pack?: boolean };
  /** Attribute check. With 'peer' the difficulty is what the other racer can do. */
  check?: { attr: Attr; diff: number | 'peer'; tag?: ItemTag };
  /** Skill challenge that has to be played. */
  test?: TestId;
  /** Asks a racer nearby to lend a hand: quicker, and both are rewarded. */
  coop?: boolean;
  /** What the player can know beforehand. */
  gain?: string; risk?: string;
  out?: Outcome[]; bad?: Outcome[];
  /** Another page of the same conversation. */
  go?: string;
  /** Moves on without any delay. */
  pass?: boolean;
  /** The conversation goes on afterwards. */
  stay?: boolean;
  tags?: Taste[];
}

export type Group = 'friendly' | 'humorous' | 'danger' | 'mystery' | 'rival' | 'story' | 'special';
export type Sound = 'talk' | 'laugh' | 'danger' | 'mystery' | 'animal' | 'cheer' | 'sad' | 'coins';

export interface Encounter {
  id: string; name: string; group: Group;
  /** Situation in one line, shown under the name. */
  desc: string;
  /** Opening words. One of them is picked. */
  say: string[];
  npc?: NpcId;
  /** Picture of an object or animal, when nobody or not only somebody is there. */
  prop?: string;
  regions?: RegionId[]; terrains?: TerrainId[]; when?: Cond;
  /** Relative chance to turn up. 1 is usual. */
  weight?: number;
  rare?: boolean;
  /** Danger that cannot be walked past. After this many seconds the choice marked `pass` or the first one happens. */
  sudden?: number;
  /** The world changes for everybody once somebody has dealt with it. `done` tells what others see. */
  shared?: string;
  /** Only comes about as a consequence of something else. */
  follow?: boolean;
  /** Only the adventure director brings it about, when a racer is in this situation. */
  moment?: MomentId;
  /** What it adds to the mixture, when that is not plain from the kind of encounter. */
  flavour?: Flavour;
  /** Takes place with a real racer who is close by. */
  peer?: boolean;
  /** What the two racers have to think of each other, from -100 to 100. */
  bond?: [number, number];
  story?: StoryId;
  choices: Choice[];
  pages?: Record<string, { say: string; choices: Choice[] }>;
  /** What running past without a word leads to. */
  ignore?: Fx;
  sound?: Sound;
  /** How the person at the roadside moves. */
  pose?: 'idle' | 'think' | 'work' | 'cheer' | 'hurt' | 'rest' | 'fight';
}
