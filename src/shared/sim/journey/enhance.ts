import type { Effect } from '../../data/characters';
import type { RaceSim } from '../race';
import type { Racer } from '../types';

/** Enhanced abilities. Everything adds up to a fixed ceiling, so no collection of items makes an ability endless. */
export const MAX_POWER = 1.75, MAX_LENGTH = 2;

export interface AmpNow { power: number; length: number; cooldown: number; evolved: boolean }
export function ampOf(sim: RaceSim, r: Racer): AmpNow {
  const a = r.j.amp, evolved = a.evolved > sim.t;
  return {
    power: Math.min(MAX_POWER, 1 + (a.boost ? 0.3 : 0) + (evolved ? 0.5 : 0) + (a.awake ? 0.25 : 0)),
    length: Math.min(MAX_LENGTH, (a.long ? 1.5 : 1) * (evolved ? 1.25 : 1)),
    cooldown: (a.awake ? 0.85 : 1) * (a.quick ? 0.8 : 1), evolved,
  };
}
/** Strengthen one effect, whatever kind of number it uses. */
export function amplify(e: Effect, m: AmpNow): Effect {
  const mul = e.key.startsWith('mul') || e.key === 'price' || e.key === 'drain';
  const value = mul ? (e.value >= 1 ? 1 + (e.value - 1) * m.power : Math.max(0.3, 1 - (1 - e.value) * m.power)) : e.key.startsWith('attr:') || e.key.startsWith('check') || e.key === 'combat' || e.key === 'luck' ? e.value * m.power : e.value;
  return { key: e.key, value, dur: e.dur * m.length };
}
/** After an ability was used: single-use enhancements are spent, and a doubled ability is ready once more. */
export function spendAmp(sim: RaceSim, r: Racer, cooldown: number): boolean {
  const a = r.j.amp;
  const second = a.again;
  a.boost = false; a.long = false; a.again = false;
  if (a.twice && !second) { a.twice = false; a.again = true; r.abilityAt = sim.t + 0.5; sim.log(r, 'event', 'The ability can be used once more'); return false; }
  r.abilityAt = sim.t + cooldown;
  return true;
}
