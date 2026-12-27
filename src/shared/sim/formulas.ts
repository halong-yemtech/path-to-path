import type { Attr } from '../data/attributes';
import { ITEMS, type ItemTag } from '../data/items';
import { TERRAIN, type TerrainId } from '../data/terrain';
import { VEHICLES } from '../data/vehicles';
import { BASE_RUN } from '../map/generate';
import { clamp, lerp } from '../rng';
import type { Pace, Racer, Stack, VehicleInst, Weather, WeatherId } from './types';

/** Performance tiers from the design brief. */
export function energyMultiplier(e: number): number {
  if (e >= 80) return 1;
  if (e >= 60) return 0.9;
  if (e >= 40) return 0.75;
  if (e >= 20) return 0.55;
  if (e > 0) return 0.3;
  return 0;
}

export const PACE_SPEED = [0, 0.55, 1, 1.15, 1.45];
export const PACE_DRAIN = [0, 0.1, 1, 2.3, 4.8];

const lvlBoost = (s: Stack) => 1 + (s.lvl - 1) * 0.35;

/** Combined equipment effects. Rebuilt lazily because this is read many times per tick. */
function gearOf(r: Racer): NonNullable<Racer['gear']> {
  if (r.gear) return r.gear;
  const g: NonNullable<Racer['gear']> = new Map();
  const take = (s: Stack) => {
    for (const p of ITEMS[s.item].passive ?? []) {
      const e = g.get(p.key) ?? { add: 0, mul: 1 };
      e.add += p.value * lvlBoost(s);
      e.mul *= p.value > 1 ? 1 + (p.value - 1) * lvlBoost(s) : p.value;
      g.set(p.key, e);
    }
  };
  for (const k in r.equip) { const s = r.equip[k as keyof typeof r.equip]; if (s) take(s); }
  const seen = new Set<string>();
  for (const s of r.inv) if (ITEMS[s.item].kind === 'tool' && !seen.has(s.item)) { seen.add(s.item); take(s); }
  r.gear = g;
  return g;
}

/** Sum of additive modifiers from buffs and equipment. */
export function addOf(r: Racer, key: string): number {
  let v = 0;
  for (const m of r.mods) if (m.key === key) v += m.value;
  return v + (gearOf(r).get(key)?.add ?? 0);
}
/** Product of multiplicative buffs only. */
export function mulOf(r: Racer, key: string): number {
  let v = 1;
  for (const m of r.mods) if (m.key === key) v *= m.value;
  return v;
}
/** Product of multiplicative equipment effects only. */
export const gearMul = (r: Racer, key: string): number => gearOf(r).get(key)?.mul ?? 1;
export const hasFlag = (r: Racer, key: string) => r.mods.some((m) => m.key === key);
export const hasPassive = (r: Racer, key: string): boolean => gearOf(r).has(key);

/** Effective attribute after temporary modifiers and equipment. */
export function attrOf(r: Racer, a: Attr): number {
  return clamp(r.base[a] + addOf(r, `attr:${a}`), 1, 100);
}

export function itemBonus(r: Racer, tag: ItemTag | undefined): { bonus: number; item: string | null } {
  if (!tag) return { bonus: 0, item: null };
  let bonus = 0;
  let item: string | null = null;
  const see = (s: Stack) => {
    const d = ITEMS[s.item];
    if (!d.tags?.includes(tag)) return;
    const b = (d.bonus ?? 0) * lvlBoost(s);
    if (b > bonus) { bonus = b; item = s.item; }
  };
  r.inv.forEach(see);
  for (const k in r.equip) { const s = r.equip[k as keyof typeof r.equip]; if (s) see(s); }
  return { bonus, item };
}
export const hasTag = (r: Racer, tag: ItemTag) => r.inv.some((s) => ITEMS[s.item].tags?.includes(tag)) || Object.values(r.equip).some((s) => s && ITEMS[s.item].tags?.includes(tag));

