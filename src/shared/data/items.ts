import type { Effect } from './characters';
import type { Attr } from './attributes';
import type { RegionId } from './terrain';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythical';
export const RARITY_ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'];
export const RARITY_COLOR: Record<Rarity, string> = {
  common: '#eef1ea', uncommon: '#6fd08c', rare: '#5aa9ff', epic: '#c58bff', legendary: '#ffb938', mythical: '#ff4d4d',
};
/** Chance of each level in percent, before luck and circumstances. */
export const RARITY_CHANCE: Record<Rarity, number> = { common: 45, uncommon: 28, rare: 16, epic: 8, legendary: 2.5, mythical: 0.5 };
export const tierOf = (r: Rarity): number => RARITY_ORDER.indexOf(r);

export type EquipSlot = 'feet' | 'body' | 'hands' | 'gear' | 'back';
export const EQUIP_SLOTS: EquipSlot[] = ['feet', 'body', 'hands', 'gear', 'back'];

/** Tags connect items to obstacle options and rules. */
export type ItemTag =
  | 'rope' | 'light' | 'cut' | 'tool' | 'repair' | 'fuel' | 'map' | 'compass' | 'rain' | 'warm' | 'cool'
  | 'float' | 'swim' | 'climb' | 'medical' | 'armor' | 'bribe' | 'key' | 'bait' | 'blast' | 'plank' | 'mask' | 'grip' | 'disguise' | 'favor';

export type ItemHook =
  | 'boost' | 'long' | 'twice' | 'evolve' | 'fragment' | 'cooldown' | 'hourglass' | 'xp' | 'mastery' | 'clover' | 'capsule' | 'gold' | 'teleport'
  | 'trails' | 'star' | 'rental' | 'pack' | 'whistle' | 'smoke' | 'tire';

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  rarity: Rarity;
  kind: 'consumable' | 'equip' | 'tool' | 'book' | 'part';
  weight: number;
  price: number;
  stack: number;
  desc: string;
  tags?: ItemTag[];
  /** Bonus added to a matching challenge. */
  bonus?: number;
  /** When true a tool is used up by helping once. */
  single?: boolean;
  slot?: EquipSlot;
  slots?: number;
  passive?: { key: string; value: number }[];
  restore?: Partial<Record<'energy' | 'hunger' | 'hydration' | 'fatigue' | 'morale' | 'wind' | 'balance', number>>;
  effects?: Effect[];
  useTime?: number;
  cooldown?: number;
  attr?: Attr;
  cleanse?: boolean;
  /** Only one item of the same group can work at a time, so boosts never pile up. */
  boost?: 'speed' | 'fight' | 'body' | 'mind';
  /** Special behaviour, see sim/journey/items.ts. */
  hook?: ItemHook;
  /** Works by itself at the right moment. It cannot be used by hand. */
  auto?: boolean;
  /** What limits the use of this item, in words. */
  rule?: string;
  category: 'food' | 'gear' | 'tools' | 'medical' | 'vehicle' | 'books' | 'treasure';
}

