import type { Attr } from './attributes';
import type { ItemTag } from './items';
import type { RegionId } from './terrain';

export type ObCategory = 'natural' | 'human';

export interface ObOption {
  id: string;
  label: string;
  /** null = no check, always succeeds. */
  attr: Attr | null;
  /** Added to the obstacle difficulty. */
  dd: number;
  time: number;
  energy: number;
  /** Carried items with this tag add their bonus. */
  tag?: ItemTag;
  cost?: number;
  /** Success permanently opens the road for everyone. */
  clears?: boolean;
  /** Vehicle must be left behind when this option is used. */
  foot?: boolean;
  fight?: boolean;
  act: 'clearing' | 'negotiating' | 'puzzle' | 'sheltering' | 'crossing' | 'repairing' | 'exploring' | 'climbing' | 'swimming' | 'fighting';
  reward?: 'loot' | 'money' | 'rare';
}

export interface ObstacleDef {
  id: string;
  name: string;
  cat: ObCategory;
  desc: string;
  diff: [number, number];
  regions: Partial<Record<RegionId, number>>;
  /** Relative danger 1..5, shown on route cards when known. */
  danger: number;
  opts: ObOption[];
  /** Label for the guaranteed fallback after repeated failures. */
  slow: string;
  slowTime: number;
}

const o = (
  id: string, label: string, attr: Attr | null, dd: number, time: number, energy: number,
  act: ObOption['act'], extra: Partial<ObOption> = {},
): ObOption => ({ id, label, attr, dd, time, energy, act, ...extra });

