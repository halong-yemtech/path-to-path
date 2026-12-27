import type { Ease } from '../shared/sim/journey/state';
import type { SoundSettings } from './audio/engine';
import type { Action } from './keys';

export interface Settings {
  name: string; character: number; zoom: number; effects: 'full' | 'reduced'; names: boolean; bars: boolean; uiScale: number; /** Whether the first start screen has been read. */ seenHelp: boolean; signs: boolean;
  /** Hints that are no longer needed, because the player has done what they say. */
  learned: string[];
  /** Follow the road without input. Off means that the racer only moves while a direction is held. */
  autoRun: boolean;
  /** Up means along the road, or up on the screen. */
  steer: 'road' | 'screen';
  /** How skill challenges are played. */
  ease: Ease;
  /** Keys that differ from the usual ones. */
  keys: Partial<Record<Action, string[]>>;
  sound: SoundSettings;
  /** Best time to the lighthouse in seconds, and best place. Zero until there is one. */
  best: { time: number; place: number };
}
const KEY = 'great-wild-race.settings';
/** Everything at the same height: the sounds themselves are already balanced against each other. */
export const SOUND: SoundSettings = { master: 0.8, muted: false, sliders: { ambience: 0.8, character: 0.8, vehicle: 0.8, combat: 0.8, interface: 0.8, notification: 0.8, weather: 0.8 }, spatial: true, calm: false, heartbeat: true, soft: false, background: false, captions: true };
const DEFAULTS: Settings = { name: '', character: 0, zoom: 1, effects: 'full', names: true, bars: true, uiScale: 1, seenHelp: false, signs: true, learned: [], autoRun: true, steer: 'road', ease: 'action', keys: {}, sound: SOUND, best: { time: 0, place: 0 } };

/** Settings as they were stored, completed with whatever has been added since. Older versions had one volume for everything. */
export function restore(json: string | null): Settings {
  let q: Partial<Settings> & { volume?: number; muted?: boolean } = {};
  try { q = (JSON.parse(json ?? '{}') as typeof q | null) ?? {}; } catch { /* unreadable: start afresh */ }
  const { volume, muted, ...rest } = q, old: Partial<SoundSettings> = { ...(volume !== undefined && volume !== 0.5 ? { master: volume } : {}), ...(muted !== undefined ? { muted } : {}) }, s: Partial<SoundSettings> = q.sound ?? old;
  return { ...DEFAULTS, ...rest, sound: { ...SOUND, ...s, sliders: { ...SOUND.sliders, ...s.sliders } }, best: { ...DEFAULTS.best, ...q.best } };
}
function load(): Settings { try { return restore(localStorage.getItem(KEY)); } catch { return restore(null); } }
export const settings: Settings = load();
const subs = new Set<() => void>();
export function saveSettings(p: Partial<Settings>): void {
  Object.assign(settings, p);
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private browsing: keep them for this visit */ }
  subs.forEach((f) => f());
}
/** Changes some of the sound settings. A new object each time, so that nobody holds on to old values. */
export const saveSound = (p: Partial<SoundSettings>): void => { saveSettings({ sound: { ...settings.sound, ...p } }); };
export const onSettings = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