const list: ItemDef[] = [
  // Food and drink
  { id: 'energydrink', name: 'Energy drink', icon: 'can', rarity: 'common', kind: 'consumable', weight: 0.4, price: 22, stack: 3, desc: '+30 energy and full stamina.', restore: { energy: 30, wind: 100, hydration: 8 }, useTime: 0, cooldown: 20, category: 'food' },
  { id: 'sandwich', name: 'Trail sandwich', icon: 'sandwich', rarity: 'common', kind: 'consumable', weight: 0.4, price: 14, stack: 3, desc: '+35 hunger, +10 energy.', restore: { hunger: 35, energy: 10 }, useTime: 2, category: 'food' },
  { id: 'water', name: 'Water bottle', icon: 'water', rarity: 'common', kind: 'consumable', weight: 0.6, price: 8, stack: 3, desc: '+50 hydration.', restore: { hydration: 50, energy: 4 }, useTime: 0, category: 'food' },
  { id: 'fruit', name: 'Wild fruit', icon: 'fruit', rarity: 'common', kind: 'consumable', weight: 0.3, price: 6, stack: 4, desc: '+15 hunger, +15 hydration.', restore: { hunger: 15, hydration: 15, energy: 4 }, useTime: 0, category: 'food' },
  { id: 'fish', name: 'Grilled fish', icon: 'fish', rarity: 'common', kind: 'consumable', weight: 0.5, price: 16, stack: 3, desc: '+45 hunger, +12 energy.', restore: { hunger: 45, energy: 12 }, useTime: 3, category: 'food' },
  { id: 'chocolate', name: 'Dark chocolate', icon: 'choco', rarity: 'common', kind: 'consumable', weight: 0.2, price: 12, stack: 4, desc: '+12 energy, +12 morale.', restore: { energy: 12, morale: 12, hunger: 8 }, useTime: 0, cooldown: 12, category: 'food' },
  { id: 'coffee', name: 'Mountain coffee', icon: 'coffee', rarity: 'uncommon', kind: 'consumable', weight: 0.4, price: 26, stack: 2, desc: '-22 fatigue and 8% speed for 60 seconds.', restore: { fatigue: -22, energy: 8 }, effects: [{ key: 'mul:all', value: 1.08, dur: 60 }], useTime: 1, cooldown: 60, category: 'food' },
  { id: 'superfood', name: 'Champion ration', icon: 'ration', rarity: 'rare', kind: 'consumable', weight: 0.6, price: 60, stack: 2, desc: '+45 energy, +50 hunger, +30 hydration.', restore: { energy: 45, hunger: 50, hydration: 30, morale: 10 }, useTime: 2, category: 'food' },
  { id: 'elixir', name: 'Valdorian elixir', icon: 'elixir', rarity: 'legendary', kind: 'consumable', weight: 0.3, price: 180, stack: 1, desc: 'Full energy, no fatigue, 20% speed for 60 seconds.', restore: { energy: 100, fatigue: -100, wind: 100, morale: 30 }, effects: [{ key: 'mul:all', value: 1.2, dur: 60 }], useTime: 0, category: 'food' },
  // Equipment
  { id: 'runshoes', name: 'Running shoes', icon: 'shoe', rarity: 'uncommon', kind: 'equip', slot: 'feet', weight: 0.6, price: 90, stack: 1, desc: '+8% running speed.', passive: [{ key: 'mul:run', value: 1.08 }, { key: 'mul:steps', value: 1.06 }], category: 'gear' },
  { id: 'prospikes', name: 'Pro spikes', icon: 'spike', rarity: 'epic', kind: 'equip', slot: 'feet', weight: 0.5, price: 210, stack: 1, desc: '+14% running speed.', passive: [{ key: 'mul:run', value: 1.14 }, { key: 'mul:steps', value: 1.08 }], category: 'gear' },
  { id: 'hikingboots', name: 'Hiking boots', icon: 'boot', rarity: 'common', kind: 'equip', slot: 'feet', weight: 1.2, price: 65, stack: 1, desc: '+10% climbing, +4% running, better grip.', passive: [{ key: 'mul:climb', value: 1.1 }, { key: 'mul:run', value: 1.04 }], tags: ['grip'], bonus: 8, category: 'gear' },
  { id: 'fins', name: 'Swimming fins', icon: 'fins', rarity: 'uncommon', kind: 'equip', slot: 'gear', weight: 0.9, price: 85, stack: 1, desc: '+35% swimming speed.', passive: [{ key: 'mul:swim', value: 1.35 }], tags: ['swim'], bonus: 10, category: 'gear' },
  { id: 'goggles', name: 'Swimming goggles', icon: 'goggles', rarity: 'common', kind: 'equip', slot: 'gear', weight: 0.2, price: 40, stack: 1, desc: '+14% swimming speed.', passive: [{ key: 'mul:swim', value: 1.14 }], tags: ['swim'], bonus: 7, category: 'gear' },
  { id: 'lifejacket', name: 'Life jacket', icon: 'jacket', rarity: 'uncommon', kind: 'equip', slot: 'body', weight: 1.4, price: 60, stack: 1, desc: 'Swimming costs half the energy and water checks are safer.', passive: [{ key: 'swimdrain', value: 0.5 }, { key: 'mul:swim', value: 1.06 }], tags: ['float'], bonus: 16, category: 'gear' },
  { id: 'raincoat', name: 'Raincoat', icon: 'raincoat', rarity: 'common', kind: 'equip', slot: 'body', weight: 0.7, price: 45, stack: 1, desc: 'Halves rain and wind penalties.', passive: [{ key: 'weather:rain', value: 0.5 }, { key: 'weather:wind', value: 0.5 }], tags: ['rain'], bonus: 14, category: 'gear' },
  { id: 'parka', name: 'Polar parka', icon: 'parka', rarity: 'uncommon', kind: 'equip', slot: 'body', weight: 1.6, price: 85, stack: 1, desc: 'Halves snow penalties, helps on frozen ground.', passive: [{ key: 'weather:snow', value: 0.4 }], tags: ['warm'], bonus: 18, category: 'gear' },
  { id: 'vest', name: 'Protective vest', icon: 'vest', rarity: 'rare', kind: 'equip', slot: 'body', weight: 2.4, price: 130, stack: 1, desc: '+10 combat score, softer failures.', passive: [{ key: 'combat', value: 10 }], tags: ['armor'], bonus: 8, category: 'gear' },
  { id: 'gloves', name: 'Combat gloves', icon: 'glove', rarity: 'uncommon', kind: 'equip', slot: 'hands', weight: 0.5, price: 95, stack: 1, desc: '+12 combat score.', passive: [{ key: 'combat', value: 12 }], category: 'gear' },
  { id: 'climbgloves', name: 'Climbing gloves', icon: 'climbglove', rarity: 'uncommon', kind: 'equip', slot: 'hands', weight: 0.3, price: 80, stack: 1, desc: '+18% climbing speed.', passive: [{ key: 'mul:climb', value: 1.18 }], tags: ['climb'], bonus: 10, category: 'gear' },
  { id: 'gauntlets', name: 'Champion gauntlets', icon: 'gauntlet', rarity: 'epic', kind: 'equip', slot: 'hands', weight: 1.1, price: 220, stack: 1, desc: '+20 combat score, +8 strength.', passive: [{ key: 'combat', value: 20 }, { key: 'attr:strength', value: 8 }], category: 'gear' },
  { id: 'helmet', name: 'Safety helmet', icon: 'helmet', rarity: 'common', kind: 'equip', slot: 'gear', weight: 0.8, price: 50, stack: 1, desc: 'Fewer and gentler vehicle accidents.', passive: [{ key: 'safety', value: 0.5 }], tags: ['armor'], bonus: 8, category: 'gear' },
  { id: 'backpack', name: 'Backpack', icon: 'backpack', rarity: 'common', kind: 'equip', slot: 'back', weight: 0.8, price: 55, stack: 1, slots: 2, desc: '+2 inventory slots and easier loads.', passive: [{ key: 'carry', value: 4 }], category: 'gear' },
  { id: 'expeditionpack', name: 'Expedition pack', icon: 'bigpack', rarity: 'rare', kind: 'equip', slot: 'back', weight: 1.2, price: 140, stack: 1, slots: 4, desc: '+4 inventory slots, carries 8 kg more.', passive: [{ key: 'carry', value: 8 }], category: 'gear' },
  { id: 'cloak', name: 'Windrunner cloak', icon: 'cloak', rarity: 'legendary', kind: 'equip', slot: 'body', weight: 0.4, price: 320, stack: 1, desc: '+10% speed everywhere and half weather penalties.', passive: [{ key: 'mul:all', value: 1.1 }, { key: 'weather:rain', value: 0.5 }, { key: 'weather:wind', value: 0.5 }, { key: 'weather:snow', value: 0.5 }, { key: 'weather:sand', value: 0.5 }], tags: ['rain', 'warm'], bonus: 14, category: 'gear' },
  // Tools
  { id: 'rope', name: 'Climbing rope', icon: 'rope', rarity: 'common', kind: 'tool', weight: 1.4, price: 40, stack: 1, desc: '+18 on rope challenges, +10% climbing while carried.', passive: [{ key: 'mul:climb', value: 1.1 }], tags: ['rope'], bonus: 18, category: 'tools' },
  { id: 'grapple', name: 'Grappling hook', icon: 'hook', rarity: 'rare', kind: 'tool', weight: 1.2, price: 120, stack: 1, desc: '+28 on rope challenges, +18% climbing.', passive: [{ key: 'mul:climb', value: 1.18 }], tags: ['rope'], bonus: 28, category: 'tools' },
  { id: 'machete', name: 'Machete', icon: 'machete', rarity: 'common', kind: 'tool', weight: 0.9, price: 45, stack: 1, desc: '+20 when cutting through growth.', tags: ['cut'], bonus: 20, category: 'tools' },
  { id: 'chainsaw', name: 'Chainsaw', icon: 'saw', rarity: 'rare', kind: 'tool', weight: 3.2, price: 130, stack: 1, desc: '+34 when cutting trees and brush.', tags: ['cut'], bonus: 34, category: 'tools' },
  { id: 'toolbox', name: 'Toolbox', icon: 'toolbox', rarity: 'uncommon', kind: 'tool', weight: 2.4, price: 75, stack: 1, desc: '+18 on mechanical challenges and repairs.', tags: ['tool'], bonus: 18, category: 'tools' },
  { id: 'repairkit', name: 'Repair kit', icon: 'kit', rarity: 'common', kind: 'tool', weight: 1.0, price: 40, stack: 2, desc: 'Guarantees one vehicle repair.', tags: ['repair'], bonus: 30, single: true, category: 'vehicle' },
  { id: 'fuelcan', name: 'Fuel container', icon: 'fuel', rarity: 'common', kind: 'tool', weight: 2.2, price: 35, stack: 2, desc: 'Refills 70% of a fuel tank.', tags: ['fuel'], single: true, category: 'vehicle' },
  { id: 'battery', name: 'Spare battery', icon: 'battery', rarity: 'uncommon', kind: 'tool', weight: 1.4, price: 40, stack: 2, desc: 'Recharges an electric vehicle.', tags: ['fuel'], single: true, category: 'vehicle' },
  { id: 'map', name: 'Regional map', icon: 'map', rarity: 'common', kind: 'tool', weight: 0.1, price: 35, stack: 1, desc: 'Reveals obstacles one road ahead. +14 navigation.', tags: ['map'], bonus: 14, category: 'tools' },
  { id: 'compass', name: 'Compass', icon: 'compass', rarity: 'common', kind: 'tool', weight: 0.2, price: 30, stack: 1, desc: '+16 navigation in fog, mazes and storms.', tags: ['compass'], bonus: 16, category: 'tools' },
  { id: 'flashlight', name: 'Flashlight', icon: 'torch', rarity: 'common', kind: 'tool', weight: 0.4, price: 30, stack: 1, desc: 'No night penalty. +18 in caves and tunnels.', passive: [{ key: 'night', value: 0 }], tags: ['light'], bonus: 18, category: 'tools' },
  { id: 'lockpick', name: 'Lockpick set', icon: 'pick', rarity: 'uncommon', kind: 'tool', weight: 0.2, price: 55, stack: 1, desc: '+24 on locks.', tags: ['key'], bonus: 24, category: 'tools' },
  { id: 'gasmask', name: 'Dust mask', icon: 'mask', rarity: 'common', kind: 'tool', weight: 0.4, price: 35, stack: 1, desc: 'Halves sandstorm penalties. +20 against dust.', passive: [{ key: 'weather:sand', value: 0.4 }], tags: ['mask'], bonus: 20, category: 'tools' },
  { id: 'umbrella', name: 'Sun umbrella', icon: 'umbrella', rarity: 'common', kind: 'tool', weight: 0.6, price: 22, stack: 1, desc: 'Halves heat penalties. +16 against heat.', passive: [{ key: 'weather:heat', value: 0.5 }], tags: ['cool'], bonus: 16, category: 'tools' },
  { id: 'dynamite', name: 'Blasting charge', icon: 'blast', rarity: 'rare', kind: 'tool', weight: 1.5, price: 90, stack: 2, desc: '+45 when clearing rock. Single use.', tags: ['blast'], bonus: 45, single: true, category: 'tools' },
  { id: 'plank', name: 'Folding plank', icon: 'plank', rarity: 'common', kind: 'tool', weight: 2.6, price: 28, stack: 1, desc: '+24 when building a crossing.', tags: ['plank'], bonus: 24, category: 'tools' },
  { id: 'bait', name: 'Animal bait', icon: 'bait', rarity: 'common', kind: 'tool', weight: 0.4, price: 15, stack: 3, desc: '+30 when dealing with animals. Single use.', tags: ['bait'], bonus: 30, single: true, category: 'tools' },
  { id: 'goldcoin', name: 'Old gold coin', icon: 'coin', rarity: 'uncommon', kind: 'tool', weight: 0.1, price: 70, stack: 5, desc: 'Sells well. +26 when persuading. Single use.', tags: ['bribe'], bonus: 26, single: true, category: 'treasure' },
  // Medical
  { id: 'firstaid', name: 'First-aid kit', icon: 'firstaid', rarity: 'uncommon', kind: 'consumable', weight: 0.8, price: 50, stack: 2, desc: 'Clears debuffs, -20 fatigue, +18 energy.', restore: { fatigue: -20, energy: 18, balance: 50 }, cleanse: true, tags: ['medical'], bonus: 15, useTime: 3, category: 'medical' },
  { id: 'bandage', name: 'Bandage', icon: 'bandage', rarity: 'common', kind: 'consumable', weight: 0.2, price: 18, stack: 3, desc: 'Clears debuffs.', cleanse: true, restore: { balance: 25 }, useTime: 1, category: 'medical' },
  { id: 'adrenaline', name: 'Adrenaline shot', icon: 'syringe', rarity: 'epic', kind: 'consumable', weight: 0.2, price: 120, stack: 1, desc: '+35 energy and 30% speed for 25 seconds.', restore: { energy: 35, wind: 100 }, effects: [{ key: 'mul:all', value: 1.3, dur: 25 }], useTime: 0, category: 'medical' },
  // Books
  { id: 'book_climb', name: 'Climbing handbook', icon: 'book', rarity: 'uncommon', kind: 'book', weight: 0.5, price: 85, stack: 1, desc: '+6 climbing for the race.', attr: 'climbing', useTime: 6, category: 'books' },
  { id: 'book_swim', name: 'Swimming manual', icon: 'book', rarity: 'uncommon', kind: 'book', weight: 0.5, price: 85, stack: 1, desc: '+6 swimming for the race.', attr: 'swimming', useTime: 6, category: 'books' },
  { id: 'book_drive', name: 'Rally notebook', icon: 'book', rarity: 'uncommon', kind: 'book', weight: 0.5, price: 80, stack: 1, desc: '+6 driving for the race.', attr: 'driving', useTime: 6, category: 'books' },
  { id: 'book_combat', name: 'Martial arts scroll', icon: 'scroll', rarity: 'uncommon', kind: 'book', weight: 0.3, price: 80, stack: 1, desc: '+6 combat power for the race.', attr: 'combat', useTime: 6, category: 'books' },
  { id: 'book_speed', name: 'Runner\'s journal', icon: 'book', rarity: 'rare', kind: 'book', weight: 0.4, price: 130, stack: 1, desc: '+6 speed for the race.', attr: 'speed', useTime: 6, category: 'books' },
  { id: 'book_mech', name: 'Engine schematics', icon: 'scroll', rarity: 'uncommon', kind: 'book', weight: 0.3, price: 75, stack: 1, desc: '+6 mechanical skill for the race.', attr: 'mechanical', useTime: 6, category: 'books' },
  // Vehicle upgrades
  { id: 'turbo', name: 'Turbo module', icon: 'turbo', rarity: 'rare', kind: 'part', weight: 1.6, price: 120, stack: 1, desc: 'Fit to a motor vehicle: +15% top speed.', category: 'vehicle' },
  { id: 'offroadtires', name: 'All-terrain tires', icon: 'tire', rarity: 'uncommon', kind: 'part', weight: 2.0, price: 80, stack: 1, desc: 'Fit to any vehicle: better off road, fewer flats.', category: 'vehicle' },
  { id: 'armorplate', name: 'Reinforced frame', icon: 'plate', rarity: 'uncommon', kind: 'part', weight: 2.4, price: 70, stack: 1, desc: 'Fit to any vehicle: +40 durability.', category: 'vehicle' },
  // Treasure
  { id: 'gem', name: 'Valdorian sapphire', icon: 'gem', rarity: 'epic', kind: 'tool', weight: 0.2, price: 240, stack: 2, desc: 'Worth a fortune at any shop. +35 when persuading.', tags: ['bribe'], bonus: 35, single: true, category: 'treasure' },
  { id: 'idol', name: 'Golden idol', icon: 'idol', rarity: 'legendary', kind: 'tool', weight: 1.0, price: 380, stack: 1, desc: 'Carry it for +12 luck, or sell it.', passive: [{ key: 'attr:luck', value: 12 }], category: 'treasure' },
  // Speed and movement
  { id: 'speedpotion', name: 'Speed potion', icon: 'potion', rarity: 'uncommon', kind: 'consumable', weight: 0.3, price: 45, stack: 2, desc: '25% running speed for 15 seconds.', effects: [{ key: 'mul:run', value: 1.25, dur: 15 }], useTime: 0, cooldown: 30, boost: 'speed', category: 'medical' },
  { id: 'turboshoes', name: 'Turbo sneakers', icon: 'turboshoe', rarity: 'rare', kind: 'consumable', weight: 0.5, price: 95, stack: 1, desc: '15% running speed for 60 seconds. Then the soles are gone.', effects: [{ key: 'mul:run', value: 1.15, dur: 60 }], useTime: 0, cooldown: 60, boost: 'speed', category: 'gear' },
  { id: 'rocketboots', name: 'Rocket boots', icon: 'rocketboot', rarity: 'epic', kind: 'consumable', weight: 0.9, price: 150, stack: 1, desc: '70% running speed for 5 seconds. Burns 45 stamina and 5 energy.', restore: { wind: -45, energy: -5 }, effects: [{ key: 'mul:run', value: 1.7, dur: 5 }], useTime: 0, cooldown: 40, boost: 'speed', rule: 'Needs at least 20 energy.', category: 'gear' },
  { id: 'staminacandy', name: 'Infinite stamina candy', icon: 'candy', rarity: 'uncommon', kind: 'consumable', weight: 0.1, price: 48, stack: 2, desc: 'No energy or stamina use for 15 seconds.', effects: [{ key: 'tireless', value: 1, dur: 15 }], useTime: 0, cooldown: 45, category: 'food' },
  { id: 'featherboots', name: 'Feather boots', icon: 'featherboot', rarity: 'rare', kind: 'equip', slot: 'feet', weight: 0.3, price: 150, stack: 1, desc: 'Rough ground slows you 60% less. +6% running speed.', passive: [{ key: 'rough', value: 0.4 }, { key: 'mul:run', value: 1.06 }], category: 'gear' },
  { id: 'springsoles', name: 'Spring insoles', icon: 'spring', rarity: 'rare', kind: 'equip', slot: 'feet', weight: 0.4, price: 135, stack: 1, desc: 'Longer, safer jumps and +7% running speed.', passive: [{ key: 'mul:run', value: 1.07 }, { key: 'jump', value: 0.35 }], category: 'gear' },
  { id: 'mudboots', name: 'Mud boots', icon: 'mudboot', rarity: 'uncommon', kind: 'equip', slot: 'feet', weight: 1.1, price: 70, stack: 1, desc: 'Swamps and mud hardly slow you. +14 grip. +4% running speed.', passive: [{ key: 'mud', value: 0.15 }, { key: 'mul:run', value: 1.04 }], tags: ['grip'], bonus: 14, category: 'gear' },
  { id: 'luckysocks', name: 'Unwashed lucky socks', icon: 'socks', rarity: 'uncommon', kind: 'equip', slot: 'feet', weight: 0.1, price: 60, stack: 1, desc: '+10 luck and +5% running speed. Rivals keep a respectful distance.', passive: [{ key: 'attr:luck', value: 10 }, { key: 'mul:run', value: 1.05 }], category: 'gear' },
  { id: 'windcape', name: 'Wind cape', icon: 'cape', rarity: 'uncommon', kind: 'equip', slot: 'body', weight: 0.4, price: 75, stack: 1, desc: 'Strong wind costs you almost nothing. +3% speed everywhere.', passive: [{ key: 'weather:wind', value: 0.15 }, { key: 'mul:all', value: 1.03 }], category: 'gear' },
  { id: 'stormsuit', name: 'Storm suit', icon: 'stormsuit', rarity: 'rare', kind: 'equip', slot: 'body', weight: 1.3, price: 140, stack: 1, desc: 'Cuts every weather penalty by 65%.', passive: [{ key: 'weather:rain', value: 0.35 }, { key: 'weather:wind', value: 0.35 }, { key: 'weather:snow', value: 0.35 }, { key: 'weather:sand', value: 0.35 }, { key: 'weather:heat', value: 0.35 }], tags: ['rain', 'warm'], bonus: 18, category: 'gear' },
  { id: 'mountaingloves', name: 'Mountain gloves', icon: 'mountglove', rarity: 'rare', kind: 'equip', slot: 'hands', weight: 0.4, price: 125, stack: 1, desc: '+30% climbing speed.', passive: [{ key: 'mul:climb', value: 1.3 }], tags: ['climb'], bonus: 16, category: 'gear' },
  { id: 'exoband', name: 'Prototype exo-band', icon: 'exoband', rarity: 'epic', kind: 'equip', slot: 'gear', weight: 0.6, price: 230, stack: 1, desc: '+12 strength, +10 agility, +8 stamina. It hums.', passive: [{ key: 'attr:strength', value: 12 }, { key: 'attr:agility', value: 10 }, { key: 'attr:stamina', value: 8 }], category: 'gear' },
  { id: 'charm', name: 'Old family charm', icon: 'charm', rarity: 'rare', kind: 'equip', slot: 'gear', weight: 0.1, price: 120, stack: 1, desc: '+12 luck and +6 on every challenge.', passive: [{ key: 'attr:luck', value: 12 }, { key: 'check', value: 6 }], category: 'gear' },
  { id: 'goldshoes', name: 'Golden running shoes', icon: 'goldshoe', rarity: 'legendary', kind: 'consumable', weight: 0.4, price: 330, stack: 1, desc: 'Permanent +8 speed for this race.', hook: 'gold', useTime: 0, rule: 'Works once per racer.', category: 'gear' },
  { id: 'teleport', name: 'Teleport crystal', icon: 'crystal', rarity: 'epic', kind: 'consumable', weight: 0.2, price: 140, stack: 1, desc: 'Jump up to 45 metres ahead on the road you are on.', hook: 'teleport', useTime: 0, cooldown: 60, rule: 'Never past an obstacle, a junction or a checkpoint, and not in water or on a rock face.', category: 'treasure' },
  // Ability enhancement
  { id: 'booster', name: 'Ability booster', icon: 'booster', rarity: 'rare', kind: 'consumable', weight: 0.2, price: 85, stack: 1, desc: 'Your next ability is 30% more effective.', hook: 'boost', useTime: 0, rule: 'One booster per ability use.', category: 'medical' },
  { id: 'longpotion', name: 'Ability duration potion', icon: 'longpotion', rarity: 'rare', kind: 'consumable', weight: 0.3, price: 80, stack: 1, desc: 'Your next ability lasts 50% longer.', hook: 'long', useTime: 0, rule: 'One potion per ability use.', category: 'medical' },
  { id: 'cooldowncrystal', name: 'Cooldown crystal', icon: 'cooldown', rarity: 'rare', kind: 'consumable', weight: 0.2, price: 95, stack: 2, desc: 'Halves the time left until your ability is ready.', hook: 'cooldown', useTime: 0, cooldown: 60, rule: 'Once per minute.', category: 'treasure' },
  { id: 'doublestone', name: 'Double activation stone', icon: 'doublestone', rarity: 'epic', kind: 'consumable', weight: 0.3, price: 160, stack: 1, desc: 'Your next ability can be used a second time right away.', hook: 'twice', useTime: 0, cooldown: 150, rule: 'The second use cannot be doubled again.', category: 'treasure' },
  { id: 'fragment', name: 'Awakening fragment', icon: 'fragment', rarity: 'epic', kind: 'consumable', weight: 0.1, price: 120, stack: 3, desc: 'Three of them awaken your ability: 25% stronger and ready 15% sooner for the rest of the race.', hook: 'fragment', useTime: 0, rule: 'Needs three fragments. Works once per racer.', category: 'treasure' },
  { id: 'evolution', name: 'Evolution stone', icon: 'evolution', rarity: 'legendary', kind: 'consumable', weight: 0.3, price: 300, stack: 1, desc: 'For 120 seconds your ability evolves: 50% stronger, 25% longer, and it clears every debuff.', hook: 'evolve', useTime: 0, cooldown: 240, rule: 'Total ability power is capped at 175%.', category: 'treasure' },
  { id: 'xpbook', name: 'Experience book', icon: 'xpbook', rarity: 'uncommon', kind: 'consumable', weight: 0.4, price: 55, stack: 2, desc: '+80 experience.', hook: 'xp', useTime: 3, category: 'books' },
  { id: 'mastery', name: 'Mastery scroll', icon: 'mastery', rarity: 'epic', kind: 'consumable', weight: 0.2, price: 170, stack: 1, desc: '+5 to an attribute of your choice for the race.', hook: 'mastery', useTime: 0, category: 'books' },
  { id: 'clover', name: 'Lucky clover', icon: 'clover', rarity: 'uncommon', kind: 'consumable', weight: 0.1, price: 40, stack: 2, desc: 'Your next chance roll is 25 points better.', hook: 'clover', useTime: 0, rule: 'One clover at a time.', category: 'treasure' },
  { id: 'capsule', name: 'Mystery capsule', icon: 'capsule', rarity: 'uncommon', kind: 'consumable', weight: 0.1, price: 30, stack: 2, desc: 'Something good happens. Or something else.', hook: 'capsule', useTime: 0, cooldown: 25, category: 'medical' },
  // Strategy
  { id: 'combatpotion', name: 'Combat power potion', icon: 'redpotion', rarity: 'uncommon', kind: 'consumable', weight: 0.3, price: 50, stack: 2, desc: '+18 combat score for 90 seconds.', effects: [{ key: 'combat', value: 18, dur: 90 }], useTime: 0, boost: 'fight', category: 'medical' },
  { id: 'strengthtonic', name: 'Strength enhancer', icon: 'flask', rarity: 'uncommon', kind: 'consumable', weight: 0.3, price: 45, stack: 2, desc: '+18 strength for 120 seconds.', effects: [{ key: 'attr:strength', value: 18, dur: 120 }], useTime: 0, boost: 'body', category: 'medical' },
  { id: 'mindtonic', name: 'Intelligence enhancer', icon: 'mindtonic', rarity: 'uncommon', kind: 'consumable', weight: 0.3, price: 45, stack: 2, desc: '+18 intelligence for 120 seconds.', effects: [{ key: 'attr:intelligence', value: 18, dur: 120 }], useTime: 0, boost: 'mind', category: 'medical' },
  { id: 'survivalguide', name: 'Survival guide', icon: 'guide', rarity: 'uncommon', kind: 'tool', weight: 0.4, price: 70, stack: 1, desc: '+12 survival while carried. Warns of trouble in conversations.', passive: [{ key: 'attr:survival', value: 12 }, { key: 'wary', value: 1 }], category: 'books' },
  { id: 'sparetire', name: 'Spare tire', icon: 'sparetire', rarity: 'common', kind: 'tool', weight: 2, price: 35, stack: 1, desc: 'Fixes a flat tire at once.', hook: 'tire', single: true, rule: 'Only for a vehicle with a flat tire.', category: 'vehicle' },
  { id: 'emergencyfood', name: 'Emergency food', icon: 'foodbox', rarity: 'common', kind: 'tool', weight: 0.6, price: 30, stack: 2, desc: 'Eaten by itself when your energy drops below 12: +25 energy, +25 hunger.', auto: true, category: 'food' },
  { id: 'medkit', name: 'Medical kit', icon: 'medkit', rarity: 'rare', kind: 'consumable', weight: 1, price: 95, stack: 1, desc: 'Clears debuffs, +40 energy, -35 fatigue. +28 when treating others.', restore: { energy: 40, fatigue: -35, balance: 100 }, cleanse: true, tags: ['medical'], bonus: 28, useTime: 3, category: 'medical' },
  { id: 'ladder', name: 'Portable ladder', icon: 'ladder', rarity: 'common', kind: 'tool', weight: 2.4, price: 38, stack: 1, desc: '+18 when climbing over or bridging something.', tags: ['climb', 'plank', 'rope'], bonus: 18, category: 'tools' },
  { id: 'trailmap', name: 'Hidden route map', icon: 'trailmap', rarity: 'rare', kind: 'consumable', weight: 0.1, price: 90, stack: 1, desc: 'Reveals the next hidden shortcut and every obstacle on the next two roads.', hook: 'trails', useTime: 0, category: 'tools' },
  { id: 'universalkey', name: 'Universal key', icon: 'goldkey', rarity: 'epic', kind: 'tool', weight: 0.1, price: 190, stack: 1, desc: 'Opens every chest at once. +60 on locks.', tags: ['key'], bonus: 60, category: 'tools' },
  { id: 'disguise', name: 'Bandit disguise', icon: 'disguise', rarity: 'uncommon', kind: 'tool', weight: 0.5, price: 60, stack: 1, desc: 'Bandits let you walk straight through. Single use.', tags: ['disguise'], bonus: 60, single: true, category: 'tools' },
  { id: 'coupon', name: 'Negotiation coupon', icon: 'coupon', rarity: 'common', kind: 'consumable', weight: 0.1, price: 20, stack: 2, desc: '30% off everything and +12 negotiation for 90 seconds.', effects: [{ key: 'price', value: 0.7, dur: 90 }, { key: 'check:negotiation', value: 12, dur: 90 }], useTime: 0, cooldown: 90, category: 'treasure' },
  { id: 'mealticket', name: 'Free restaurant ticket', icon: 'ticket', rarity: 'uncommon', kind: 'tool', weight: 0.1, price: 40, stack: 2, desc: 'Your next meal in a diner or restaurant is free.', auto: true, category: 'treasure' },
  { id: 'rentalticket', name: 'Vehicle rental ticket', icon: 'rental', rarity: 'rare', kind: 'consumable', weight: 0.1, price: 110, stack: 1, desc: 'A rental vehicle that suits this road is brought to you.', hook: 'rental', useTime: 0, rule: 'Only on roads that allow vehicles, and only on foot.', category: 'vehicle' },
  { id: 'packextension', name: 'Backpack expansion', icon: 'patch', rarity: 'uncommon', kind: 'consumable', weight: 0.2, price: 65, stack: 1, desc: 'Permanent +1 pack slot and 2 kg more to carry.', hook: 'pack', useTime: 0, rule: 'Works twice per racer.', category: 'gear' },
  { id: 'detector', name: 'Treasure detector', icon: 'detector', rarity: 'rare', kind: 'tool', weight: 1.3, price: 120, stack: 1, desc: 'Shows every hidden find within 70 metres.', passive: [{ key: 'detect', value: 1 }], category: 'tools' },
  { id: 'bridgekit', name: 'Portable bridge materials', icon: 'bridgekit', rarity: 'uncommon', kind: 'tool', weight: 3, price: 60, stack: 1, desc: '+45 when building a crossing. Single use.', tags: ['plank'], bonus: 45, single: true, category: 'tools' },
  { id: 'recoverykit', name: 'Emergency recovery kit', icon: 'recoverykit', rarity: 'uncommon', kind: 'tool', weight: 0.7, price: 65, stack: 1, desc: 'When you stumble, crash or twist an ankle you are up in half the time. Three uses.', auto: true, rule: 'Three uses.', category: 'medical' },
  { id: 'favortoken', name: 'Favor token', icon: 'favor', rarity: 'rare', kind: 'tool', weight: 0.1, price: 100, stack: 2, desc: 'Hand it over in a conversation: any check there succeeds.', tags: ['favor'], rule: 'Used by the choice it belongs to.', category: 'treasure' },
  { id: 'ducttape', name: 'Duct tape', icon: 'tape', rarity: 'common', kind: 'tool', weight: 0.2, price: 12, stack: 3, desc: '+22 on one mechanical challenge. Fixes nearly everything once.', tags: ['tool'], bonus: 22, single: true, category: 'tools' },
  { id: 'honey', name: 'Royal honey', icon: 'honey', rarity: 'uncommon', kind: 'consumable', weight: 0.4, price: 34, stack: 2, desc: '+18 energy, +20 hunger, +8 morale. Animals will do anything for it.', restore: { energy: 18, hunger: 20, morale: 8 }, tags: ['bait'], bonus: 36, useTime: 1, category: 'food' },
  { id: 'whistle', name: 'Referee whistle', icon: 'whistle', rarity: 'uncommon', kind: 'consumable', weight: 0.1, price: 45, stack: 2, desc: 'Every rival within 25 metres looks around, confused: 20% slower for 6 seconds.', hook: 'whistle', useTime: 0, cooldown: 60, rule: 'Allies know the trick.', category: 'treasure' },
  { id: 'smokebomb', name: 'Smoke bomb', icon: 'smokebomb', rarity: 'rare', kind: 'consumable', weight: 0.3, price: 75, stack: 2, desc: 'Leave any fight at once. Nobody can challenge you for 60 seconds.', hook: 'smoke', useTime: 0, cooldown: 30, category: 'tools' },
  { id: 'rubberduck', name: 'Rubber duck', icon: 'duck', rarity: 'common', kind: 'tool', weight: 0.1, price: 5, stack: 5, desc: 'Useless, everybody agrees. +8 on water challenges, and nobody knows why.', tags: ['float', 'swim'], bonus: 8, category: 'treasure' },
  { id: 'token', name: 'Festival token', icon: 'token', rarity: 'common', kind: 'tool', weight: 0, price: 6, stack: 9, desc: 'One spin of the lucky wheel at any festival.', category: 'treasure' },
  { id: 'phoenix', name: 'Phoenix feather', icon: 'phoenix', rarity: 'mythical', kind: 'tool', weight: 0.1, price: 500, stack: 1, desc: 'When you collapse you rise at once with full energy and 20% speed for 30 seconds. Single use.', auto: true, category: 'treasure' },
  { id: 'starcompass', name: 'Star compass', icon: 'starcompass', rarity: 'mythical', kind: 'consumable', weight: 0.2, price: 520, stack: 1, desc: 'Learn every hidden trail on the island. +6 luck and +6 intelligence for this race.', hook: 'star', useTime: 0, category: 'treasure' },
  { id: 'hourglass', name: 'Hourglass of Valdoria', icon: 'hourglass', rarity: 'mythical', kind: 'consumable', weight: 0.4, price: 480, stack: 1, desc: 'Both abilities are ready at once, and stay 20% quicker for this race.', hook: 'hourglass', useTime: 0, rule: 'The lasting bonus works once per racer.', category: 'treasure' },
];

