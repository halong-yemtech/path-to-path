import { saveSettings, settings } from './settings';

/** Everything that can be done with a key, and which keys do it until somebody changes that. */
export type Action =
  | 'forward' | 'back' | 'left' | 'right' | 'sprint' | 'stop' | 'jump' | 'interact' | 'compete' | 'ability' | 'team' | 'repair' | 'cooperate' | 'rest' | 'vehicle'
  | 'autorun' | 'autopilot' | 'accept' | 'decline' | 'character' | 'inventory' | 'journal' | 'map' | 'board' | 'camera' | 'help' | 'director';
export interface KeyDef { id: Action; label: string; tip: string; group: 'Moving' | 'Doing' | 'Windows'; keys: string[] }
export const KEY_LIST: KeyDef[] = [
  { id: 'forward', label: 'Forward', tip: 'Run along the road. In a vehicle: accelerate', group: 'Moving', keys: ['KeyW', 'ArrowUp'] },
  { id: 'back', label: 'Back', tip: 'Walk backwards. In a vehicle: brake, then reverse', group: 'Moving', keys: ['KeyS', 'ArrowDown'] },
  { id: 'left', label: 'Left', tip: 'Steer left', group: 'Moving', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'right', label: 'Right', tip: 'Steer right', group: 'Moving', keys: ['KeyD', 'ArrowRight'] },
  { id: 'sprint', label: 'Sprint', tip: 'Hold to run, swim or pedal faster. It costs stamina and energy', group: 'Moving', keys: ['ShiftLeft', 'ShiftRight'] },
  { id: 'jump', label: 'Jump or dodge', tip: 'Jump over things. With left or right it is a dodge. Climbing: reach for the next hold. In a vehicle: handbrake', group: 'Moving', keys: ['Space'] },
  { id: 'stop', label: 'Stop', tip: 'Stand still and end every automatic movement. In a vehicle: brake', group: 'Moving', keys: ['KeyX'] },
  { id: 'autorun', label: 'Automatic movement', tip: 'Assisted: follow the road by itself while you steer. Press again for manual', group: 'Moving', keys: ['KeyU'] },
  { id: 'interact', label: 'Interact', tip: 'Talk, open, take, enter, help: whatever is next to you. In a vehicle: get out', group: 'Doing', keys: ['KeyE'] },
  { id: 'compete', label: 'Challenge', tip: 'Challenge a rival. In a fight: attack', group: 'Doing', keys: ['KeyF'] },
  { id: 'ability', label: 'Special ability', tip: 'Your personal ability', group: 'Doing', keys: ['KeyQ'] },
  { id: 'team', label: 'Team ability', tip: 'Your ability for allies', group: 'Doing', keys: ['KeyT'] },
  { id: 'repair', label: 'Repair or refill', tip: 'Fix your vehicle', group: 'Doing', keys: ['KeyR'] },
  { id: 'cooperate', label: 'Work together', tip: 'Alliances, trades and rides with racers near you', group: 'Doing', keys: ['KeyB'] },
  { id: 'rest', label: 'Rest', tip: 'Sit down and get your energy back', group: 'Doing', keys: ['KeyZ'] },
  { id: 'vehicle', label: 'Vehicle in or out', tip: 'Get into the next vehicle, or leave yours', group: 'Doing', keys: ['KeyK'] },
  { id: 'accept', label: 'Accept', tip: 'Say yes to an offer, or stop for somebody while you drive. In a challenge: fight', group: 'Doing', keys: ['KeyY'] },
  { id: 'decline', label: 'Decline', tip: 'Say no to an offer. In a challenge: hand over the stake', group: 'Doing', keys: ['KeyN'] },
  { id: 'autopilot', label: 'AI drives', tip: 'The AI drives and decides. Any direction gives you back control', group: 'Doing', keys: ['KeyG'] },
  { id: 'character', label: 'Character', tip: 'Attributes and equipment', group: 'Windows', keys: ['KeyC'] },
  { id: 'inventory', label: 'Pack', tip: 'Everything you carry', group: 'Windows', keys: ['KeyI'] },
  { id: 'journal', label: 'Journal', tip: 'People, stories and reputation', group: 'Windows', keys: ['KeyJ'] },
  { id: 'map', label: 'Map', tip: 'The whole island', group: 'Windows', keys: ['KeyM'] },
  { id: 'board', label: 'Leaderboard', tip: 'Fold or unfold the leaderboard', group: 'Windows', keys: ['Tab'] },
  { id: 'camera', label: 'Back to me', tip: 'Return the camera to your racer', group: 'Windows', keys: ['KeyV'] },
  { id: 'help', label: 'Help', tip: 'How to play', group: 'Windows', keys: ['KeyH'] },
  { id: 'director', label: 'Auto director', tip: 'For observers: the camera looks for the action', group: 'Windows', keys: ['KeyO'] },
];
const DEFS = Object.fromEntries(KEY_LIST.map((k) => [k.id, k])) as Record<Action, KeyDef>;
/** Keys with a fixed job. */
export const RESERVED = /^(Escape|Backquote|Digit\d|Numpad\d|F\d+|Meta.*|Control.*|Alt.*|ContextMenu|CapsLock)$/;

/** A usual key gives way to an action the player has put on it themselves, so one key never does two things. */
export const keysOf = (a: Action): string[] => settings.keys[a] ?? DEFS[a].keys.filter((c) => !Object.values(settings.keys).some((k) => k?.includes(c)));
export function actionOf(code: string): Action | null { return KEY_LIST.find((k) => keysOf(k.id).includes(code))?.id ?? null; }
/** Give an action a new key. Whatever had that key before loses it, so one key never does two things. */
export function bind(a: Action, code: string): Action | null {
  const keys = { ...settings.keys };
  let lost: Action | null = null;
  for (const k of KEY_LIST) if (k.id !== a && keysOf(k.id).includes(code)) { keys[k.id] = keysOf(k.id).filter((c) => c !== code); lost = k.id; }
  // The arrow keys stay as a second way to steer.
  keys[a] = [code, ...DEFS[a].keys.slice(1).filter((c) => c !== code && !KEY_LIST.some((k) => k.id !== a && (keys[k.id] ?? keysOf(k.id)).includes(c)))];
  saveSettings({ keys });
  return lost;
}
export const resetKeys = (): void => saveSettings({ keys: {} });

const NAMES: Record<string, string> = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Shift', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', IntlBackslash: '<' };
export const codeName = (code: string): string => NAMES[code] ?? (code.startsWith('Key') ? code.slice(3) : code);
/** The key to show next to a button, empty when none is set. */
export const keyName = (a: Action): string => { const k = keysOf(a)[0]; return k ? codeName(k) : ''; };
