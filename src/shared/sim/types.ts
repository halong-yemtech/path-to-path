import type { Attr, AttrSet } from '../data/attributes';
import type { Key } from '../data/challenges';
import type { EquipSlot } from '../data/items';
import type { FaultId, VehicleId } from '../data/vehicles';
import type { MapEdge } from '../map/types';
import type { Ease, Journey } from './journey/state';

export type Phase = 'countdown' | 'racing' | 'finished';
export type Pace = 0 | 1 | 2 | 3 | 4;

export type ActivityId =
  | 'ready' | 'running' | 'walking' | 'sprinting' | 'cycling' | 'driving' | 'riding' | 'swimming' | 'climbing' | 'stairs'
  | 'resting' | 'recovering' | 'staggered' | 'fighting' | 'eating' | 'sleeping' | 'shopping' | 'training' | 'repairing'
  | 'puzzle' | 'clearing' | 'negotiating' | 'exploring' | 'sheltering' | 'crossing' | 'choosing' | 'healing'
  | 'researching' | 'helping' | 'boarding' | 'stranded' | 'fishing' | 'finished' | 'jumping' | 'talking' | 'dancing' | 'searching';

export interface Mod { key: string; value: number; until: number; label: string; good: boolean }
export interface Stack { item: string; qty: number; lvl: number }

export type TaskData =
  | { k: 'obstacle'; ob: number; opt: string; helpers: number[] }
  | { k: 'assist'; leader: number }
  | { k: 'building'; node: number; b: number; act: string; arg?: string }
  | { k: 'acquire'; veh: number }
  | { k: 'repair'; veh: number; helpers: number[] }
  | { k: 'refuel'; veh: number }
  | { k: 'use'; item: string }
  | { k: 'read'; item: string }
  | { k: 'stagger' }
  | { k: 'recover' }
  | { k: 'aid'; target: number }
  | { k: 'delay' }
  | { k: 'meet'; meet: number; choice: string; page: string; helpers: number[]; q: number }
  | { k: 'joined'; leader: number }
  | { k: 'stash'; id: number };

export interface Task { act: ActivityId; label: string; t: number; dur: number; data: TaskData }

export interface LogEntry { t: number; kind: LogKind; text: string }
export type LogKind = 'item' | 'combat' | 'vehicle' | 'attr' | 'place' | 'route' | 'overtake' | 'coop' | 'rest' | 'obstacle' | 'event' | 'finish';

export interface MemoryEntry { t: number; who: number; kind: 'helped' | 'shared' | 'betrayed' | 'fought' | 'cooperated' | 'refused' | 'allied'; delta: number }

export interface Decision { t: number; kind: string; pick: string; options: { label: string; score: number }[] }

export interface Stats {
  distance: number; vehicles: number; combatWins: number; combatLosses: number; obstacles: number; failures: number; items: number;
  attrGains: number; coop: number; restTime: number; moneyEarned: number; shortcuts: number; bestRank: number; worstRank: number;
  overtakes: number; repairs: number; rescues: number; buildings: number; recoveries: number;
  /** People stopped for, dangers dodged, and times it went wrong. */
  encounters: number; dodges: number; stumbles: number;
}

/** How a racer moves and stands at this moment, along the road they are on. */
export interface Body {
  /** Speed forward and to the right, in metres per second. */
  vs: number; vl: number;
  /** Which way the body looks, in radians from the direction of the road, and what is left of the turn into this road. */
  face: number; swing: number;
  /** When the held direction last changed, and the number of the last one, so that the page of the player knows what has arrived. */
  steerAt: number; inputs: number;
  /** A climber's long reach lasts until then. */
  reachUntil: number;
  /** Footwork in a fight: metres to the right and towards the opponent, and how much the racer is moving aside. */
  fx: number; fy: number; dodge: number;
}
export interface Racer {
  id: number;
  name: string;
  /** A human owns this racer (they may still hand control to the AI). */
  human: boolean;
  /** The AI currently makes the decisions. */
  ai: boolean;
  connected: boolean;

  base: AttrSet;
  start: AttrSet;
  practice: AttrSet;
  mods: Mod[];

  energy: number; wind: number; hunger: number; hydration: number; fatigue: number; morale: number; balance: number;
  xp: number; level: number; points: number; money: number;