export const ITEMS: Record<string, ItemDef> = Object.fromEntries(list.map((i) => [i.id, i]));
export const ITEM_LIST = list;

const TIER_SIZE = Object.fromEntries(RARITY_ORDER.map((t) => [t, list.filter((i) => i.rarity === t).length])) as Record<Rarity, number>;

/** Things that turn up more often where they are needed. */
export function affinity(i: ItemDef, region?: RegionId): number {
  let w = 1;
  if (region === 'highway' && i.category === 'vehicle') w *= 2.2;
  if (region === 'valley' && (i.tags?.includes('swim') || i.tags?.includes('float') || i.id === 'fish')) w *= 2.5;
  if (region === 'mountain' && (i.tags?.includes('rope') || i.tags?.includes('climb') || i.tags?.includes('warm'))) w *= 2.5;
  if ((region === 'forest' || region === 'jungle') && i.tags?.includes('cut')) w *= 2;
  if (region === 'desert' && (i.id === 'water' || i.tags?.includes('mask') || i.tags?.includes('cool'))) w *= 2.5;
  if (region === 'swamp' && i.id === 'mudboots') w *= 3;
  if (region === 'canyon' && (i.id === 'disguise' || i.id === 'smokebomb')) w *= 2.5;
  return w;
}
/** Chance of a level in relative terms. Quality 0 is an ordinary find, 1 the best there is. */
export const tierWeight = (t: Rarity, quality: number): number => RARITY_CHANCE[t] * Math.pow(1 + quality * 0.55, tierOf(t)) * (t === 'common' ? 1 - quality * 0.45 : 1);
/** Loot weights: the level decides first, then every item of a level is equally likely apart from the region. */
export function lootWeight(i: ItemDef, quality: number, region?: RegionId): number {
  return (tierWeight(i.rarity, quality) / TIER_SIZE[i.rarity]) * affinity(i, region);
}
