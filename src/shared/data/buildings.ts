import type { Attr } from './attributes';
import type { RegionId } from './terrain';
import type { VehicleId } from './vehicles';

export type BuildingId =
  | 'diner' | 'restaurant' | 'gasstation' | 'hospital' | 'hotel' | 'garage' | 'dealership' | 'shop' | 'gym'
  | 'swimschool' | 'driveschool' | 'dojo' | 'lab' | 'house' | 'campsite' | 'hall' | 'market' | 'cave' | 'info' | 'jetty';

export interface BuildingAction {
  id: string;
  label: string;
  desc: string;
  time: number;
  price: number;
  activity: 'eating' | 'sleeping' | 'shopping' | 'training' | 'repairing' | 'healing' | 'researching' | 'exploring' | 'negotiating' | 'puzzle' | 'fighting' | 'resting' | 'fishing';
  restore?: Partial<Record<'energy' | 'hunger' | 'hydration' | 'fatigue' | 'morale' | 'balance' | 'wind', number>>;
  train?: Attr | 'choose';
  gain?: number;
  /** Attribute check that decides the outcome of the hook. */
  check?: { attr: Attr; diff: number };
  hook?: 'cleanse' | 'lab' | 'repair' | 'refuel' | 'info' | 'explore' | 'arena' | 'mission' | 'sellall' | 'upgrade' | 'rumour' | 'surprise' | 'fish' | 'gather';
  /** How many times each racer may use it. */
  limit?: number;
}

export interface BuildingDef {
  id: BuildingId;
  name: string;
  desc: string;
  regions: Partial<Record<RegionId, number>>;
  actions: BuildingAction[];
  /** Item categories sold here, with how many lines of stock. */
  stock?: { cats: string[]; count: number };
  vehicles?: { ids: VehicleId[]; count: number };
}

