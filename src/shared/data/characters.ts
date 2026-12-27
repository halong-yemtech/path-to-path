import { ATTRS, type Attr, type AttrSet } from './attributes';
import { hash2 } from '../rng';

/** Data-driven effect used by abilities, items and buildings. */
export interface Effect {
  /**
   * Modifier key. `attr:<attr>` and `check` / `check:<attr>` / `combat` are additive.
   * `mul:<run|swim|climb|cycle|drive|steps|all>`, `price`, `drain` are multiplicative.
   * `noAccident`, `reveal`, `freeCycle` are flags.
   */
  key: string;
  value: number;
  dur: number;
}

export interface AbilityDef {
  name: string;
  desc: string;
  cooldown: number;
  uses?: number;
  effects?: Effect[];
  restore?: Partial<Record<'energy' | 'wind' | 'fatigue' | 'morale' | 'balance' | 'hunger' | 'hydration', number>>;
  hook?: 'repair' | 'supplies' | 'scout' | 'cleanse' | 'gamble' | 'adapt' | 'rally' | 'haggle';
}

export type Personality =
  | 'aggressive' | 'cautious' | 'intelligent' | 'opportunistic' | 'vehicle' | 'athletic'
  | 'explorer' | 'survivor' | 'gambler' | 'cooperative' | 'competitive' | 'balanced';

export interface Look {
  skin: string; hair: string;
  hairStyle: 'short' | 'bob' | 'bald' | 'swim' | 'helmet' | 'pony' | 'cap' | 'explorer' | 'cycle' | 'bun' | 'buzz' | 'long' | 'curly' | 'tied' | 'wavy' | 'windswept';
  top: string; top2: string; legs: string; shoes: string;
  accessory: 'headband' | 'glasses' | 'belt' | 'goggles' | 'visor' | 'rope' | 'wrench' | 'pack' | 'shades' | 'ribbon' | 'wraps' | 'case' | 'dice' | 'cross' | 'medal';
  build: number;
  beard?: string;
  sleeveless?: boolean;
  /** Colour of the headband, with two long loose ends, and of the wristbands; the colour of the eyes. */
  band?: string; wrists?: string; iris?: string;
}

export interface CharacterDef {
  id: number;
  name: string;
  title: string;
  color: string;
  personality: Personality;
  bio: string;
  weakness: string;
  attrs: AttrSet;
  ability: AbilityDef;
  coop: AbilityDef;
  /** Attributes this character prefers to spend enhancement points on. */
  focus: Attr[];
  /** Route letters this character leans toward at Five Ways. */
  routes: string;
  look: Look;
}

export const ATTRIBUTE_BUDGET = 790;

