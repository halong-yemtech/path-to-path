import type { Encounter } from '../journey';
import { CIRCUMSTANCE } from './circumstances';
import { DANGER } from './danger';
import { FOLLOW } from './follow';
import { FRIENDLY } from './friendly';
import { OLD_FRIENDS } from './friends';
import { HUMOROUS } from './humorous';
import { MOMENT } from './moments';
import { MYSTERY } from './mystery';
import { RIVAL } from './rival';
import { SPECIAL } from './special';
import { STORY } from './story';

/** Everything that can happen at the roadside. New encounters only need a line in one of the files next to this one. */
export const JOURNEY_LIST: Encounter[] = [...SPECIAL, ...FRIENDLY, ...HUMOROUS, ...DANGER, ...MYSTERY, ...RIVAL, ...STORY, ...FOLLOW, ...MOMENT, ...CIRCUMSTANCE];
export const JOURNEY: Record<string, Encounter> = Object.fromEntries([...JOURNEY_LIST, ...OLD_FRIENDS].map((e) => [e.id, e]));
