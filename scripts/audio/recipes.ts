/** All recipes, sorted into the folders of `public/assets/audio`. */
import { abilities } from './abilities';
import { characters } from './characters';
import { combat } from './combat';
import { environment } from './environment';
import { events } from './events';
import { footsteps } from './footsteps';
import { interactions } from './interactions';
import { items } from './items';
import type { Folder } from './parts';
import { ui } from './ui';
import { vehicles } from './vehicles';
import { victory } from './victory';
import { weather } from './weather';

export const RECIPES: Record<string, Folder> = { ui, characters, footsteps, environment, vehicles, combat, items, abilities, weather, interactions, events, victory };
/** `footsteps/mud-3.mp3` for the third take of a sound, `victory/golden-bell.mp3` when there is only one. */
export const fileOf = (folder: string, id: string, take: number, n: number): string => `${folder}/${id}${n > 1 ? `-${take + 1}` : ''}.mp3`;

/** Sounds, for example 'vehicles/horn', whose files are recordings by now. `npm run audio` leaves those files alone. */
export const RECORDED: string[] = [];