/** Fill unspecified attributes so that every character has the same total budget. */
function budget(id: number, given: Partial<AttrSet>, total = ATTRIBUTE_BUDGET): AttrSet {
  const out = {} as AttrSet;
  const rest = ATTRS.filter((a) => given[a] === undefined);
  let left = total;
  for (const a of ATTRS) if (given[a] !== undefined) { out[a] = given[a]!; left -= given[a]!; }
  const avg = left / rest.length;
  let carry = 0;
  rest.forEach((a, i) => {
    const wob = i === rest.length - 1 ? -carry : Math.round((hash2(id, i, 77) - 0.5) * 12);
    if (i !== rest.length - 1) carry += wob;
    out[a] = Math.round(avg + wob);
  });
  const diff = Math.round(total - ATTRS.reduce((s, a) => s + out[a], 0));
  out[rest[0]] += diff;
  return out;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 0, name: 'Alex', title: 'Olympic sprinter', color: '#ff4d3d', personality: 'athletic',
    bio: 'Has never lost a fair footrace and is suspicious of anything with an engine.', weakness: 'Hopeless behind a wheel and burns out on long climbs.',
    attrs: budget(0, { speed: 97, agility: 66, stamina: 58, driving: 28, mechanical: 26, swimming: 40, climbing: 36, negotiation: 40 }),
    ability: { name: 'Explosive Sprint', desc: 'Run 47% faster for 14 seconds without using stamina.', cooldown: 100, effects: [{ key: 'mul:run', value: 1.47, dur: 14 }], restore: { wind: 100 } },
    coop: { name: 'Pace Setter', desc: 'You and nearby racers run 14% faster for 25 seconds.', cooldown: 150, effects: [{ key: 'mul:run', value: 1.14, dur: 25 }] },
    focus: ['speed', 'stamina', 'agility', 'climbing'], routes: 'AE',
    look: { skin: '#d6986a', hair: '#1b181d', hairStyle: 'windswept', top: '#e8302b', top2: '#ffffff', legs: '#22305c', shoes: '#e02a2a', accessory: 'headband', build: 0.95, sleeveless: true, band: '#e32a2a', wrists: '#1d1d25', iris: '#4a2614' },
  },
  {
    id: 1, name: 'Sophia', title: 'Scientist', color: '#7b61ff', personality: 'intelligent',
    bio: 'Treats the whole island as one large equation with a lighthouse at the end.', weakness: 'Low strength and a slow runner.',
    attrs: budget(1, { intelligence: 98, mechanical: 70, speed: 52, strength: 28, combat: 32, survival: 58, negotiation: 60, luck: 54 , stamina: 54 }),
    ability: { name: 'Predict Obstacles', desc: 'Reveal every obstacle on the roads ahead and gain +22 success chance for 50 seconds.', cooldown: 110, effects: [{ key: 'check', value: 22, dur: 50 }, { key: 'reveal', value: 1, dur: 50 }], hook: 'scout' },
    coop: { name: 'Shared Calculations', desc: 'Nearby racers gain +15 success chance for 45 seconds.', cooldown: 150, effects: [{ key: 'check', value: 15, dur: 45 }] },
    focus: ['speed', 'intelligence', 'stamina', 'swimming'], routes: 'CB',
    look: { skin: '#f1c9a5', hair: '#6b3a22', hairStyle: 'bob', top: '#f4f4fb', top2: '#7b61ff', legs: '#3c3a5e', shoes: '#5a4bd0', accessory: 'glasses', build: 0.88 },
  },
  {
    id: 2, name: 'Marcus', title: 'Bodybuilder', color: '#c2571a', personality: 'cooperative',
    bio: 'Gentle giant who will move your fallen tree if you say please.', weakness: 'Heavy on his feet and a poor swimmer.',
    attrs: budget(2, { strength: 98, stamina: 66, combat: 56, speed: 48, agility: 32, swimming: 38, intelligence: 42, climbing: 56 }),
    ability: { name: 'Heavy Lifting', desc: '+40 on strength challenges for 45 seconds and ignore pack weight.', cooldown: 100, effects: [{ key: 'check:strength', value: 40, dur: 45 }, { key: 'noWeight', value: 1, dur: 45 }] },
    coop: { name: 'Human Bulldozer', desc: 'Nearby racers gain +25 on strength challenges for 45 seconds.', cooldown: 150, effects: [{ key: 'check:strength', value: 25, dur: 45 }] },
    focus: ['speed', 'swimming', 'stamina', 'strength'], routes: 'DA',
    look: { skin: '#c98f62', hair: '#2a1c14', hairStyle: 'bald', top: '#c2571a', top2: '#ffcf70', legs: '#3b3b3b', shoes: '#1f1f1f', accessory: 'belt', build: 1.28, beard: '#2a1c14', sleeveless: true },
  },
  {
    id: 3, name: 'Emma', title: 'Professional swimmer', color: '#19a7ce', personality: 'survivor',
    bio: 'Happiest when the bridge is out.', weakness: 'Weak driver, average fighter.',
    attrs: budget(3, { swimming: 98, stamina: 72, speed: 58, recovery: 60, driving: 32, combat: 36, mechanical: 34 }),
    ability: { name: 'Rapid Swimming', desc: 'Swim 70% faster for 45 seconds, and run 17% faster for the first 22.', cooldown: 100, effects: [{ key: 'mul:swim', value: 1.7, dur: 45 }, { key: 'mul:run', value: 1.17, dur: 22 }] },
    coop: { name: 'Lifeguard', desc: 'Nearby racers swim 35% faster for 45 seconds.', cooldown: 140, effects: [{ key: 'mul:swim', value: 1.35, dur: 45 }] },
    focus: ['speed', 'stamina', 'climbing', 'swimming'], routes: 'EA',
    look: { skin: '#f4cfb0', hair: '#19a7ce', hairStyle: 'swim', top: '#0f6f94', top2: '#a5ecff', legs: '#0f6f94', shoes: '#ffe06b', accessory: 'goggles', build: 0.96 },
  },
  {
    id: 4, name: 'Jack', title: 'Racing driver', color: '#e8b10c', personality: 'vehicle',
    bio: 'Runs only to the nearest car.', weakness: 'Out of his depth on foot, on rock and in water.',
    attrs: budget(4, { driving: 98, mechanical: 60, speed: 50, climbing: 38, swimming: 40, stamina: 54, agility: 58, luck: 54 }),
    ability: { name: 'Precision Driving', desc: 'Drive 28% faster with no accidents for 35 seconds, and run 12% faster for 20.', cooldown: 100, effects: [{ key: 'mul:drive', value: 1.28, dur: 35 }, { key: 'noAccident', value: 1, dur: 35 }, { key: 'mul:run', value: 1.12, dur: 20 }] },
    coop: { name: 'Slipstream', desc: 'Nearby racers ride 15% faster and safely for 30 seconds.', cooldown: 150, effects: [{ key: 'mul:drive', value: 1.15, dur: 30 }, { key: 'mul:cycle', value: 1.15, dur: 30 }, { key: 'noAccident', value: 1, dur: 30 }] },
    focus: ['speed', 'climbing', 'stamina', 'swimming'], routes: 'BC',
    look: { skin: '#eebd93', hair: '#d8a03a', hairStyle: 'helmet', top: '#e8b10c', top2: '#1d1d1d', legs: '#1d1d1d', shoes: '#ffffff', accessory: 'visor', build: 1.0 },
  },
  {
    id: 5, name: 'Olivia', title: 'Mountain climber', color: '#2f9e44', personality: 'cautious',
    bio: 'Checks every knot twice, then climbs like the rock owes her money.', weakness: 'Impatient with people, poor negotiator and driver.',
    attrs: budget(5, { climbing: 98, stamina: 60, agility: 64, strength: 60, speed: 43, driving: 32, negotiation: 32, cycling: 44 }),
    ability: { name: 'Rapid Ascent', desc: 'Climb 50% faster for 50 seconds, including the 999 steps.', cooldown: 105, effects: [{ key: 'mul:climb', value: 1.5, dur: 50 }, { key: 'mul:steps', value: 1.1, dur: 50 }] },
    coop: { name: 'Rope Team', desc: 'Nearby racers climb 35% faster for 50 seconds.', cooldown: 140, effects: [{ key: 'mul:climb', value: 1.35, dur: 50 }] },
    focus: ['speed', 'stamina', 'swimming', 'climbing'], routes: 'DA',
    look: { skin: '#e2aa7d', hair: '#b5442a', hairStyle: 'pony', top: '#2f9e44', top2: '#d8f59b', legs: '#5a4a38', shoes: '#ff8a3d', accessory: 'rope', build: 0.95 },
  },
  {
    id: 6, name: 'Lucas', title: 'Mechanic', color: '#4b6cb7', personality: 'vehicle',
    bio: 'Sees a scrapyard and hears opportunity.', weakness: 'Slow to recover and easily tired.',
    attrs: budget(6, { mechanical: 98, driving: 72, strength: 54, speed: 56, recovery: 42, swimming: 40, agility: 40 , stamina: 54 }),
    ability: { name: 'Instant Repair', desc: 'Fully repair and refuel your vehicle, or one broken vehicle within reach. Then move faster for a while.', cooldown: 110, hook: 'repair', effects: [{ key: 'check:mechanical', value: 25, dur: 40 }, { key: 'mul:drive', value: 1.14, dur: 30 }, { key: 'mul:run', value: 1.14, dur: 22 }] },
    coop: { name: 'Pit Crew', desc: 'Repairs vehicles of nearby racers and lifts mechanical checks by 20.', cooldown: 150, hook: 'repair', effects: [{ key: 'check:mechanical', value: 20, dur: 40 }] },
    focus: ['speed', 'stamina', 'climbing', 'driving'], routes: 'BC',
    look: { skin: '#d99e73', hair: '#3a2a1e', hairStyle: 'cap', top: '#4b6cb7', top2: '#f08c2e', legs: '#35507f', shoes: '#4a3526', accessory: 'wrench', build: 1.05, beard: '#3a2a1e' },
  },
  {
    id: 7, name: 'Mia', title: 'Explorer', color: '#8f6b2e', personality: 'explorer',
    bio: 'Has a map of the island and does not believe a word of it.', weakness: 'Gets distracted by caves.',
    attrs: budget(7, { survival: 98, intelligence: 64, luck: 60, stamina: 66, speed: 61, driving: 36, combat: 40, negotiation: 48 }),
    ability: { name: 'Discover Supplies', desc: 'Find two useful items, reveal hidden shortcuts nearby and run 16% faster for 25 seconds.', cooldown: 120, hook: 'supplies', effects: [{ key: 'mul:run', value: 1.16, dur: 25 }] },
    coop: { name: 'Trail Guide', desc: 'Nearby racers cross rough ground 15% faster for 40 seconds and share your scouting.', cooldown: 150, hook: 'scout', effects: [{ key: 'mul:run', value: 1.12, dur: 40 }] },
    focus: ['speed', 'swimming', 'climbing', 'agility'], routes: 'AE',
    look: { skin: '#a56a43', hair: '#33200f', hairStyle: 'explorer', top: '#c9a45c', top2: '#6f8f3c', legs: '#7a6034', shoes: '#5b3b1e', accessory: 'pack', build: 0.94 },
  },
  {
    id: 8, name: 'Daniel', title: 'Professional cyclist', color: '#e64980', personality: 'competitive',
    bio: 'Shaves his legs for aerodynamics and will explain why.', weakness: 'Fragile in a fight.',
    attrs: budget(8, { cycling: 98, stamina: 76, speed: 60, combat: 28, strength: 42, driving: 42, swimming: 44 }, 815),
    ability: { name: 'Efficient Pedaling', desc: 'Cycle 32% faster with no energy cost for 45 seconds, and run 18% faster for 22.', cooldown: 95, effects: [{ key: 'mul:cycle', value: 1.32, dur: 45 }, { key: 'freeCycle', value: 1, dur: 45 }, { key: 'mul:run', value: 1.18, dur: 22 }] },
    coop: { name: 'Peloton', desc: 'Nearby racers use 45% less energy for 45 seconds.', cooldown: 150, effects: [{ key: 'drain', value: 0.55, dur: 45 }] },
    focus: ['speed', 'climbing', 'swimming', 'stamina'], routes: 'BC',
    look: { skin: '#f0c39c', hair: '#5d3b21', hairStyle: 'cycle', top: '#e64980', top2: '#ffffff', legs: '#1b1b2a', shoes: '#ffffff', accessory: 'shades', build: 0.9 },
  },
  {
    id: 9, name: 'Isabella', title: 'Gymnast', color: '#d946ef', personality: 'athletic',
    bio: 'Considers a collapsed bridge a perfectly good balance beam.', weakness: 'Little strength or mechanical sense.',
    attrs: budget(9, { agility: 98, climbing: 64, speed: 62, strength: 40, mechanical: 26, driving: 36, survival: 42 }),
    ability: { name: 'Acrobatics', desc: '+35 on agility challenges and 18% faster on foot for 25 seconds.', cooldown: 90, effects: [{ key: 'check:agility', value: 35, dur: 40 }, { key: 'mul:run', value: 1.18, dur: 25 }] },
    coop: { name: 'Human Ladder', desc: 'Nearby racers gain +22 on agility and climbing challenges for 45 seconds.', cooldown: 140, effects: [{ key: 'check:agility', value: 22, dur: 45 }, { key: 'check:climbing', value: 22, dur: 45 }] },
    focus: ['speed', 'stamina', 'swimming', 'agility'], routes: 'AD',
    look: { skin: '#e8b48c', hair: '#23160f', hairStyle: 'bun', top: '#d946ef', top2: '#ffe0fb', legs: '#8a1fa3', shoes: '#ffffff', accessory: 'ribbon', build: 0.84 },
  },
  {
    id: 10, name: 'Ethan', title: 'Combat specialist', color: '#b3202c', personality: 'aggressive',
    bio: 'Polite until someone touches his motorcycle.', weakness: 'Makes enemies and thinks negotiation is a kind of cheese.',
    attrs: budget(10, { combat: 98, strength: 72, agility: 64, speed: 63, negotiation: 24, intelligence: 42, mechanical: 38, stamina: 62 }, 820),
    ability: { name: 'Combat Fury', desc: '+30 combat score for 40 seconds, restore combat balance and run 20% faster for a while.', cooldown: 100, effects: [{ key: 'combat', value: 30, dur: 40 }, { key: 'mul:run', value: 1.2, dur: 22 }], restore: { balance: 60, morale: 10 } },
    coop: { name: 'Battle Cry', desc: 'Nearby racers gain +15 combat score for 40 seconds.', cooldown: 150, effects: [{ key: 'combat', value: 15, dur: 40 }] },
    focus: ['speed', 'stamina', 'climbing', 'swimming'], routes: 'DB',
    look: { skin: '#d6a074', hair: '#141414', hairStyle: 'buzz', top: '#2b2b30', top2: '#b3202c', legs: '#3b3f35', shoes: '#111111', accessory: 'wraps', build: 1.12 },
  },
  {
    id: 11, name: 'Amelia', title: 'Businesswoman', color: '#0ca678', personality: 'opportunistic',
    bio: 'Everything on the island is for sale, including your shortcut.', weakness: 'Not built for the wilderness.',
    attrs: budget(11, { negotiation: 98, intelligence: 76, driving: 60, luck: 56, speed: 58, strength: 32, survival: 36, climbing: 40 , stamina: 54 }),
    ability: { name: 'Master Negotiator', desc: 'Half prices and +35 on negotiation for 60 seconds. Also collects a business fee.', cooldown: 110, hook: 'haggle', effects: [{ key: 'price', value: 0.5, dur: 60 }, { key: 'check:negotiation', value: 35, dur: 60 }] },
    coop: { name: 'Group Discount', desc: 'Nearby racers pay 30% less for 60 seconds and trust you more.', cooldown: 150, hook: 'rally', effects: [{ key: 'price', value: 0.7, dur: 60 }] },
    focus: ['speed', 'stamina', 'swimming', 'climbing'], routes: 'CB',
    look: { skin: '#7c4a2d', hair: '#1a100b', hairStyle: 'long', top: '#0b7f5d', top2: '#fff1c9', legs: '#1e2f2b', shoes: '#caa24a', accessory: 'case', build: 0.93 },
  },
  {
    id: 12, name: 'Noah', title: 'Adventurous gambler', color: '#f76707', personality: 'gambler',
    bio: 'Chooses roads by coin toss. The coin has two heads.', weakness: 'No real speciality besides being absurdly lucky.',
    attrs: budget(12, { luck: 98, negotiation: 58, agility: 60, speed: 70, stamina: 64, mechanical: 42, strength: 44 }, 815),
    ability: { name: 'Second Chance', desc: 'Your next failed challenge is retried at once. Pulls a random lucky find too.', cooldown: 85, uses: 9, hook: 'gamble', effects: [{ key: 'reroll', value: 1, dur: 120 }] },
    coop: { name: 'Lucky Streak', desc: 'Nearby racers gain +20 luck and one retry for 60 seconds.', cooldown: 160, effects: [{ key: 'attr:luck', value: 20, dur: 60 }, { key: 'reroll', value: 1, dur: 60 }] },
    focus: ['speed', 'stamina', 'climbing', 'swimming'], routes: 'DC',
    look: { skin: '#f0c4a0', hair: '#a8521c', hairStyle: 'curly', top: '#f76707', top2: '#2b2350', legs: '#2b2350', shoes: '#8a5a2b', accessory: 'dice', build: 1.0, beard: '#a8521c' },
  },
  {
    id: 13, name: 'Chloe', title: 'Doctor', color: '#38bdf8', personality: 'cooperative',
    bio: 'Will stop to splint your ankle, then overtake you on the stairs.', weakness: 'Reluctant fighter.',
    attrs: budget(13, { recovery: 98, intelligence: 74, stamina: 52, speed: 41, combat: 28, strength: 40, driving: 46, survival: 58 }),
    ability: { name: 'Rapid Recovery', desc: 'Restore 38 energy and 25 fatigue, and clear every debuff.', cooldown: 135, hook: 'cleanse', restore: { energy: 38, fatigue: -25, wind: 100 } },
    coop: { name: 'Field Medicine', desc: 'Restore 22 energy to every nearby racer and clear their debuffs.', cooldown: 150, hook: 'cleanse', restore: { energy: 22 } },
    focus: ['speed', 'stamina', 'swimming', 'climbing'], routes: 'CE',
    look: { skin: '#c98a5e', hair: '#4a2a16', hairStyle: 'tied', top: '#ffffff', top2: '#38bdf8', legs: '#2c6e91', shoes: '#ffffff', accessory: 'cross', build: 0.92 },
  },
  {
    id: 14, name: 'Leo', title: 'All-round athlete', color: '#94a3b8', personality: 'balanced',
    bio: 'Second place in eleven different sports.', weakness: 'Nothing is terrible, nothing is brilliant.',
    attrs: budget(14, { speed: 49, strength: 54, stamina: 55, agility: 56, climbing: 54, swimming: 54, cycling: 54, driving: 52, combat: 52 }, 753),
    ability: { name: 'Adaptability', desc: '+18 to whichever attribute the current terrain or challenge needs, for 50 seconds, and move 4% faster for 30.', cooldown: 105, hook: 'adapt' },
    coop: { name: 'Team Player', desc: 'You and nearby racers gain +10 success chance and 6% speed for 35 seconds.', cooldown: 140, effects: [{ key: 'check', value: 10, dur: 35 }, { key: 'mul:all', value: 1.06, dur: 35 }] },
    focus: ['speed', 'stamina', 'climbing', 'swimming'], routes: 'ABCDE',
    look: { skin: '#e7b98f', hair: '#e2c36b', hairStyle: 'wavy', top: '#64748b', top2: '#e2f34a', legs: '#334155', shoes: '#e2f34a', accessory: 'medal', build: 1.03 },
  },
];