export function packWeight(r: Racer): number {
  let w = 0;
  for (const s of r.inv) w += ITEMS[s.item].weight * s.qty;
  for (const k in r.equip) { const s = r.equip[k as keyof typeof r.equip]; if (s) w += ITEMS[s.item].weight; }
  return w;
}
export const carryLimit = (r: Racer) => 6 + attrOf(r, 'strength') * 0.09 + addOf(r, 'carry') + r.j.packs * 2;
export function weightMultiplier(r: Racer): number {
  if (hasFlag(r, 'noWeight')) return 1;
  const over = packWeight(r) - carryLimit(r);
  return over <= 0 ? 1 : clamp(1 - over * 0.035, 0.6, 1);
}
export function slotCount(r: Racer): number {
  const back = r.equip.back ? ITEMS[r.equip.back.item].slots ?? 0 : 0;
  return 6 + back + r.j.packs;
}

// --- Weather ------------------------------------------------------------------
export const WEATHER: Record<WeatherId, { name: string; run: number; drive: number; water: number; penalty: number; key: string | null; thirst: number }> = {
  clear: { name: 'Clear', run: 1, drive: 1, water: 1, penalty: 0, key: null, thirst: 1 },
  cloudy: { name: 'Cloudy', run: 1, drive: 1, water: 1, penalty: 0, key: null, thirst: 0.9 },
  rain: { name: 'Rain', run: 0.94, drive: 0.88, water: 0.94, penalty: 5, key: 'weather:rain', thirst: 0.7 },
  storm: { name: 'Thunderstorm', run: 0.88, drive: 0.78, water: 0.84, penalty: 9, key: 'weather:rain', thirst: 0.7 },
  snow: { name: 'Snowstorm', run: 0.86, drive: 0.72, water: 0.86, penalty: 9, key: 'weather:snow', thirst: 0.9 },
  sand: { name: 'Sandstorm', run: 0.87, drive: 0.8, water: 0.96, penalty: 9, key: 'weather:sand', thirst: 1.5 },
  heat: { name: 'Extreme heat', run: 0.92, drive: 0.97, water: 1.03, penalty: 6, key: 'weather:heat', thirst: 2.1 },
  wind: { name: 'Strong wind', run: 0.94, drive: 0.94, water: 0.92, penalty: 5, key: 'weather:wind', thirst: 1 },
  fog: { name: 'Dense fog', run: 0.95, drive: 0.82, water: 0.97, penalty: 6, key: null, thirst: 1 },
};
const resist = (r: Racer, key: string | null) => (key ? gearMul(r, key) : 1);

/** Race clock to time of day. The race starts at 08:00 and a full day passes in 40 minutes. */
export const DAY_LENGTH = 2400;
export function dayTime(t: number): number { return (8 / 24 + Math.max(0, t) / DAY_LENGTH) % 1; }
/** 0 in daylight, 1 at deep night. */
export function darkness(t: number): number {
  const h = dayTime(t) * 24;
  if (h >= 7 && h <= 18) return 0;
  if (h > 18 && h < 20.5) return (h - 18) / 2.5;
  if (h > 4.5 && h < 7) return 1 - (h - 4.5) / 2.5;
  return 1;
}

// --- Movement -----------------------------------------------------------------
export interface SpeedParts {
  mode: 'run' | 'cycle' | 'drive' | 'board' | 'swim' | 'climb' | 'steps';
  base: number; skill: number; vehicle: number; terrain: number; energy: number; weather: number; equipment: number; ability: number;
  pace: number; condition: number; total: number;
}

export interface SpeedInput {
  terrain: TerrainId;
  weather: Weather;
  time: number;
  pace: Pace;
  vehicle: VehicleInst | null;
  allyNear?: boolean;
  /** Use a fixed energy value when planning ahead. */
  energy?: number;
}

/** Ceiling for all temporary running boosts together. */
export const MAX_BOOST = 2.2;
export const skillMul = (v: number) => 0.84 + v * 0.0032;

/**
 * Actual speed = base × skill × vehicle × terrain × energy × weather × equipment × ability,
 * then scaled by the chosen movement strategy and general condition.
 */