const list: BuildingDef[] = [
  {
    id: 'diner', name: 'Roadside diner', desc: 'Hot food, loud radio, quick service.', regions: { highway: 5, plains: 3, desert: 3, farmland: 3, coast: 2 },
    stock: { cats: ['food'], count: 3 },
    actions: [
      { id: 'meal', label: 'Quick meal', desc: '+28 energy, +55 hunger, +35 hydration. Sometimes a surprise.', time: 11, price: 24, activity: 'eating', restore: { energy: 28, hunger: 55, hydration: 35, morale: 6 }, hook: 'surprise' },
      { id: 'coffee', label: 'Coffee at the counter', desc: '-16 fatigue, +10 energy.', time: 3, price: 10, activity: 'eating', restore: { fatigue: -16, energy: 10, hydration: 10 } },
    ],
  },
  {
    id: 'restaurant', name: 'Restaurant', desc: 'Slower, but you leave feeling new.', regions: { village: 5, city: 5, coast: 2 },
    actions: [
      { id: 'feast', label: 'Full course', desc: '+48 energy, full hunger, +60 hydration, +18 morale.', time: 19, price: 48, activity: 'eating', restore: { energy: 48, hunger: 100, hydration: 60, morale: 18, fatigue: -8 } },
      { id: 'takeaway', label: 'Takeaway', desc: '+18 energy, +35 hunger.', time: 6, price: 22, activity: 'eating', restore: { energy: 18, hunger: 35, hydration: 15 } },
    ],
  },
  {
    id: 'gasstation', name: 'Gas station', desc: 'Fuel, spares and snacks.', regions: { highway: 7, desert: 3, city: 2, plains: 2 },
    stock: { cats: ['vehicle', 'food'], count: 4 },
    actions: [
      { id: 'refuel', label: 'Fill up', desc: 'Refill fuel or battery.', time: 6, price: 28, activity: 'repairing', hook: 'refuel' },
      { id: 'coolant', label: 'Service the engine', desc: 'Repair faults and +25 durability.', time: 7, price: 30, activity: 'repairing', hook: 'repair' },
    ],
  },
  {
    id: 'hospital', name: 'Hospital', desc: 'Doctors treat racers first today.', regions: { village: 3, city: 5, farmland: 1 },
    stock: { cats: ['medical'], count: 2 },
    actions: [
      { id: 'treat', label: 'Full treatment', desc: 'Clear debuffs, +42 energy, -45 fatigue, full balance.', time: 12, price: 50, activity: 'healing', restore: { energy: 42, fatigue: -45, balance: 100 }, hook: 'cleanse' },
      { id: 'checkup', label: 'Quick check-up', desc: 'Clear debuffs, +14 energy, -14 fatigue.', time: 4, price: 15, activity: 'healing', restore: { energy: 14, fatigue: -14, balance: 60 }, hook: 'cleanse' },
    ],
  },
  {
    id: 'hotel', name: 'Hotel', desc: 'Clean sheets at a dangerous price in minutes.', regions: { city: 4, village: 3, coast: 3, snow: 1 },
    actions: [
      { id: 'nap', label: 'Power nap', desc: '+60 energy, -55 fatigue, +10 morale.', time: 17, price: 42, activity: 'sleeping', restore: { energy: 60, fatigue: -55, morale: 10, wind: 100 } },
      { id: 'lounge', label: 'Sit in the lounge', desc: '+20 energy, -15 fatigue.', time: 6, price: 12, activity: 'resting', restore: { energy: 20, fatigue: -15 } },
    ],
  },
  {
    id: 'garage', name: 'Garage', desc: 'Repairs, tuning and used parts.', regions: { highway: 5, city: 3, plains: 2, desert: 2, farmland: 2 },
    stock: { cats: ['vehicle'], count: 3 }, vehicles: { ids: ['bicycle', 'scooter', 'motorcycle', 'quad', 'car'], count: 1 },
    actions: [
      { id: 'repair', label: 'Full repair', desc: 'Fix every fault and restore durability.', time: 9, price: 45, activity: 'repairing', hook: 'repair' },
      { id: 'upgrade', label: 'Tune the vehicle', desc: '+10% top speed and +15 durability.', time: 10, price: 65, activity: 'repairing', hook: 'upgrade', limit: 2 },
      { id: 'refuel', label: 'Refuel', desc: 'Refill fuel or battery.', time: 6, price: 25, activity: 'repairing', hook: 'refuel' },
    ],
  },
  {
    id: 'dealership', name: 'Vehicle dealership', desc: 'A few vehicles, first come first served.', regions: { city: 4, highway: 3, village: 2, plains: 2 },
    vehicles: { ids: ['racingbike', 'ebike', 'motorcycle', 'sportscar', 'car', 'offroad', 'quad', 'scooter', 'mountainbike'], count: 3 },
    actions: [
      { id: 'testdrive', label: 'Take a test drive', desc: 'Guaranteed +4 driving.', time: 7, price: 15, activity: 'training', train: 'driving', gain: 4, limit: 1 },
    ],
  },
  {
    id: 'shop', name: 'Equipment shop', desc: 'Outdoor gear and tools.', regions: { village: 6, city: 5, mountain: 2, coast: 2, plains: 2, snow: 2 },
    stock: { cats: ['gear', 'tools', 'medical', 'books'], count: 6 },
    actions: [
      { id: 'sell', label: 'Sell treasure', desc: 'Sell coins, gems and idols at full value.', time: 4, price: 0, activity: 'negotiating', hook: 'sellall' },
      { id: 'refine', label: 'Upgrade equipment', desc: 'Improve your best equipped item by one level: its bonus grows by a third.', time: 7, price: 60, activity: 'shopping', hook: 'upgrade', limit: 2 },
    ],
  },
  {
    id: 'gym', name: 'Training gym', desc: 'Guaranteed progress, if you have the time.', regions: { village: 4, city: 4 },
    actions: [
      { id: 'speed', label: 'Sprint drills', desc: 'Guaranteed +6 speed.', time: 17, price: 45, activity: 'training', train: 'speed', gain: 6, limit: 1 },
      { id: 'strength', label: 'Weights', desc: 'Guaranteed +10 strength.', time: 9, price: 30, activity: 'training', train: 'strength', gain: 10, limit: 1 },
      { id: 'stamina', label: 'Endurance circuit', desc: 'Guaranteed +8 stamina.', time: 14, price: 40, activity: 'training', train: 'stamina', gain: 8, limit: 1 },
    ],
  },
  {
    id: 'swimschool', name: 'Swimming academy', desc: 'Pool, coach, whistle.', regions: { valley: 4, coast: 4, city: 1 },
    actions: [
      { id: 'lesson', label: 'Stroke clinic', desc: 'Guaranteed +14 swimming.', time: 9, price: 30, activity: 'training', train: 'swimming', gain: 14, limit: 2 },
      { id: 'shower', label: 'Shower and drink', desc: '+60 hydration, +8 energy.', time: 5, price: 8, activity: 'resting', restore: { hydration: 60, energy: 8 } },
    ],
  },
  {
    id: 'driveschool', name: 'Driving school', desc: 'Cones have been hit here.', regions: { highway: 3, city: 3, plains: 2 },
    actions: [
      { id: 'lesson', label: 'Skid pan lesson', desc: 'Guaranteed +12 driving.', time: 11, price: 35, activity: 'training', train: 'driving', gain: 12, limit: 2 },
      { id: 'cycle', label: 'Cycling class', desc: 'Guaranteed +12 cycling.', time: 11, price: 30, activity: 'training', train: 'cycling', gain: 12, limit: 1 },
    ],
  },
  {
    id: 'dojo', name: 'Combat training center', desc: 'Spar, or enter the arena for a purse.', regions: { canyon: 3, city: 3, village: 1, desert: 1 },
    actions: [
      { id: 'spar', label: 'Sparring session', desc: 'Guaranteed +10 combat power.', time: 10, price: 30, activity: 'training', train: 'combat', gain: 10, limit: 2 },
      { id: 'arena', label: 'Enter the arena', desc: 'Fight the house champion for a purse and rare gear.', time: 2, price: 0, activity: 'fighting', hook: 'arena', limit: 1 },
    ],
  },
  {
    id: 'lab', name: 'Research laboratory', desc: 'Experimental enhancement. Sign here, and here.', regions: { city: 3, mountain: 2, snow: 2, desert: 2, jungle: 1 },
    actions: [
      { id: 'enhance', label: 'Risky enhancement', desc: '10% +20, 50% +10, 25% +5, 10% nothing, 5% -10 to a chosen attribute.', time: 12, price: 70, activity: 'researching', train: 'choose', hook: 'lab', limit: 2 },
      { id: 'assist', label: 'Help with an experiment', desc: 'Intelligence test. Earn money and experience.', time: 11, price: 0, activity: 'puzzle', check: { attr: 'intelligence', diff: 52 }, hook: 'mission', limit: 1 },
    ],
  },
  {
    id: 'house', name: 'Abandoned house', desc: 'Something moves upstairs.', regions: { forest: 3, highway: 3, swamp: 3, farmland: 3, desert: 2 },
    actions: [
      { id: 'search', label: 'Search the rooms', desc: 'Survival check. Loot, or trouble.', time: 10, price: 0, activity: 'exploring', check: { attr: 'survival', diff: 48 }, hook: 'explore', limit: 2 },
      { id: 'rest', label: 'Rest on the old sofa', desc: '+24 energy, -12 fatigue.', time: 9, price: 0, activity: 'resting', restore: { energy: 24, fatigue: -12 } },
    ],
  },
  {
    id: 'campsite', name: 'Campsite', desc: 'A fire, a pot, and room for one more.', regions: { forest: 5, mountain: 5, valley: 4, jungle: 3, snow: 4, canyon: 2, plains: 2, swamp: 2 },
    actions: [
      { id: 'camp', label: 'Rest by the fire', desc: '+36 energy, -26 fatigue, +8 morale. Free.', time: 12, price: 0, activity: 'resting', restore: { energy: 36, fatigue: -26, morale: 8, wind: 100 } },
      { id: 'cook', label: 'Forage and cook', desc: 'Survival check for food and water.', time: 9, price: 0, activity: 'eating', check: { attr: 'survival', diff: 42 }, restore: { hunger: 38, hydration: 35, energy: 10 }, limit: 2 },
    ],
  },
  {
    id: 'hall', name: 'Village hall', desc: 'Locals with errands and opinions.', regions: { village: 4, farmland: 4, valley: 2, coast: 2, plains: 2 },
    actions: [
      { id: 'mission', label: 'Settle a dispute', desc: 'Negotiation mission for money and goodwill.', time: 11, price: 0, activity: 'negotiating', check: { attr: 'negotiation', diff: 50 }, hook: 'mission', limit: 1 },
      { id: 'labour', label: 'Haul supplies', desc: 'Strength job for steady pay.', time: 13, price: 0, activity: 'exploring', check: { attr: 'strength', diff: 42 }, hook: 'mission', limit: 1 },
    ],
  },
  {
    id: 'market', name: 'Trading market', desc: 'Every stall insists it is the cheapest.', regions: { village: 5, desert: 4, city: 3, coast: 2 },
    stock: { cats: ['food', 'tools', 'gear', 'books', 'treasure'], count: 6 },
    actions: [
      { id: 'sell', label: 'Sell treasure', desc: 'Sell coins, gems and idols at full value.', time: 4, price: 0, activity: 'negotiating', hook: 'sellall' },
      { id: 'rumour', label: 'Buy a rumour', desc: 'Reveals a hidden shortcut or the obstacles ahead.', time: 4, price: 25, activity: 'negotiating', hook: 'rumour', limit: 2 },
    ],
  },
  {
    id: 'cave', name: 'Secret cave', desc: 'Cold air and a faint glitter.', regions: { canyon: 4, mountain: 3, jungle: 3, forest: 1, coast: 1 },
    actions: [
      { id: 'explore', label: 'Explore the cave', desc: 'Survival check. Rare finds, real risk.', time: 13, price: 0, activity: 'exploring', check: { attr: 'survival', diff: 55 }, hook: 'explore', limit: 1 },
      { id: 'puzzle', label: 'Open the sealed door', desc: 'Intelligence check for treasure.', time: 14, price: 0, activity: 'puzzle', check: { attr: 'intelligence', diff: 58 }, hook: 'explore', limit: 1 },
    ],
  },
  {
    id: 'info', name: 'Information center', desc: 'Maps, forecasts and gossip.', regions: { village: 3, city: 3, coast: 3, plains: 2, mountain: 1, start: 0 },
    actions: [
      { id: 'briefing', label: 'Route briefing', desc: 'Reveals obstacles on the next roads and one shortcut.', time: 5, price: 15, activity: 'researching', hook: 'info', limit: 3 },
      { id: 'study', label: 'Study the archives', desc: 'Guaranteed +8 intelligence.', time: 9, price: 15, activity: 'researching', train: 'intelligence', gain: 8, limit: 1 },
    ],
  },
  {
    id: 'jetty', name: 'Fishing jetty', desc: 'Clear water, patient fish, and a rod for anybody.', regions: { valley: 5, coast: 5, swamp: 2, jungle: 1 },
    actions: [
      { id: 'fish', label: 'Cast a line', desc: 'Survival check. Grilled fish for the road, and now and then something shiny.', time: 9, price: 0, activity: 'fishing', check: { attr: 'survival', diff: 40 }, hook: 'fish', limit: 2 },
      { id: 'gather', label: 'Gather from the river bank', desc: 'Always two useful things: fruit, water, bait, planks, rope or bandages.', time: 7, price: 0, activity: 'exploring', hook: 'gather', limit: 1 },
      { id: 'spring', label: 'Drink from the spring', desc: '+70 hydration, +6 energy. Free.', time: 3, price: 0, activity: 'resting', restore: { hydration: 70, energy: 6 } },
    ],
  },
];

export const BUILDINGS = Object.fromEntries(list.map((b) => [b.id, b])) as Record<BuildingId, BuildingDef>;
export const BUILDING_IDS = list.map((b) => b.id);
