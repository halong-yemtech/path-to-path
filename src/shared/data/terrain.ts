export type TerrainId =
  | 'asphalt' | 'cobble' | 'dirt' | 'grass' | 'forest' | 'dense' | 'sand' | 'rocky'
  | 'swamp' | 'snow' | 'cave' | 'climb' | 'river' | 'steps';

export type MoveMode = 'run' | 'climb' | 'swim' | 'steps';

export interface TerrainDef {
  name: string;
  mode: MoveMode;
  /** Speed multiplier on foot. */
  mul: number;
  /** 0 = pure running speed matters, 1 = agility and survival matter instead. */
  rough: number;
  /** Energy drain multiplier. */
  drain: number;
  /** When false every vehicle must be left behind. */
  vehicles: boolean;
  /** Half width of the walkable corridor in metres. */
  half: number;
  /** How well feet and tyres hold, 0 to 1. Little grip means later starts, longer stops and drifting. */
  grip: number;
}

export const TERRAIN: Record<TerrainId, TerrainDef> = {
  asphalt: { name: 'Asphalt road', mode: 'run', mul: 1.0, rough: 0, drain: 1.0, vehicles: true, half: 6, grip: 1 },
  cobble: { name: 'Cobbled street', mode: 'run', mul: 0.98, rough: 0, drain: 1.0, vehicles: true, half: 5.5, grip: 0.92 },
  dirt: { name: 'Dirt road', mode: 'run', mul: 0.95, rough: 0.15, drain: 1.05, vehicles: true, half: 5, grip: 0.78 },
  grass: { name: 'Meadow track', mode: 'run', mul: 0.9, rough: 0.25, drain: 1.1, vehicles: true, half: 5, grip: 0.72 },
  forest: { name: 'Forest trail', mode: 'run', mul: 0.87, rough: 0.45, drain: 1.12, vehicles: true, half: 4.5, grip: 0.7 },
  dense: { name: 'Dense wilderness', mode: 'run', mul: 0.74, rough: 0.7, drain: 1.25, vehicles: false, half: 4, grip: 0.62 },
  sand: { name: 'Deep sand', mode: 'run', mul: 0.8, rough: 0.35, drain: 1.25, vehicles: true, half: 5, grip: 0.42 },
  rocky: { name: 'Rocky path', mode: 'run', mul: 0.83, rough: 0.55, drain: 1.15, vehicles: true, half: 4.5, grip: 0.66 },
  swamp: { name: 'Swamp boardwalk', mode: 'run', mul: 0.72, rough: 0.6, drain: 1.3, vehicles: true, half: 4, grip: 0.35 },
  snow: { name: 'Snowfield', mode: 'run', mul: 0.78, rough: 0.45, drain: 1.25, vehicles: true, half: 4.5, grip: 0.22 },
  cave: { name: 'Narrow cave', mode: 'run', mul: 0.82, rough: 0.6, drain: 1.05, vehicles: false, half: 3.5, grip: 0.75 },
  climb: { name: 'Mountain climb', mode: 'climb', mul: 1.0, rough: 1, drain: 1.5, vehicles: false, half: 4, grip: 1 },
  river: { name: 'Deep river', mode: 'swim', mul: 1.0, rough: 1, drain: 1.4, vehicles: false, half: 7, grip: 0.5 },
  steps: { name: 'The 999 steps', mode: 'steps', mul: 1.0, rough: 0.3, drain: 1.35, vehicles: false, half: 5, grip: 0.92 },
};

export type RegionId =
  | 'start' | 'forest' | 'highway' | 'village' | 'canyon' | 'valley' | 'mountain' | 'snow'
  | 'plains' | 'swamp' | 'desert' | 'city' | 'coast' | 'farmland' | 'jungle';

export interface RegionDef {
  name: string;
  terrains: Partial<Record<TerrainId, number>>;
  /** Ground colours used by both the world renderer and the maps. */
  ground: [string, string];
  risk: number;
  reward: number;
  names: string[];
}

