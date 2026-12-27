import { POSE_FRAMES, type Pose } from '../art/character';

/** How somebody on foot moves at a speed. Pictures and footsteps both use this, so they stay together. */
export const gaitOf = (speed: number, act: string): Pose => (speed < 0.25 ? 'idle' : speed < 2.3 ? 'walk' : speed > 5.4 || act === 'sprinting' ? 'sprint' : 'run');
/** Pictures per second. Feet touch the ground where the ground is: the rhythm follows the distance covered. */
export const cadenceOf = (pose: Pose, speed: number): number => (pose === 'walk' ? 2 + speed * 5 : pose === 'run' ? 6 + speed * 2.6 : pose === 'sprint' ? 8 + speed * 1.9 : pose === 'stairs' ? 4 + speed * 4 : pose === 'swim' ? 3.5 + Math.min(4, speed * 3.2) : pose === 'climb' ? Math.min(7, 0.6 + speed * 8) : pose === 'ride' || pose === 'skate' ? 1 + speed * 1.5 : pose === 'fight' ? 11 : pose === 'work' ? 9 : pose === 'cheer' ? 12 : pose === 'hurt' ? 8 : 4.4);
/** Half cycles since the beginning. A foot, a hand or an arm comes down each time this number grows by one. */
export const beatOf = (pose: Pose, frame: number): number => Math.floor(frame / (POSE_FRAMES[pose] / 2));