const list: ObstacleDef[] = [
  // ---- Natural -------------------------------------------------------------
  { id: 'cliffpath', name: 'Mountain spur', cat: 'natural', desc: 'A rock shoulder cuts across the road.', diff: [45, 62], danger: 3, regions: { mountain: 4, canyon: 2, snow: 2 }, slow: 'Follow the goat path around', slowTime: 34,
    opts: [o('climb', 'Climb over', 'climbing', 0, 10, 7, 'climbing', { tag: 'rope', foot: true }), o('path', 'Read the rock for a gap', 'intelligence', 4, 13, 2, 'exploring', { tag: 'map' }), o('push', 'Shift the loose slabs', 'strength', 10, 15, 9, 'clearing', { clears: true, tag: 'blast' })] },
  { id: 'stream', name: 'Fast river ford', cat: 'natural', desc: 'Knee deep, then suddenly not.', diff: [40, 58], danger: 3, regions: { valley: 5, forest: 2, farmland: 1, jungle: 2 }, slow: 'Walk upstream to the stones', slowTime: 32,
    opts: [o('swim', 'Swim across', 'swimming', 0, 9, 6, 'swimming', { tag: 'swim', foot: true }), o('stones', 'Hop the stones', 'agility', 6, 6, 3, 'crossing', { foot: true }), o('bridge', 'Lay a temporary bridge', 'mechanical', 2, 17, 6, 'repairing', { tag: 'plank', clears: true })] },
  { id: 'waterfall', name: 'Waterfall', cat: 'natural', desc: 'The trail runs behind the falls.', diff: [48, 64], danger: 3, regions: { valley: 3, jungle: 3, mountain: 1 }, slow: 'Take the wooden stairs', slowTime: 36,
    opts: [o('behind', 'Edge along behind it', 'agility', 0, 9, 4, 'crossing', { tag: 'grip', foot: true }), o('climb', 'Climb beside it', 'climbing', 0, 11, 7, 'climbing', { tag: 'rope', foot: true }), o('dive', 'Dive the pool for treasure', 'swimming', 8, 12, 8, 'swimming', { reward: 'loot', foot: true })] },
  { id: 'swampgas', name: 'Sinking swamp', cat: 'natural', desc: 'Each step costs a boot.', diff: [44, 62], danger: 3, regions: { swamp: 6, valley: 1, jungle: 2 }, slow: 'Test every step with a pole', slowTime: 34,
    opts: [o('wade', 'Wade straight through', 'stamina', 0, 11, 10, 'crossing'), o('read', 'Read the plants for firm ground', 'survival', -2, 13, 3, 'exploring'), o('board', 'Lay planks', 'mechanical', 0, 15, 5, 'repairing', { tag: 'plank', clears: true })] },
  { id: 'quicksand', name: 'Quicksand', cat: 'natural', desc: 'Looks exactly like sand. That is the problem.', diff: [46, 64], danger: 4, regions: { desert: 4, swamp: 2, canyon: 1 }, slow: 'Crawl around on your belly', slowTime: 35,
    opts: [o('sense', 'Spot the safe line', 'survival', 0, 9, 3, 'exploring'), o('fast', 'Sprint across lightly', 'speed', 8, 5, 6, 'crossing', { foot: true }), o('rope', 'Rope across', 'intelligence', -4, 13, 3, 'crossing', { tag: 'rope' })] },
  { id: 'fallentree', name: 'Fallen tree', cat: 'natural', desc: 'An old giant blocks the whole road.', diff: [40, 62], danger: 2, regions: { forest: 7, jungle: 4, farmland: 2, valley: 2, plains: 1, village: 1 }, slow: 'Squeeze through the roots', slowTime: 30,
    opts: [o('lift', 'Haul it aside', 'strength', 0, 13, 9, 'clearing', { clears: true }), o('vault', 'Vault over', 'agility', -4, 6, 4, 'crossing', { foot: true }), o('cut', 'Cut a gap', 'mechanical', 4, 15, 5, 'clearing', { tag: 'cut', clears: true })] },
  { id: 'rockfall', name: 'Rockfall', cat: 'natural', desc: 'The slope has let go of a few tonnes.', diff: [46, 66], danger: 3, regions: { canyon: 5, mountain: 5, snow: 1 }, slow: 'Pick through the rubble', slowTime: 36,
    opts: [o('clear', 'Clear the rocks', 'strength', 0, 16, 10, 'clearing', { clears: true, tag: 'blast' }), o('climb', 'Scramble across', 'climbing', -2, 9, 6, 'climbing', { foot: true, tag: 'climb' }), o('route', 'Work out a stable line', 'intelligence', 2, 12, 2, 'exploring')] },
  { id: 'mudslide', name: 'Mudslide', cat: 'natural', desc: 'Half the hillside is on the road.', diff: [44, 62], danger: 3, regions: { valley: 3, jungle: 3, mountain: 2, farmland: 1 }, slow: 'Wait for the mud to settle', slowTime: 36,
    opts: [o('dig', 'Dig a channel', 'strength', 0, 16, 9, 'clearing', { clears: true }), o('slide', 'Slide along the edge', 'agility', 2, 7, 4, 'crossing', { foot: true }), o('push', 'Slog through', 'stamina', 0, 12, 11, 'crossing')] },
  { id: 'snowstorm', name: 'Snowstorm', cat: 'natural', desc: 'White in every direction.', diff: [48, 66], danger: 4, regions: { snow: 5, mountain: 1 }, slow: 'Dig a snow hole and wait', slowTime: 32,
    opts: [o('push', 'Push through', 'stamina', 0, 10, 11, 'crossing', { tag: 'warm' }), o('nav', 'Navigate by terrain', 'survival', -2, 12, 5, 'exploring', { tag: 'compass' }), o('wait', 'Shelter until it eases', null, 0, 26, -6, 'sheltering')] },
  { id: 'sandstorm', name: 'Sandstorm', cat: 'natural', desc: 'The horizon is coming closer.', diff: [46, 64], danger: 4, regions: { desert: 5 }, slow: 'Lie flat behind a dune', slowTime: 32,
    opts: [o('push', 'Mask up and push on', 'stamina', 0, 10, 10, 'crossing', { tag: 'mask' }), o('nav', 'Hold a bearing', 'intelligence', 0, 12, 4, 'exploring', { tag: 'compass' }), o('wait', 'Wait it out', null, 0, 25, -4, 'sheltering')] },
  { id: 'downpour', name: 'Heavy rain', cat: 'natural', desc: 'The road is turning into a stream.', diff: [36, 54], danger: 2, regions: { valley: 2, jungle: 3, coast: 2, farmland: 2, village: 1 }, slow: 'Shuffle from tree to tree', slowTime: 28,
    opts: [o('push', 'Run through it', 'stamina', 0, 7, 7, 'crossing', { tag: 'rain' }), o('dry', 'Find the drier line', 'survival', 0, 9, 3, 'exploring', { tag: 'map' }), o('wait', 'Shelter under a tree', null, 0, 22, -6, 'sheltering')] },
  { id: 'heatwave', name: 'Extreme heat', cat: 'natural', desc: 'The air above the road is wobbling.', diff: [44, 60], danger: 3, regions: { desert: 5, canyon: 3, plains: 1 }, slow: 'Rest in every patch of shade', slowTime: 30,
    opts: [o('push', 'Keep going', 'stamina', 0, 8, 12, 'crossing', { tag: 'cool' }), o('shade', 'Move from shade to shade', 'intelligence', -4, 13, 3, 'exploring'), o('wait', 'Rest in the shade', null, 0, 23, -8, 'sheltering')] },
  { id: 'galewind', name: 'Strong wind', cat: 'natural', desc: 'Strong enough to lean on.', diff: [42, 58], danger: 2, regions: { mountain: 3, coast: 4, plains: 2, snow: 2 }, slow: 'Crawl along the ditch', slowTime: 28,
    opts: [o('push', 'Lean into it', 'strength', 0, 9, 8, 'crossing'), o('balance', 'Keep your balance and jog', 'agility', 2, 6, 5, 'crossing'), o('wait', 'Crouch until it drops', null, 0, 21, -5, 'sheltering')] },
  { id: 'densefog', name: 'Dense fog', cat: 'natural', desc: 'You can see your hand. Just.', diff: [42, 60], danger: 2, regions: { swamp: 4, coast: 4, valley: 2, forest: 2 }, slow: 'Feel your way along the verge', slowTime: 30,
    opts: [o('nav', 'Navigate by sound', 'survival', 0, 9, 3, 'exploring', { tag: 'compass' }), o('think', 'Count paces and bearings', 'intelligence', -2, 11, 2, 'exploring', { tag: 'map' }), o('light', 'Light your way', 'luck', 0, 8, 2, 'exploring', { tag: 'light' })] },
  { id: 'frozenlake', name: 'Frozen lake', cat: 'natural', desc: 'It creaks when you look at it.', diff: [50, 66], danger: 4, regions: { snow: 6 }, slow: 'Walk around the shore', slowTime: 36,
    opts: [o('cross', 'Glide across', 'agility', 0, 7, 4, 'crossing', { tag: 'grip' }), o('test', 'Test the ice ahead', 'intelligence', -4, 13, 3, 'exploring'), o('rope', 'Cross roped up', 'survival', -2, 12, 4, 'crossing', { tag: 'rope' })] },
  { id: 'thorns', name: 'Thorn bushes', cat: 'natural', desc: 'Three metres high and personally offended.', diff: [38, 56], danger: 2, regions: { forest: 4, jungle: 4, farmland: 2, plains: 1 }, slow: 'Unpick it branch by branch', slowTime: 28,
    opts: [o('cut', 'Cut a path', 'strength', 0, 11, 6, 'clearing', { tag: 'cut', clears: true }), o('squeeze', 'Squeeze through', 'agility', 0, 7, 4, 'crossing', { foot: true }), o('find', 'Look for an animal track', 'survival', -4, 11, 2, 'exploring')] },
  { id: 'deepsnow', name: 'Deep snow', cat: 'natural', desc: 'Waist deep and deciding.', diff: [46, 62], danger: 3, regions: { snow: 6, mountain: 1 }, slow: 'Stamp out a track', slowTime: 34,
    opts: [o('plough', 'Plough through', 'strength', 0, 12, 11, 'crossing', { clears: true }), o('crust', 'Walk on the crust', 'agility', 2, 8, 4, 'crossing', { foot: true }), o('ridge', 'Follow the wind-packed ridge', 'survival', -2, 12, 4, 'exploring')] },
  { id: 'wildanimals', name: 'Wild animals', cat: 'natural', desc: 'A family of boars. The mother has noticed you.', diff: [44, 64], danger: 4, regions: { forest: 5, jungle: 5, plains: 2, swamp: 2 }, slow: 'Wait until they wander off', slowTime: 30,
    opts: [o('calm', 'Back away slowly', 'survival', -2, 10, 2, 'sheltering', { tag: 'bait' }), o('scare', 'Scare them off', 'combat', 4, 8, 6, 'fighting'), o('run', 'Outrun them', 'speed', 4, 5, 8, 'crossing')] },
  { id: 'flooded', name: 'Flooded road', cat: 'natural', desc: 'The road continues underwater.', diff: [42, 60], danger: 3, regions: { valley: 5, coast: 3, swamp: 2, farmland: 1 }, slow: 'Wade along the fence line', slowTime: 33,
    opts: [o('swim', 'Swim it', 'swimming', -2, 10, 6, 'swimming', { tag: 'swim', foot: true }), o('drain', 'Open the drain', 'mechanical', 2, 16, 4, 'repairing', { tag: 'tool', clears: true }), o('wade', 'Wade through', 'strength', 4, 12, 9, 'crossing')] },
  { id: 'cliffs', name: 'Dangerous cliffs', cat: 'natural', desc: 'The path is as wide as one brave foot.', diff: [50, 68], danger: 4, regions: { coast: 4, mountain: 3, canyon: 3 }, slow: 'Shuffle along on hands and knees', slowTime: 34,
    opts: [o('edge', 'Walk the ledge', 'agility', 0, 7, 3, 'crossing', { tag: 'grip', foot: true }), o('climb', 'Traverse the face', 'climbing', -4, 10, 6, 'climbing', { tag: 'rope', foot: true }), o('inland', 'Find an inland line', 'intelligence', 0, 15, 2, 'exploring', { tag: 'map' })] },

  // ---- Human-made ----------------------------------------------------------
  { id: 'bandits', name: 'Bandits', cat: 'human', desc: 'A toll road, they say. It was not one yesterday.', diff: [44, 68], danger: 5, regions: { canyon: 9, desert: 4, highway: 3, forest: 2, swamp: 2, plains: 2, jungle: 2, mountain: 1 }, slow: 'Sneak around at a distance', slowTime: 36,
    opts: [o('fight', 'Fight them', 'combat', 0, 9, 8, 'fighting', { fight: true, clears: true, reward: 'loot' }), o('talk', 'Talk your way through', 'negotiation', 2, 9, 1, 'negotiating', { tag: 'bribe' }), o('pay', 'Pay the toll', null, 0, 4, 0, 'negotiating', { cost: 65 }), o('sneak', 'Slip past', 'agility', 8, 10, 4, 'exploring', { foot: true })] },
  { id: 'roadblock', name: 'Roadblock', cat: 'human', desc: 'Crates, barrels and a hand-painted STOP.', diff: [40, 58], danger: 2, regions: { highway: 5, canyon: 3, plains: 2, city: 1 }, slow: 'Climb over piece by piece', slowTime: 29,
    opts: [o('push', 'Push it aside', 'strength', 0, 11, 7, 'clearing', { clears: true }), o('jump', 'Parkour over it', 'agility', 0, 6, 4, 'crossing', { foot: true }), o('gap', 'Find the gap', 'intelligence', -2, 11, 1, 'puzzle')] },
  { id: 'brokenbridge', name: 'Broken bridge', cat: 'human', desc: 'The middle third is missing.', diff: [48, 66], danger: 4, regions: { valley: 7, mountain: 2, jungle: 2, coast: 1, farmland: 2 }, slow: 'Climb down and up again', slowTime: 40,
    opts: [o('repair', 'Repair it', 'mechanical', 0, 19, 6, 'repairing', { tag: 'plank', clears: true }), o('leap', 'Leap the gap', 'agility', 6, 5, 5, 'crossing', { foot: true, tag: 'rope' }), o('swim', 'Swim below', 'swimming', 0, 11, 7, 'swimming', { foot: true, tag: 'swim' })] },
  { id: 'lockedgate', name: 'Locked gate', cat: 'human', desc: 'Three metres of iron and one small keyhole.', diff: [44, 62], danger: 2, regions: { village: 4, city: 4, farmland: 4, highway: 1 }, slow: 'Wait for the gatekeeper', slowTime: 32,
    opts: [o('pick', 'Pick the lock', 'mechanical', 0, 10, 1, 'puzzle', { tag: 'key', clears: true }), o('climb', 'Climb over', 'climbing', 0, 8, 5, 'climbing', { foot: true, tag: 'rope' }), o('ask', 'Persuade the owner', 'negotiation', -4, 11, 1, 'negotiating', { tag: 'bribe', clears: true })] },
  { id: 'traffic', name: 'Traffic jam', cat: 'human', desc: 'Nobody has moved since Tuesday.', diff: [38, 56], danger: 1, regions: { highway: 6, city: 6 }, slow: 'Sit in the queue', slowTime: 28,
    opts: [o('weave', 'Weave between the cars', 'agility', 0, 7, 3, 'crossing', { foot: false }), o('direct', 'Direct the traffic', 'negotiation', 2, 13, 2, 'negotiating', { clears: true }), o('drive', 'Use the hard shoulder', 'driving', 0, 7, 1, 'crossing')] },
  { id: 'construction', name: 'Construction zone', cat: 'human', desc: 'Somebody took the road apart and went for lunch.', diff: [42, 58], danger: 2, regions: { highway: 4, city: 5, plains: 1 }, slow: 'Follow the detour signs', slowTime: 31,
    opts: [o('crane', 'Operate the digger', 'mechanical', 2, 14, 2, 'repairing', { tag: 'tool', clears: true }), o('beam', 'Balance along the beams', 'agility', 0, 7, 3, 'crossing', { foot: true }), o('chat', 'Charm the foreman', 'negotiation', 0, 9, 1, 'negotiating')] },
  { id: 'tunnel', name: 'Collapsed tunnel', cat: 'human', desc: 'Dark, dusty and dripping.', diff: [48, 66], danger: 4, regions: { mountain: 3, highway: 2, canyon: 2 }, slow: 'Climb over the hill', slowTime: 40,
    opts: [o('dig', 'Dig through', 'strength', 0, 17, 11, 'clearing', { tag: 'blast', clears: true }), o('crawl', 'Crawl through the gaps', 'agility', 2, 10, 5, 'crossing', { foot: true, tag: 'light' }), o('vent', 'Find the service passage', 'intelligence', 2, 12, 2, 'puzzle', { tag: 'light' })] },
  { id: 'railway', name: 'Railway crossing', cat: 'human', desc: 'A very long and very slow freight train.', diff: [40, 58], danger: 3, regions: { plains: 4, city: 3, farmland: 2, highway: 2 }, slow: 'Wait for the last wagon', slowTime: 27,
    opts: [o('climb', 'Climb between wagons', 'agility', 4, 6, 4, 'crossing', { foot: true }), o('time', 'Time the gap', 'intelligence', 0, 9, 0, 'puzzle'), o('dash', 'Beat the train', 'speed', 6, 4, 6, 'crossing')] },
  { id: 'checkpoint', name: 'Security checkpoint', cat: 'human', desc: 'Papers, please. Which papers? All of them.', diff: [42, 60], danger: 2, regions: { city: 5, highway: 2, desert: 2 }, slow: 'Fill in the forms', slowTime: 31,
    opts: [o('talk', 'Explain yourself', 'negotiation', 0, 8, 0, 'negotiating', { tag: 'bribe' }), o('forge', 'Find the loophole', 'intelligence', 2, 11, 0, 'puzzle'), o('fee', 'Pay the express fee', null, 0, 4, 0, 'negotiating', { cost: 45 })] },
  { id: 'factory', name: 'Abandoned factory', cat: 'human', desc: 'The road runs straight through the assembly line.', diff: [44, 62], danger: 3, regions: { highway: 3, city: 3 }, slow: 'Walk around the perimeter', slowTime: 34,
    opts: [o('power', 'Restart the conveyor', 'mechanical', 2, 13, 2, 'repairing', { tag: 'tool', clears: true, reward: 'loot' }), o('run', 'Hurdle the machines', 'agility', 0, 8, 5, 'crossing', { foot: true }), o('plan', 'Read the floor plan', 'intelligence', 0, 11, 1, 'puzzle', { tag: 'light' })] },
  { id: 'maze', name: 'Hedge maze', cat: 'human', desc: 'Built by a duke with too much time.', diff: [46, 64], danger: 2, regions: { village: 3, farmland: 5, city: 2 }, slow: 'Keep one hand on the hedge', slowTime: 34,
    opts: [o('solve', 'Solve it', 'intelligence', 0, 11, 2, 'puzzle', { tag: 'map' }), o('luck', 'Guess every turn', 'luck', 4, 8, 3, 'exploring', { tag: 'compass' }), o('smash', 'Go straight through', 'strength', 6, 11, 10, 'clearing', { foot: true })] },
  { id: 'potholes', name: 'Damaged road', cat: 'human', desc: 'More hole than road.', diff: [36, 54], danger: 2, regions: { highway: 6, plains: 3, farmland: 2, desert: 2 }, slow: 'Creep along the edge', slowTime: 25,
    opts: [o('line', 'Pick a clean line', 'driving', 0, 7, 1, 'crossing'), o('hop', 'Hop across', 'agility', -2, 6, 3, 'crossing', { foot: true }), o('fill', 'Fill the worst ones', 'strength', 0, 14, 7, 'clearing', { clears: true })] },
  { id: 'container', name: 'Locked supply container', cat: 'human', desc: 'It is in the way, and it rattles nicely.', diff: [46, 64], danger: 1, regions: { highway: 3, coast: 4, city: 2, desert: 2, canyon: 2 }, slow: 'Edge around it', slowTime: 14,
    opts: [o('crack', 'Crack the lock', 'mechanical', 4, 13, 2, 'puzzle', { tag: 'key', clears: true, reward: 'rare' }), o('force', 'Force the doors', 'strength', 8, 13, 9, 'clearing', { clears: true, reward: 'rare' }), o('skip', 'Leave it and squeeze by', null, 0, 5, 1, 'crossing')] },
  { id: 'mechpuzzle', name: 'Mechanical puzzle', cat: 'human', desc: 'Old gears, brass dials, no manual.', diff: [48, 66], danger: 2, regions: { mountain: 2, city: 3, jungle: 3, desert: 2 }, slow: 'Try every combination', slowTime: 36,
    opts: [o('gears', 'Realign the gears', 'mechanical', 0, 13, 2, 'puzzle', { tag: 'tool', clears: true }), o('logic', 'Deduce the sequence', 'intelligence', 0, 11, 1, 'puzzle', { clears: true }), o('force', 'Force the lever', 'strength', 12, 8, 7, 'clearing')] },
  { id: 'elevator', name: 'Broken elevator', cat: 'human', desc: 'The cliff lift has stopped halfway.', diff: [46, 64], danger: 3, regions: { mountain: 3, city: 2, canyon: 2, coast: 1 }, slow: 'Take the maintenance ladder', slowTime: 36,
    opts: [o('fix', 'Fix the motor', 'mechanical', 0, 15, 2, 'repairing', { tag: 'tool', clears: true }), o('cable', 'Climb the cable', 'climbing', 2, 10, 8, 'climbing', { foot: true, tag: 'rope' }), o('winch', 'Turn the hand winch', 'strength', 0, 14, 9, 'clearing')] },
  { id: 'keepersgate', name: "Keeper's Gate", cat: 'human', desc: 'The lighthouse keeper left three ways up. Pick one.', diff: [46, 56], danger: 2, regions: {}, slow: 'Wait for the gate to open', slowTime: 20,
    opts: [o('riddle', 'Answer the riddle', 'intelligence', 0, 7, 0, 'puzzle'), o('wall', 'Scramble up the wall', 'agility', 0, 6, 5, 'climbing', { tag: 'rope' }), o('force', 'Heave the gate up', 'strength', 0, 7, 7, 'clearing')] },
];