  inv: Stack[];
  equip: Partial<Record<EquipSlot, Stack>>;
  itemCd: Record<string, number>;
  /** Cached equipment effects, rebuilt after any inventory change. */
  gear: Map<string, { add: number; mul: number }> | null;
  /** Vehicles this racer has already decided against. */
  rejected: Set<number>;

  vehicle: number | null;
  /** Driver id when travelling as a passenger. */
  ride: number | null;

  edge: number;
  s: number;
  lat: number;
  lane: number;
  latGoal: number | null;
  atNode: number | null;
  next: number | null;
  passed: number[];
  pace: Pace;
  sprint: boolean;
  resting: boolean;
  restTime: number;
  /** Direction held by the player: on the screen, or along the road when `road` is set (x to the right, y forward). */
  input: { x: number; y: number; road?: boolean };
  autoMove: boolean;
  /** The handbrake of a vehicle is held. */
  brake: boolean;
  /** Metres per second over the ground, in whatever direction. */
  speed: number;
  body: Body;

  task: Task | null;
  combat: number | null;
  ob: { id: number; fails: number; since: number } | null;
  visiting: { node: number; b: number } | null;
  planVisit: number | null;
  waitSince: number;

  known: Set<number>;
  scouted: Set<number>;
  used: Record<string, number>;

  abilityAt: number; abilityUses: number; coopAt: number;
  protectedUntil: number; challengeAt: number; socialAt: number; encounterAt: number; turnbackAt: number; fightTech: boolean;

  /** Opinion of every other racer, -100 to 100. */
  rel: number[];
  /** What strangers have heard about this racer, -100 to 100. */
  rep: number;
  memory: MemoryEntry[];
  alliance: number | null;

  crossings: { mountain: number; river: number };
  checkpoint: number;
  splits: number[];
  progress: number;
  rank: number;
  finishTime: number | null;

  stats: Stats;
  log: LogEntry[];
  aiNext: number;
  /** Race time of the last command from the player. */
  lastCmd: number;
  /** Per-racer personality noise so identical situations do not always resolve the same way. */
  mood: number;
  decisions: Decision[];
  /** How the AI currently plays: it changes its plans as the race develops. */
  strategy: Strategy;
  strategyAt: number;
  /** Which of the five opening routes this racer took. */
  opening: MapEdge['route'];
  /** Everything that happens between the towns: people met, stories, challenges and enhanced abilities. */
  j: Journey;
}
export type Strategy = 'steady' | 'chase' | 'protect' | 'conserve';
export const STRATEGY_NAMES: Record<Strategy, string> = { steady: 'Steady pace', chase: 'Taking risks to catch up', protect: 'Protecting a good position', conserve: 'Saving strength' };

export interface VehicleInst {
  id: number; type: VehicleId;
  node: number; edge: number; s: number; lat: number;
  driver: number; passengers: number[];
  dur: number; maxDur: number; fuel: number; fault: FaultId | null;
  tune: number; tires: boolean;
  price: number; shop: number;
  usedBy: number[];
  /** Things in the boot. They stay with the vehicle when its driver cannot carry them. */
  cargo: Stack[];
}

export interface Obstacle {
  id: number; edge: number; s: number; type: string; diff: number;
  cleared: boolean; by: number; dynamic: boolean; until: number; seen: boolean;
}
export interface Pickup { id: number; edge: number; s: number; lat: number; item: string; taken: boolean; drop: boolean }

export type WeatherId = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'sand' | 'heat' | 'wind' | 'fog';
export interface Weather { id: WeatherId; until: number; intensity: number }

export type CombatAction = 'attack' | 'heavy' | 'defend' | 'dodge' | 'counter' | 'intimidate' | 'escape' | 'surrender' | 'special';
export const COMBAT_ACTIONS: CombatAction[] = ['attack', 'heavy', 'defend', 'dodge', 'counter', 'intimidate', 'special', 'escape', 'surrender'];

export type Stake = { k: 'vehicle'; id: number } | { k: 'item'; item: string } | { k: 'money'; amount: number } | { k: 'none' };

