import type { TerrainId } from './terrain';

export type VehicleId =
  | 'bicycle' | 'racingbike' | 'mountainbike' | 'ebike' | 'scooter' | 'motorcycle'
  | 'sportscar' | 'car' | 'offroad' | 'truck' | 'skateboard' | 'quad';

export interface VehicleDef {
  id: VehicleId;
  name: string;
  kind: 'cycle' | 'motor' | 'board';
  skill: 'cycling' | 'driving' | 'agility';
  /** Metres per second. Standard running speed is 6. */
  maxSpeed: number;
  accel: number;
  durability: number;
  /** Seconds of travel at full speed; 0 when no fuel is needed. */
  fuel: number;
  energy: 'none' | 'fuel' | 'battery';
  /** Skill needed to handle it properly. */
  handling: number;
  /** Failure chance per 100 m in perfect condition. */
  breakdown: number;
  /** Tightest bend in metres at walking speed. It gets wider with speed, see `motion.ts`. */
  turn: number;
  /** Forward gears, 0 for none. Only shown: every vehicle changes gear by itself. */
  gears: number;
  seats: number;
  storage: number;
  price: number;
  terrain: Partial<Record<TerrainId, number>>;
}

const road = { asphalt: 1, cobble: 0.92 } as const;

export const VEHICLES: Record<VehicleId, VehicleDef> = {
  bicycle: { id: 'bicycle', name: 'Bicycle', kind: 'cycle', skill: 'cycling', maxSpeed: 9.6, accel: 2.4, durability: 70, fuel: 0, energy: 'none', handling: 25, breakdown: 0.0050, turn: 2.4, gears: 0, seats: 1, storage: 1, price: 55, terrain: { ...road, dirt: 0.85, grass: 0.7, forest: 0.62, sand: 0.4, rocky: 0.45, swamp: 0.35, snow: 0.35 } },
  racingbike: { id: 'racingbike', name: 'Racing bicycle', kind: 'cycle', skill: 'cycling', maxSpeed: 12.4, accel: 2.8, durability: 55, fuel: 0, energy: 'none', handling: 48, breakdown: 0.0087, turn: 3, gears: 0, seats: 1, storage: 0, price: 110, terrain: { ...road, dirt: 0.68, grass: 0.5, forest: 0.42, sand: 0.28, rocky: 0.3, swamp: 0.25, snow: 0.25 } },
  mountainbike: { id: 'mountainbike', name: 'Mountain bicycle', kind: 'cycle', skill: 'cycling', maxSpeed: 9.4, accel: 2.6, durability: 95, fuel: 0, energy: 'none', handling: 38, breakdown: 0.0037, turn: 2.3, gears: 0, seats: 1, storage: 1, price: 95, terrain: { ...road, dirt: 0.98, grass: 0.92, forest: 0.92, sand: 0.62, rocky: 0.85, swamp: 0.55, snow: 0.58 } },
  ebike: { id: 'ebike', name: 'Electric bicycle', kind: 'cycle', skill: 'cycling', maxSpeed: 11.6, accel: 3.2, durability: 70, fuel: 260, energy: 'battery', handling: 28, breakdown: 0.0074, turn: 2.5, gears: 0, seats: 1, storage: 1, price: 130, terrain: { ...road, dirt: 0.88, grass: 0.76, forest: 0.68, sand: 0.42, rocky: 0.5, swamp: 0.38, snow: 0.38 } },
  scooter: { id: 'scooter', name: 'Scooter', kind: 'motor', skill: 'driving', maxSpeed: 11.0, accel: 3.4, durability: 60, fuel: 230, energy: 'battery', handling: 22, breakdown: 0.0074, turn: 2.6, gears: 1, seats: 2, storage: 1, price: 100, terrain: { ...road, dirt: 0.8, grass: 0.62, forest: 0.5, sand: 0.32, rocky: 0.36, swamp: 0.28, snow: 0.3 } },
  motorcycle: { id: 'motorcycle', name: 'Motorcycle', kind: 'motor', skill: 'driving', maxSpeed: 17.5, accel: 5.0, durability: 75, fuel: 210, energy: 'fuel', handling: 58, breakdown: 0.0099, turn: 3.6, gears: 6, seats: 2, storage: 1, price: 170, terrain: { ...road, dirt: 0.84, grass: 0.66, forest: 0.56, sand: 0.45, rocky: 0.5, swamp: 0.35, snow: 0.35 } },
  sportscar: { id: 'sportscar', name: 'Sports car', kind: 'motor', skill: 'driving', maxSpeed: 23.5, accel: 6.0, durability: 65, fuel: 170, energy: 'fuel', handling: 76, breakdown: 0.0149, turn: 5, gears: 6, seats: 2, storage: 1, price: 290, terrain: { asphalt: 1, cobble: 0.8, dirt: 0.55, grass: 0.38, forest: 0.32, sand: 0.22, rocky: 0.24, swamp: 0.18, snow: 0.22 } },
  car: { id: 'car', name: 'Standard car', kind: 'motor', skill: 'driving', maxSpeed: 16.0, accel: 3.6, durability: 100, fuel: 240, energy: 'fuel', handling: 40, breakdown: 0.0087, turn: 5.2, gears: 5, seats: 4, storage: 4, price: 170, terrain: { ...road, dirt: 0.76, grass: 0.56, forest: 0.48, sand: 0.36, rocky: 0.38, swamp: 0.28, snow: 0.34 } },
  offroad: { id: 'offroad', name: 'Off-road vehicle', kind: 'motor', skill: 'driving', maxSpeed: 14.6, accel: 3.6, durability: 130, fuel: 230, energy: 'fuel', handling: 48, breakdown: 0.0068, turn: 5.6, gears: 5, seats: 4, storage: 5, price: 210, terrain: { ...road, dirt: 0.98, grass: 0.9, forest: 0.8, sand: 0.82, rocky: 0.8, swamp: 0.62, snow: 0.76 } },
  truck: { id: 'truck', name: 'Truck', kind: 'motor', skill: 'driving', maxSpeed: 12.6, accel: 2.2, durability: 170, fuel: 260, energy: 'fuel', handling: 54, breakdown: 0.0081, turn: 7.6, gears: 8, seats: 5, storage: 9, price: 150, terrain: { ...road, dirt: 0.85, grass: 0.66, forest: 0.52, sand: 0.46, rocky: 0.5, swamp: 0.32, snow: 0.5 } },
  skateboard: { id: 'skateboard', name: 'Skateboard', kind: 'board', skill: 'agility', maxSpeed: 8.8, accel: 2.8, durability: 50, fuel: 0, energy: 'none', handling: 45, breakdown: 0.0062, turn: 2, gears: 0, seats: 1, storage: 0, price: 35, terrain: { asphalt: 1, cobble: 0.75, dirt: 0.5 } },
  quad: { id: 'quad', name: 'Quad bike', kind: 'motor', skill: 'driving', maxSpeed: 13.4, accel: 4.2, durability: 95, fuel: 210, energy: 'fuel', handling: 36, breakdown: 0.0081, turn: 3.4, gears: 4, seats: 2, storage: 2, price: 160, terrain: { ...road, dirt: 0.98, grass: 0.94, forest: 0.82, sand: 0.86, rocky: 0.74, swamp: 0.58, snow: 0.72 } },
};

export const VEHICLE_IDS = Object.keys(VEHICLES) as VehicleId[];

export type FaultId = 'flat' | 'overheat' | 'nofuel' | 'nobattery' | 'mechanical' | 'chain' | 'terrain';
export const FAULTS: Record<FaultId, { name: string; diff: number; time: number }> = {
  flat: { name: 'Flat tire', diff: 38, time: 9 },
  overheat: { name: 'Engine overheating', diff: 46, time: 12 },
  nofuel: { name: 'Empty fuel tank', diff: 0, time: 4 },
  nobattery: { name: 'Battery depleted', diff: 0, time: 5 },
  mechanical: { name: 'Mechanical failure', diff: 58, time: 15 },
  chain: { name: 'Broken chain', diff: 34, time: 8 },
  terrain: { name: 'Terrain damage', diff: 50, time: 13 },
};
