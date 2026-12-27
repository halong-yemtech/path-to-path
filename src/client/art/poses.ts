import type { Pose } from './character';

/** Which movement shows an activity, in the world and on the racer cards. */
export const POSE_OF: Record<string, Pose> = {
  running: 'run', walking: 'walk', sprinting: 'sprint', stairs: 'stairs', crossing: 'walk', cycling: 'ride', driving: 'ride', riding: 'ride', swimming: 'swim', climbing: 'climb', fighting: 'fight',
  resting: 'rest', sleeping: 'rest', recovering: 'rest', staggered: 'hurt', healing: 'rest', eating: 'rest', sheltering: 'rest', finished: 'cheer', ready: 'set', choosing: 'think', shopping: 'think', negotiating: 'think',
  training: 'work', repairing: 'work', puzzle: 'think', clearing: 'work', exploring: 'think', researching: 'think', helping: 'work', fishing: 'fish', jumping: 'sprint', talking: 'think', dancing: 'cheer', searching: 'work',
};
/** Pictures per second of every movement at its usual pace. */
export const POSE_RATE: Record<Pose, number> = { walk: 11, run: 17, sprint: 21, stairs: 11, idle: 6, set: 4, think: 5, swim: 9, climb: 8, ride: 10, sit: 2, skate: 7, fight: 10, work: 9, rest: 4, cheer: 10, hurt: 5, fish: 5 };