export const OBSTACLES: Record<string, ObstacleDef> = Object.fromEntries(list.map((x) => [x.id, x]));
export const OBSTACLE_LIST = list;

/** Personal random encounters. Handlers live in sim/encounters.ts. */
export interface EncounterDef { id: string; name: string; good: boolean; weight: number }
export const ENCOUNTERS: EncounterDef[] = [
  { id: 'lostpack', name: 'Lost backpack', good: false, weight: 2 },
  { id: 'theft', name: 'Stolen supplies', good: false, weight: 2.5 },
  { id: 'foodpoison', name: 'Food poisoning', good: false, weight: 2 },
  { id: 'cramp', name: 'Muscle cramps', good: false, weight: 4 },
  { id: 'flattire', name: 'Flat tire', good: false, weight: 3 },
  { id: 'stranger', name: 'Helpful stranger', good: true, weight: 4 },
  { id: 'treasure', name: 'Hidden treasure', good: true, weight: 2.5 },
  { id: 'shortcut', name: 'Secret shortcut', good: true, weight: 3 },
  { id: 'rareitem', name: 'Rare equipment', good: true, weight: 2 },
  { id: 'freeride', name: 'Free transportation', good: true, weight: 2 },
  { id: 'overheat', name: 'Vehicle overheating', good: false, weight: 3 },
  { id: 'lost', name: 'Navigation error', good: false, weight: 3 },
  { id: 'geardamage', name: 'Equipment damage', good: false, weight: 2.5 },
  { id: 'exhaustion', name: 'Temporary exhaustion', good: false, weight: 3 },
  { id: 'enhance', name: 'Unexpected attribute enhancement', good: true, weight: 2.5 },
];

export const OBSTACLE_TYPE_COUNT = OBSTACLE_LIST.length + ENCOUNTERS.length;
