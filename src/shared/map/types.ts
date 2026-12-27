import type { BuildingId } from '../data/buildings';
import type { RegionId, TerrainId } from '../data/terrain';
import type { VehicleId } from '../data/vehicles';

export interface MapBuilding { id: number; type: BuildingId; x: number; y: number }

export interface MapNode {
  id: number;
  name: string;
  layer: number;
  x: number;
  y: number;
  region: RegionId;
  /** Normalised course progress 0..1, equal for every node in the same layer. */
  progress: number;
  /** Checkpoint number shared by the whole layer, 0 when the layer is not a checkpoint. */
  checkpoint: number;
  kind: 'start' | 'junction' | 'place' | 'explore' | 'summit' | 'bank' | 'gate' | 'finish';
  buildings: MapBuilding[];
  out: number[];
  in: number[];
  /** Shortest remaining distance to the finish in metres, ignoring hidden shortcuts. */
  toFinish: number;
  /** Nominal remaining seconds for an average runner. */
  etaFinish: number;
}

export interface MapEdge {
  id: number;
  from: number;
  to: number;
  name: string;
  region: RegionId;
  terrain: TerrainId;
  /** Flattened polyline x0,y0,x1,y1... */
  pts: number[];
  /** Cumulative length at each point. */
  cum: number[];
  length: number;
  half: number;
  risk: number;
  reward: number;
  hidden: boolean;
  crossing: 'mountain' | 'river' | null;
  route: 'A' | 'B' | 'C' | 'D' | 'E' | null;
  /** The road from the starting line. It is as wide there as everywhere else, so that fifteen racers fit side by side. */
  open?: true;
}

export interface SpawnObstacle { edge: number; s: number; type: string; diff: number }
export interface SpawnPickup { edge: number; s: number; lat: number; item: string }
export interface SpawnVehicle { node: number; edge: number; s: number; type: VehicleId; condition: number; broken: boolean }

export interface GameMap {
  seed: number;
  width: number;
  height: number;
  nodes: MapNode[];
  edges: MapEdge[];
  start: number;
  finish: number;
  checkpoints: number;
  checkpointNames: string[];
  layers: number[][];
  obstacles: SpawnObstacle[];
  pickups: SpawnPickup[];
  vehicles: SpawnVehicle[];
  /** Rivers as polylines with widths, drawn by the renderer. */
  rivers: { pts: number[]; width: number }[];
  /** Island outline polygon. */
  coast: number[];
}
