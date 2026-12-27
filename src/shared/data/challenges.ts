import type { Attr } from './attributes';

export type TestId =
  | 'dodge' | 'leap' | 'balance' | 'holds' | 'current' | 'steer' | 'lock' | 'fix' | 'duel' | 'rhythm' | 'memory' | 'wrestle' | 'dash' | 'lift' | 'feast' | 'reflex';
export type Key = 'left' | 'right' | 'up' | 'down' | 'act';

export interface TestDef {
  id: TestId; name: string; help: string;
  /**
   * beats: press the right key at the right moment. order: remember a sequence, then repeat it.
   * hold: keep upright with left and right. lanes: be in the free lane when each row arrives. mash: press fast enough.
   */
  mode: 'beats' | 'order' | 'hold' | 'lanes' | 'mash';
  /** The attribute that makes it easier. */
  attr: Attr;
  keys: Key[];
  /** How many beats, rows or presses, fewest and most. */
  n: [number, number];
  /** Seconds before the first beat, and between two. */
  lead: number; gap: number;
  /** Half of the time window around a beat for an average attribute. */
  window: number;
  /** Total seconds for modes without beats. */
  secs?: number;
  /** The racer keeps running while this goes on. */
  moving?: boolean;
  /** Words shown for each key. */
  words?: Partial<Record<Key, string>>;
}

const list: TestDef[] = [
  { id: 'dodge', name: 'Quick dodge', help: 'Press the direction shown before it hits you.', mode: 'beats', attr: 'agility', keys: ['left', 'right'], n: [1, 1], lead: 1.25, gap: 0.8, window: 0.55, moving: true, words: { left: 'Dodge left', right: 'Dodge right' } },
  { id: 'leap', name: 'Timed leap', help: 'Jump when the marker is in the green zone.', mode: 'beats', attr: 'agility', keys: ['act'], n: [1, 1], lead: 1.3, gap: 0.8, window: 0.34, moving: true, words: { act: 'Jump' } },
  { id: 'balance', name: 'Keep your balance', help: 'Tap or hold left and right to stay upright.', mode: 'hold', attr: 'agility', keys: ['left', 'right'], n: [1, 1], lead: 0.8, gap: 0, window: 0, secs: 6 },
  { id: 'holds', name: 'Handholds', help: 'Reach for the hold that lights up.', mode: 'beats', attr: 'climbing', keys: ['left', 'right', 'up'], n: [3, 4], lead: 1.1, gap: 0.95, window: 0.42, moving: true, words: { left: 'Left hold', right: 'Right hold', up: 'Reach up' } },
  { id: 'current', name: 'Read the current', help: 'Swim against the pull and around the rocks.', mode: 'beats', attr: 'swimming', keys: ['left', 'right', 'up'], n: [3, 4], lead: 1.1, gap: 1, window: 0.44, moving: true, words: { left: 'Pull left', right: 'Pull right', up: 'Dive' } },
  { id: 'steer', name: 'Hold the road', help: 'Steer into the free lane before each row arrives.', mode: 'lanes', attr: 'driving', keys: ['left', 'right'], n: [4, 5], lead: 1.4, gap: 1.15, window: 0, moving: true },
  { id: 'lock', name: 'Pick the lock', help: 'Set each pin while it is in the green zone.', mode: 'beats', attr: 'mechanical', keys: ['act'], n: [3, 3], lead: 1.2, gap: 1.25, window: 0.2, words: { act: 'Set the pin' } },
  { id: 'fix', name: 'Put it together', help: 'Watch the order of the parts, then repeat it.', mode: 'order', attr: 'mechanical', keys: ['left', 'right', 'up', 'down'], n: [4, 5], lead: 0.5, gap: 0.55, window: 0, secs: 7, words: { left: 'Wrench', right: 'Belt', up: 'Spark plug', down: 'Bolt' } },
  { id: 'duel', name: 'Trading blows', help: 'Block, dodge and strike on the beat.', mode: 'beats', attr: 'combat', keys: ['left', 'right', 'down', 'act'], n: [5, 6], lead: 1.2, gap: 0.9, window: 0.32, words: { left: 'Dodge left', right: 'Dodge right', down: 'Block', act: 'Strike' } },
  { id: 'rhythm', name: 'Follow the beat', help: 'Press each key as it reaches the line.', mode: 'beats', attr: 'agility', keys: ['left', 'right', 'up', 'down'], n: [6, 8], lead: 1.3, gap: 0.68, window: 0.24, words: { left: 'Left', right: 'Right', up: 'Up', down: 'Down' } },
  { id: 'memory', name: 'Memory game', help: 'Remember the symbols, then repeat them.', mode: 'order', attr: 'intelligence', keys: ['left', 'right', 'up', 'down'], n: [4, 6], lead: 0.5, gap: 0.6, window: 0, secs: 8, words: { left: 'Moon', right: 'Sun', up: 'Star', down: 'Wave' } },
  { id: 'wrestle', name: 'Arm wrestling', help: 'Press fast to push the arm down.', mode: 'mash', attr: 'strength', keys: ['act'], n: [16, 26], lead: 0.8, gap: 0, window: 0, secs: 5, words: { act: 'Push' } },
  { id: 'dash', name: 'Sprint finish', help: 'Alternate left and right as fast as you can.', mode: 'mash', attr: 'speed', keys: ['left', 'right'], n: [18, 28], lead: 0.8, gap: 0, window: 0, secs: 5, words: { left: 'Left foot', right: 'Right foot' } },
  { id: 'lift', name: 'Heave', help: 'Press fast to lift it.', mode: 'mash', attr: 'strength', keys: ['act'], n: [12, 22], lead: 0.6, gap: 0, window: 0, secs: 4.5, words: { act: 'Lift' } },
  { id: 'feast', name: 'Eating contest', help: 'Chew fast, but swallow when it says so.', mode: 'mash', attr: 'stamina', keys: ['act'], n: [16, 24], lead: 0.8, gap: 0, window: 0, secs: 5.5, words: { act: 'Chew' } },
  { id: 'reflex', name: 'React', help: 'Do what the arrow says, quickly.', mode: 'beats', attr: 'survival', keys: ['left', 'right', 'down', 'up'], n: [2, 3], lead: 1.1, gap: 0.95, window: 0.42, words: { left: 'Left', right: 'Right', down: 'Duck', up: 'Jump' } },
];
export const TESTS = Object.fromEntries(list.map((t) => [t.id, t])) as Record<TestId, TestDef>;
export const TEST_LIST = list;