export function speedParts(r: Racer, q: SpeedInput): SpeedParts {
  const T = TERRAIN[q.terrain];
  const W = WEATHER[q.weather.id];
  const energy = energyMultiplier(q.energy ?? r.energy);
  const all = mulOf(r, 'mul:all');
  const gearAll = gearMul(r, 'mul:all');
  const dark = darkness(q.time) * (hasPassive(r, 'night') ? 0 : 1);
  const soften = (m: number, key: string | null) => 1 - (1 - m) * q.weather.intensity * resist(r, key);
  let condition = (0.95 + r.morale / 1000) * (1 - Math.max(0, r.fatigue - 40) * 0.0028);
  if (r.hunger < 15) condition *= 0.94;
  if (r.hydration < 15) condition *= 0.92;

  const v = q.vehicle && T.vehicles ? q.vehicle : null;
  if (v) {
    const d = VEHICLES[v.type];
    const cyc = d.kind === 'cycle';
    const mode = cyc ? 'cycle' : d.kind === 'board' ? 'board' : 'drive';
    const key = cyc ? 'mul:cycle' : d.kind === 'board' ? 'mul:run' : 'mul:drive';
    const skill = clamp(0.82 + (attrOf(r, d.skill) - d.handling) * 0.008, 0.34, 1.14);
    let terrain = d.terrain[q.terrain] ?? 0;
    if (v.tires && terrain > 0 && terrain < 1) terrain = Math.min(1, terrain * 1.25);
    // Legs power bicycles; engines do not care how tired the driver is, but slow reactions still cost a little.
    const en = cyc ? (d.energy === 'battery' ? lerp(1, energy, 0.5) : energy) : d.kind === 'board' ? energy : lerp(1, energy, 0.3);
    const pace = cyc || d.kind === 'board' ? [0, 0.6, 1, 1.1, 1.22][q.pace] : [0, 0.6, 1, 1.06, 1.1][q.pace];
    let vehicle = v.tune * (0.7 + 0.3 * clamp(v.dur / v.maxDur, 0, 1));
    if (v.fault === 'flat' || v.fault === 'terrain') vehicle *= 0.35;
    else if (v.fault) vehicle = 0;
    if (v.passengers.length) vehicle *= 1 - 0.03 * v.passengers.length;
    const weather = soften(W.drive, W.key) * (1 - dark * 0.12);
    const equipment = gearAll * (cyc ? weightMultiplier(r) : 1);
    const ability = mulOf(r, key) * all;
    const cond = cyc || d.kind === 'board' ? condition : lerp(1, condition, 0.4);
    const total = d.maxSpeed * skill * vehicle * terrain * en * weather * equipment * ability * pace * cond;
    return { mode, base: d.maxSpeed, skill, vehicle, terrain, energy: en, weather, equipment, ability, pace, condition: cond, total };
  }

  if (T.mode === 'swim') {
    const skill = 0.55 + attrOf(r, 'swimming') / 111;
    const weather = soften(W.water, W.key);
    const equipment = gearMul(r, 'mul:swim') * gearAll * weightMultiplier(r);
    const ability = mulOf(r, 'mul:swim') * all * (q.allyNear ? 1.08 : 1);
    const pace = [0, 0.7, 1, 1.12, 1.3][q.pace];
    const total = 1.7 * skill * energy * weather * equipment * ability * pace * condition;
    return { mode: 'swim', base: 1.7, skill, vehicle: 1, terrain: 1, energy, weather, equipment, ability, pace, condition, total };
  }
  if (T.mode === 'climb') {
    const skill = 0.52 + (attrOf(r, 'climbing') * 0.8 + attrOf(r, 'strength') * 0.2) / 107;
    const weather = soften(W.run, W.key) * (1 - dark * 0.08);
    const equipment = gearMul(r, 'mul:climb') * gearAll * weightMultiplier(r);
    const ability = mulOf(r, 'mul:climb') * all * (q.allyNear ? 1.1 : 1);
    const pace = [0, 0.7, 1, 1.1, 1.26][q.pace];
    const total = 2.1 * skill * energy * weather * equipment * ability * pace * condition;
    return { mode: 'climb', base: 2.1, skill, vehicle: 1, terrain: 1, energy, weather, equipment, ability, pace, condition, total };
  }
  if (T.mode === 'steps') {
    const mix = attrOf(r, 'stamina') * 0.3 + attrOf(r, 'speed') * 0.25 + attrOf(r, 'strength') * 0.18 + attrOf(r, 'agility') * 0.17 + attrOf(r, 'intelligence') * 0.1;
    const skill = 0.5 + mix / 100;
    const weather = soften(W.run, W.key);
    const equipment = gearMul(r, 'mul:steps') * gearAll * weightMultiplier(r);
    const ability = mulOf(r, 'mul:steps') * all * lerp(1, mulOf(r, 'mul:run'), 0.4);
    const pace = PACE_SPEED[q.pace];
    const total = 2.3 * skill * energy * weather * equipment * ability * pace * condition;
    return { mode: 'steps', base: 2.3, skill, vehicle: 1, terrain: 1, energy, weather, equipment, ability, pace, condition, total };
  }
  // On foot. Rough ground rewards agility and survival as well as raw speed.
  const rough = (attrOf(r, 'agility') + attrOf(r, 'survival')) / 2;
  const skill = skillMul(lerp(attrOf(r, 'speed'), rough, T.rough * 0.8));
  const weather = soften(W.run, W.key) * (1 - dark * 0.07);
  const equipment = gearMul(r, 'mul:run') * gearAll * weightMultiplier(r);
  // However many boosts are at work, legs have their limits.
  const ability = Math.min(MAX_BOOST, mulOf(r, 'mul:run') * all);
  const pace = PACE_SPEED[q.pace];
  // The right shoes take the edge off bad ground.
  const ground = 1 - (1 - T.mul) * gearMul(r, 'rough') * (q.terrain === 'swamp' || ((q.weather.id === 'rain' || q.weather.id === 'storm') && T.rough > 0) ? gearMul(r, 'mud') : 1);
  const total = BASE_RUN * skill * ground * energy * weather * equipment * ability * pace * condition;
  return { mode: 'run', base: BASE_RUN, skill, vehicle: 1, terrain: ground, energy, weather, equipment, ability, pace, condition, total };
}