export const REGIONS: Record<RegionId, RegionDef> = {
  start: { name: 'Port Dawn', terrains: { asphalt: 1 }, ground: ['#8fbf5c', '#7fb052'], risk: 1, reward: 1, names: ['Port Dawn'] },
  forest: {
    name: 'Wild Forest', terrains: { forest: 5, dense: 2, dirt: 2 }, ground: ['#579c49', '#46863f'], risk: 3, reward: 3,
    names: ['Thornwick Hollow', 'Mossgate', 'Owl Clearing', 'Fernfall', 'Hollow Oak', 'Badger Rise', 'Greywood Camp', 'Lantern Glade', 'Rootbridge', 'Whisper Pines', 'Stag Crossing', 'Bramble End'],
  },
  highway: {
    name: 'Abandoned Highway', terrains: { asphalt: 8, dirt: 1 }, ground: ['#b9b064', '#a69c52'], risk: 2, reward: 2,
    names: ['Mile Nine', 'Rust Junction', 'Old Toll Plaza', 'Flyover East', 'Gasworks Bend', 'Signal Forty', 'The Interchange', 'Dustline Stop', 'Cracked Mile', 'Overpass Camp'],
  },
  village: {
    name: 'Merchant Village', terrains: { cobble: 5, dirt: 3 }, ground: ['#9acb60', '#89ba54'], risk: 1, reward: 2,
    names: ['Marlow Market', 'Copperpot', 'Penny Cross', 'Bellwater', 'Tinker Row', 'Saffron Square', 'Millbrook', 'Weaver Green', 'Honeyford', 'Lampwick'],
  },
  canyon: {
    name: 'Bandit Canyon', terrains: { rocky: 5, sand: 3, dirt: 2 }, ground: ['#dc9a5f', '#cb874d'], risk: 5, reward: 5,
    names: ['Redtooth Gap', "Cutter's Ledge", 'Echo Gulch', 'Vulture Shelf', 'Broken Spur', "Smuggler's Notch", 'Scorpion Bend', 'The Narrows', 'Dead Lantern', 'Gallows Rock'],
  },
  valley: {
    name: 'Riverside Valley', terrains: { grass: 4, dirt: 3, swamp: 1 }, ground: ['#82ca6a', '#6eb95c'], risk: 2, reward: 3,
    names: ['Heron Landing', 'Willow Bank', 'Otter Ford', 'Silverrun', 'Reedmere', 'Trout Pool', 'Ferry Rest', 'Three Weirs', 'Kingfisher Bend', 'Low Meadow'],
  },
  mountain: {
    name: 'Highlands', terrains: { rocky: 5, dirt: 1 }, ground: ['#a9a591', '#949382'], risk: 4, reward: 3,
    names: ['Eagle Shelf', 'Stonebeck', 'Goat Terrace', 'Windscar', 'Ironledge', 'Cairn Pass', 'Ravenfoot', 'High Bothy', 'Slate Saddle'],
  },
  snow: {
    name: 'Frostcrown', terrains: { snow: 5, rocky: 1 }, ground: ['#eaf1f4', '#d3e1e8'], risk: 4, reward: 4,
    names: ['Whitecap Hut', 'Frostcrown', 'Icefall Camp', 'Pale Shoulder', 'Snowbell', 'Drift Station'],
  },
  plains: {
    name: 'Golden Plains', terrains: { dirt: 4, grass: 4, asphalt: 1 }, ground: ['#b9c25c', '#a6b04e'], risk: 2, reward: 2,
    names: ['Larkfield', 'Windmill Rise', 'Hay Cross', 'Sunrow', 'Barley Gate', 'Long Acre', 'Kestrel Down', 'Amber Stead', 'Poppy Fold'],
  },
  swamp: {
    name: 'Mirefen', terrains: { swamp: 5, dirt: 1 }, ground: ['#7f9a5a', '#6a864c'], risk: 4, reward: 4,
    names: ['Mirefen', 'Bogwater', 'Lilypad Stakes', 'Croaker Dock', 'Stiltmoor', 'Gloam Hut'],
  },
  desert: {
    name: 'Amber Dunes', terrains: { sand: 5, rocky: 2, asphalt: 1 }, ground: ['#e6c57c', '#d9b266'], risk: 3, reward: 4,
    names: ['Saltwell', 'Mirage Post', 'Dune Gate', 'Caravan Rest', 'Bleached Arch', 'Sunken Bazaar', 'Oasis Nine'],
  },
  city: {
    name: 'Valdoria City', terrains: { asphalt: 6, cobble: 3 }, ground: ['#ddd2bd', '#cfc2aa'], risk: 1, reward: 3,
    names: ['Valdoria City', 'Harbour Ward', 'Clocktower', 'Foundry Quarter', 'Garden Terrace', 'Grand Arcade', 'Tramway End'],
  },
  coast: {
    name: 'Golden Coast', terrains: { sand: 2, grass: 3, dirt: 3 }, ground: ['#a9cc77', '#dcc98b'], risk: 2, reward: 2,
    names: ['Gull Point', 'Driftwood Cove', 'Tidewatch', 'Saltgrass', 'Anchor Rest', 'Beacon Road', 'Shellhaven', 'Foghorn Bay'],
  },
  farmland: {
    name: 'Orchard Country', terrains: { dirt: 5, grass: 3 }, ground: ['#a5c55a', '#c9b95c'], risk: 1, reward: 2,
    names: ['Applegarth', 'Turnip Lane', 'Old Dairy', 'Scarecrow Corner', 'Plum Hollow', 'Oxcart Yard', 'Hen Common'],
  },
  jungle: {
    name: 'Emerald Tangle', terrains: { dense: 3, forest: 4, swamp: 1 }, ground: ['#3f9455', '#2f7d46'], risk: 4, reward: 4,
    names: ['Vinefall', 'Parrot Steps', 'Idol Clearing', 'Canopy Rest', 'Jaguar Track', 'Lost Terrace'],
  },
};