/** Small moving dangers a racer has to react to while running, by the way they are travelling. */
export interface Hazard { id: string; say: string; test: TestId; mode: 'run' | 'climb' | 'swim' | 'drive'; prop: string; regions?: string[]; weight: number; fail: string }
export const HAZARDS: Hazard[] = [
  { id: 'boulder', say: 'A boulder is rolling down the slope!', test: 'dodge', mode: 'run', prop: 'boulder', regions: ['mountain', 'canyon', 'snow', 'forest', 'jungle'], weight: 4, fail: 'The boulder clipped you' },
  { id: 'branch', say: 'A low branch hangs across the path!', test: 'leap', mode: 'run', prop: 'branch', regions: ['forest', 'jungle', 'swamp', 'farmland'], weight: 3, fail: 'Ran into a branch' },
  { id: 'geese', say: 'A row of geese claims the road!', test: 'dodge', mode: 'run', prop: 'rooster', regions: ['farmland', 'valley', 'plains', 'coast', 'village'], weight: 3, fail: 'Lost an argument with a goose' },
  { id: 'cart', say: 'A runaway hand cart!', test: 'dodge', mode: 'run', prop: 'cart', regions: ['village', 'city', 'highway', 'desert'], weight: 3, fail: 'The cart ran over your foot' },
  { id: 'tumble', say: 'Something large is tumbling over the dunes!', test: 'dodge', mode: 'run', prop: 'boulder', regions: ['desert', 'plains', 'highway'], weight: 2, fail: 'Rolled along with it for a while' },
  { id: 'gap', say: 'A gap in the road!', test: 'leap', mode: 'run', prop: 'gap', weight: 2, fail: 'Came up short' },
  { id: 'holds', say: 'The next holds are loose. Choose quickly!', test: 'holds', mode: 'climb', prop: 'hook', weight: 4, fail: 'A hold broke away' },
  { id: 'current', say: 'The current is pulling!', test: 'current', mode: 'swim', prop: 'wave', weight: 4, fail: 'Swallowed half the river' },
  { id: 'traffic', say: 'Potholes, a cow and somebody who parked badly!', test: 'steer', mode: 'drive', prop: 'cone', weight: 4, fail: 'Hit something expensive' },
];