// --- Challenges ---------------------------------------------------------------

/** Strongest + 0.7 × second + 0.5 × third + 0.3 × every additional participant. */
export function combinedAbility(values: number[]): number {
  const v = [...values].sort((a, b) => b - a);
  return v.reduce((s, x, i) => s + x * (i === 0 ? 1 : i === 1 ? 0.7 : i === 2 ? 0.5 : 0.3), 0);
}

export interface ChanceParts { attr: number; diff: number; core: number; equipment: number; cooperation: number; ability: number; fatigue: number; weather: number; chance: number }

export function weatherPenalty(r: Racer, w: Weather): number {
  const W = WEATHER[w.id];
  return W.penalty * w.intensity * resist(r, W.key);
}

/** Success chance = 50 + (attribute − difficulty) × 0.7 + bonuses − penalties, kept within 5–95%. */
export function successChance(r: Racer, a: Attr, diff: number, weather: Weather, opt: { tag?: ItemTag; helpers?: Racer[]; outdoors?: boolean } = {}): ChanceParts {
  const own = attrOf(r, a);
  const core = 50 + (own - diff) * 0.7;
  const equipment = Math.max(itemBonus(r, opt.tag).bonus, ...(opt.helpers ?? []).map((h) => itemBonus(h, opt.tag).bonus * 0.7));
  const cooperation = opt.helpers?.length ? (combinedAbility([own, ...opt.helpers.map((h) => attrOf(h, a))]) - own) * 0.7 : 0;
  const ability = addOf(r, 'check') + addOf(r, `check:${a}`);
  const fatigue = r.fatigue * 0.12 + (r.energy < 25 ? 6 : 0);
  const w = opt.outdoors === false ? 0 : weatherPenalty(r, weather);
  const chance = clamp(core + equipment + cooperation + ability - fatigue - w, 5, 95);
  return { attr: own, diff, core, equipment, cooperation, ability, fatigue, weather: w, chance };
}

/** Combat power × 0.45 + strength × 0.20 + agility × 0.15 + intelligence × 0.10 + stamina × 0.10 + bonuses − fatigue. */
export function combatScore(r: Racer): number {
  return Math.max(5,
    attrOf(r, 'combat') * 0.45 + attrOf(r, 'strength') * 0.2 + attrOf(r, 'agility') * 0.15 + attrOf(r, 'intelligence') * 0.1 + attrOf(r, 'stamina') * 0.1
    + addOf(r, 'combat') - r.fatigue * 0.12 - (r.energy < 25 ? 8 : 0));
}
