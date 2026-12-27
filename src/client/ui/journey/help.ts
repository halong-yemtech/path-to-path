import { codeName, KEY_LIST, keysOf } from '../../keys';

/** The key list of the help window. It always shows what the keys do now, not what they did at first. */
export function helpKeys(): [string, string][] {
  return [
    ...KEY_LIST.map((k): [string, string] => [[...new Set(keysOf(k.id).map(codeName))].join(' or ') || 'No key', k.tip ? `${k.label}. ${k.tip}` : k.label]),
    ['1 to 9', 'Choose a route or an answer. With nothing to decide, 1 to 6 use the pack'],
    ['In a fight', 'Attack, block, dodge and counter with the keys on the buttons. A hit on the beat counts more'],
    ['Esc', 'Close a window, leave a conversation, or pause'], ['Mouse wheel', 'Zoom the world or the map'],
    ['Map marker', 'Click for the status of a racer, double-click to follow them on the map'], ['` (backquote)', 'Developer mode'],
  ];
}
