/** The form of `public/assets/audio/manifest.json`, the one place where sounds, volumes and triggers are set. */
import type { BuildingId } from '../../shared/data/buildings';
import type { VehicleId } from '../../shared/data/vehicles';
import type { RegionId, TerrainId } from '../../shared/data/terrain';
import type { ActivityId, WeatherId } from '../../shared/sim/types';
import type raw from '../../../public/assets/audio/manifest.json';

/** Every sound in the manifest. A sound that does not exist cannot be written in code. */
export type SoundId = keyof (typeof raw)['sounds'];
export const CHANNELS = ['ui', 'movement', 'voice', 'ambience', 'vehicles', 'combat', 'items', 'notifications', 'weather', 'multiplayer', 'observer', 'victory'] as const;
export type Channel = (typeof CHANNELS)[number];
/** The sliders of the settings menu. Each of them rules one or more channels. */
export type SliderId = 'ambience' | 'character' | 'vehicle' | 'combat' | 'interface' | 'notification' | 'weather';

export interface SoundDef {
  /** Below `assets/audio`. `{n}` stands for the number of the take. */
  file: string; takes: number; channel: Channel;
  /** What happens in the game when this can be heard. For people; the game does not read it. */
  event: string;
  volume: number;
  /** false: once. true: the whole file again and again. A number: a loop of so many seconds from the middle of the file. */
  loop: boolean | number;
  /** Random difference in pitch, 0.05 is up to five percent. */
  pitch: number;
  max: number; priority: 1 | 2 | 3 | 4;
  /** Metres after which nothing is left of it. 0: not in the world, always the same. */
  distance: number;
  /** Seconds before it may start again. */
  cooldown: number;
  /** Softened by "Reduce loud impacts". */
  impact?: boolean;
  /** Thinned out by "Reduce repetitive sounds". */
  often?: boolean;
  /** Words that appear on the screen together with a sound that warns. */
  caption?: string;
  /** Quietens the surroundings for so many seconds. */
  duck?: number;
}
/** A sound of a trigger. An id that ends in `-*` has a deep (a) and a high (b) voice. */
export type Cue = string | { id: string; /** Seconds later. */ after?: number; volume?: number; rate?: number; /** Seconds, for loops. */ for?: number };
export interface Rule {
  from: 'log' | 'feed'; kind: string; /** Regular expression. */ match: string; play: Cue[];
  /** own: only for the racer the camera is with. near: also from others within earshot. all: everybody hears it. player: only for the racer of this player. */
  hear: 'own' | 'near' | 'all' | 'player';
}
export type Every = [min: number, max: number];
export interface Scatter { id: string; every: Every; volume?: number; when?: 'day' | 'night' }
export interface Bed { loop: string; volume: number }
export interface Scape { day: Bed[]; night?: Bed[]; scatter: Scatter[]; echo?: number }
export interface Work { id: string; every: Every }
export interface Stage { below: number; breath: string; every: Every; volume: number; effort?: Every; heart?: { id: string; every: number; volume: number } }
export interface Drive {
  start: string; stop: string; idle?: string; run: string; /** Pitch of the loop at walking pace and at full speed. */ rate: [number, number]; gears: number; shift?: string; brake: string; boost?: string;
  volume: number; closed?: boolean; coast?: string; rough?: string; horn?: string;
}
export interface Manifest {
  mix: {
    channels: Record<Channel, number>; sliders: Record<SliderId, Channel[]>;
    /** Sounds at the same time: altogether, and at each priority. */
    voices: { total: number; priority: Record<'1' | '2' | '3' | '4', number> };
    /** How far the surroundings step back for a warning, and what remains of them while the whole map is open. */
    duck: number; overview: number; loops: number;
    /** Megabytes of unpacked sound that are kept ready. */
    memory: number;
    impact: number; hearing: number;
  };
  triggers: {
    voices: [voice: 'a' | 'b', rate: number][];
    rules: Rule[];
    regions: Record<RegionId, Scape>; places: Record<'cave' | 'river' | 'steps' | 'climb' | 'settlement', Scape>;
    weather: Record<WeatherId, { beds: (Bed & { from?: number })[]; scatter: Scatter[] }>;
    ground: Record<TerrainId, { walk: string; run: string; wet?: string; in?: Partial<Record<RegionId, string>> }>;
    obstacles: Record<string, { bed?: Bed; near?: Scatter[]; work?: Work; beat: Cue[]; fail: Cue[]; ground?: string }>;
    acts: Partial<Record<ActivityId, Work & { also?: Work }>>;
    buildings: Record<BuildingId, { enter: string; bed?: Bed; work: Work[]; done?: string }>;
    vehicles: Record<VehicleId, Drive>;
    faults: Record<string, { hit: string; then?: string; caption: string }>;
    hazards: Record<string, { loop?: string; start: string; caption: string }>;
    stages: Stage[]; needs: { thirst: number; hunger: number; every: Every };
    combat: Record<string, { act: Cue[] }>; notes: { match: string; play: Cue[] }[];
    encounters: Record<string, Cue[]>;
    finish: { /** The winner's scene, with everything in it. */ triumph: Cue[]; /** Second and third place. */ places: Cue[][]; rest: Cue[]; bell: Cue[]; record: Cue[]; far: Cue[] };
  };
  sounds: Record<string, SoundDef>;
}