export interface Combat {
  id: number; kind: 'bandits' | 'arena' | 'contest';
  a: number[]; b: number[];
  npc: { name: string; power: number; balance: number; count: number } | null;
  t: number; next: number; round: number;
  edge: number; s: number; node: number;
  stake: Stake; ob: number;
  acts: Record<number, CombatAction>;
  /** Whose next action was given right on the beat. */
  timed: Record<number, number>;
  log: string[];
  last: Record<string, string>;
  /** How well each fighter is having it today. Sharp minds have fewer bad days. */
  form: Record<number, number>;
}

export interface Alliance { id: number; members: number[]; since: number }

export interface Offer {
  id: number; from: number; to: number; until: number;
  kind: 'ally' | 'trade' | 'ride' | 'swap' | 'challenge' | 'help';
  give?: { item?: string; money?: number };
  want?: { item?: string; money?: number };
  stake?: Stake;
}

export interface FeedEvent {
  id: number; t: number; text: string;
  kind: 'race' | 'combat' | 'vehicle' | 'item' | 'attr' | 'coop' | 'world' | 'discovery' | 'story' | 'finish';
  racer: number;
  x?: number; y?: number;
  big?: boolean;
}

export interface ShopLine { item: string; price: number; qty: number }

export type WorldEventId =
  | 'thunderstorm' | 'flooding' | 'bridgecollapse' | 'snowstorm' | 'landslide' | 'banditattack' | 'supplydrop' | 'tempshortcut'
  | 'fuelshortage' | 'merchant' | 'treasure' | 'roadclosure' | 'breakdowns' | 'heatwave' | 'fog';

export type Command =
  /** Held directions. With `road` x is to the right of the racer and y forward, otherwise both are directions on the map. `n` counts them. */
  | { t: 'move'; x: number; y: number; road?: boolean; n?: number }
  | { t: 'brake'; on: boolean }
  | { t: 'pace'; pace: Pace }
  | { t: 'sprint'; on: boolean }
  | { t: 'rest'; on: boolean }
  | { t: 'automove'; on: boolean }
  | { t: 'autopilot'; on: boolean }
  | { t: 'route'; edge: number }
  | { t: 'visit'; b: number | null }
  | { t: 'leave' }
  | { t: 'do'; act: string; arg?: string }
  | { t: 'buy'; item: string }
  | { t: 'sell'; slot: number }
  | { t: 'buyveh'; id: number }
  | { t: 'option'; id: string }
  | { t: 'assist'; target: number }
  | { t: 'use'; slot: number; arg?: string }
  | { t: 'drop'; slot: number }
  | { t: 'stow'; slot: number }
  | { t: 'unstow'; slot: number }
  | { t: 'unequip'; slot: EquipSlot }
  | { t: 'enhance'; attr: Attr }
  | { t: 'take'; id: number }
  | { t: 'exit' }
  | { t: 'repair' }
  | { t: 'refuel' }
  | { t: 'combat'; act: CombatAction }
  | { t: 'joinfight'; id: number }
  | { t: 'challenge'; target: number; stake: Stake }
  | { t: 'ally'; target: number }
  | { t: 'unally' }
  | { t: 'aid'; target: number }
  | { t: 'ride'; target: number }
  | { t: 'swap'; target: number }
  | { t: 'guide'; target: number }
  | { t: 'trade'; target: number; give?: { item?: string; money?: number }; want?: { item?: string; money?: number } }
  | { t: 'offer'; id: number; accept: boolean }
  | { t: 'ability' }
  | { t: 'coop' }
  /** Jump over something, or dodge to a side. */
  | { t: 'jump'; side: -1 | 0 | 1 }
  /** One input of a skill challenge. `at` is the race time at which the key was pressed. */
  | { t: 'hit'; key: Key; at: number }
  /** Stop for somebody at the roadside, answer them, or go on without a word. */
  | { t: 'talk'; id: number }
  | { t: 'choose'; id: string }
  | { t: 'pass' }
  /** Lend a hand to another racer at the roadside. */
  | { t: 'join'; target: number }
  /** Open or search something. */
  | { t: 'search'; id: number }
  /** Put an item down for one that lies here. */
  | { t: 'exchange'; id: number; slot: number }
  | { t: 'ease'; mode: Ease };
