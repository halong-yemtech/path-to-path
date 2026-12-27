import type { RegionId } from './terrain';

/** Small things on the road that can be steered around, jumped over, or run into. */
export type HurdleId = 'log' | 'rock' | 'puddle' | 'banana' | 'crate' | 'pothole' | 'roots' | 'cone';
export interface HurdleDef {
  id: HurdleId; name: string;
  /** Half width in metres. A log lies across the whole road. */
  half: number; full?: boolean;
  /** Can be cleared with a jump. */
  jump: boolean;
  /** Speed left after running into it, and for how long. */
  slow: number; secs: number;
  hurt: string; weight: number; regions?: RegionId[];
}
export const HURDLES: Record<HurdleId, HurdleDef> = {
  log: { id: 'log', name: 'Fallen log', half: 9, full: true, jump: true, slow: 0.4, secs: 2.2, hurt: 'Tripped over a log', weight: 2.2, regions: ['forest', 'jungle', 'swamp', 'valley', 'mountain', 'farmland', 'plains', 'coast', 'snow'] },
  rock: { id: 'rock', name: 'Loose rock', half: 0.8, jump: true, slow: 0.45, secs: 1.8, hurt: 'Stumbled over a rock', weight: 3 },
  puddle: { id: 'puddle', name: 'Mud puddle', half: 1.9, jump: true, slow: 0.62, secs: 2.4, hurt: 'Waded through mud', weight: 2.4, regions: ['forest', 'jungle', 'swamp', 'valley', 'farmland', 'plains', 'village'] },
  banana: { id: 'banana', name: 'Banana peel', half: 0.6, jump: true, slow: 0.25, secs: 1.9, hurt: 'Slipped on a banana peel. Yes, really', weight: 1, regions: ['village', 'city', 'highway', 'coast', 'jungle'] },
  crate: { id: 'crate', name: 'Broken crate', half: 1, jump: true, slow: 0.5, secs: 1.6, hurt: 'Ran into a crate', weight: 1.8, regions: ['highway', 'city', 'village', 'coast', 'desert', 'canyon'] },
  pothole: { id: 'pothole', name: 'Pothole', half: 1.1, jump: true, slow: 0.5, secs: 1.6, hurt: 'Stepped into a pothole', weight: 2.4, regions: ['highway', 'city', 'plains', 'desert'] },
  roots: { id: 'roots', name: 'Tree roots', half: 1.4, jump: true, slow: 0.5, secs: 1.6, hurt: 'Caught a foot in the roots', weight: 2, regions: ['forest', 'jungle', 'swamp'] },
  cone: { id: 'cone', name: 'Traffic cone', half: 0.6, jump: true, slow: 0.7, secs: 1, hurt: 'Kicked a traffic cone', weight: 1.4, regions: ['highway', 'city'] },
};
export const HURDLE_IDS = Object.keys(HURDLES) as HurdleId[];

/** Places where something may be hidden. They have to be opened or searched. */
export type StashId = 'chest' | 'supply' | 'wreck' | 'hollow' | 'rocks' | 'bank' | 'camp' | 'grotto' | 'mark' | 'drop';
export interface StashDef {
  id: StashId; name: string; verb: string;
  /** Seconds of searching. A chest is a lock to pick instead. */
  secs: number; lock?: boolean;
  /** How good the contents are, 0 to 1, and how many things there are. */
  quality: number; count: [number, number];
  /** Range of how hard it is to notice, 0 for things that can be seen from afar. */
  hidden: [number, number];
  /** Metres beyond the edge of the road. */
  off: [number, number];
  weight: number; regions?: RegionId[]; empty: string;
}
export const STASHES: Record<StashId, StashDef> = {
  chest: { id: 'chest', name: 'Treasure chest', verb: 'Open the chest', secs: 0, lock: true, quality: 0.62, count: [1, 2], hidden: [0, 45], off: [0.5, 4], weight: 2, empty: 'Somebody was here before' },
  supply: { id: 'supply', name: 'Supply box', verb: 'Open the supply box', secs: 2, quality: 0.18, count: [1, 1], hidden: [0, 0], off: [-0.5, 2.5], weight: 3.4, empty: 'The box is empty' },
  wreck: { id: 'wreck', name: 'Abandoned car', verb: 'Search the car', secs: 3.5, quality: 0.3, count: [1, 2], hidden: [0, 0], off: [1, 3.4], weight: 2, regions: ['highway', 'desert', 'city', 'plains', 'canyon'], empty: 'Nothing but old receipts' },
  hollow: { id: 'hollow', name: 'Hollow tree', verb: 'Reach into the hollow tree', secs: 2.5, quality: 0.4, count: [1, 1], hidden: [30, 65], off: [1.5, 4.4], weight: 2, regions: ['forest', 'jungle', 'valley', 'farmland', 'swamp'], empty: 'An owl gives you a look' },
  rocks: { id: 'rocks', name: 'Something behind the rocks', verb: 'Look behind the rocks', secs: 2.5, quality: 0.4, count: [1, 1], hidden: [30, 65], off: [1.5, 4.4], weight: 2, regions: ['mountain', 'canyon', 'snow', 'desert', 'plains'], empty: 'Only a lizard' },
  bank: { id: 'bank', name: 'Washed-up bundle', verb: 'Pull it ashore', secs: 3, quality: 0.34, count: [1, 1], hidden: [10, 40], off: [1.5, 4], weight: 2, regions: ['valley', 'coast', 'swamp'], empty: 'Seaweed, mostly' },
  camp: { id: 'camp', name: 'Bandit loot', verb: 'Search the bandit camp', secs: 3, quality: 0.5, count: [2, 3], hidden: [0, 0], off: [0.5, 3], weight: 0, empty: 'They took everything with them' },
  grotto: { id: 'grotto', name: 'Hidden grotto', verb: 'Explore the grotto', secs: 5, quality: 0.72, count: [1, 2], hidden: [55, 85], off: [2, 4.6], weight: 0.9, regions: ['mountain', 'canyon', 'jungle', 'snow', 'coast', 'forest'], empty: 'Bats. A great many bats' },
  mark: { id: 'mark', name: 'The spot on the map', verb: 'Dig here', secs: 4, quality: 0.85, count: [2, 2], hidden: [0, 0], off: [1, 3.5], weight: 0, empty: 'A hole somebody else dug' },
  drop: { id: 'drop', name: 'Parachute crate', verb: 'Open the parachute crate', secs: 2.5, quality: 0.8, count: [2, 2], hidden: [0, 0], off: [-2, 0.8], weight: 0, empty: 'Only the parachute is left' },
};
export const STASH_IDS = Object.keys(STASHES) as StashId[];
