import { CHARACTERS } from '../../../shared/data/characters';
import { JOURNEY } from '../../../shared/data/encounters';
import type { Choice, Encounter } from '../../../shared/data/journey';
import { NPCS, type NpcId } from '../../../shared/data/npcs';
import type { Chapter } from '../../../shared/sim/journey/state';
import { faceUrl, portraitUrl } from '../../art/portrait';
import { meetProp, propUrl } from '../../art/roadside';
import type { GameStore } from '../../session/store';

export interface Who { enc: string; face: number; peer: number }
export const nameOf = (S: GameStore, id: number): string => S.detail[id]?.name ?? CHARACTERS[id]?.name ?? 'Somebody';
export const npcName = (w: Who): string => { const e = JOURNEY[w.enc]; return e?.npc ? NPCS[e.npc].names[w.face] : ''; };
/** Put the names into a line of dialogue. */
export function say(S: GameStore, text: string, me: number, w: Who): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k === 'me' ? nameOf(S, me) : k === 'npc' ? npcName(w) || 'somebody' : k === 'peer' ? (w.peer >= 0 ? nameOf(S, w.peer) : 'a passer-by') : k === 'rival' ? nameOf(S, S.order[Math.max(0, S.order.indexOf(me) - 1)] ?? me) : ''));
}
export const pageOf = (e: Encounter, page: string): { say: string; choices: Choice[] } => (page && e.pages?.[page]) || { say: '', choices: e.choices };

export type Feeling = 'calm' | 'glad' | 'cross';
export const personUrl = (npc: NpcId, face: number, feeling: Feeling = 'calm'): string => { const n = NPCS[npc]; return faceUrl(`${npc}${face}`, n.looks[face], n.looks[face].top, n.mood, feeling); };
/** Whoever stands there: a face, a racer, or the thing itself. */
export function pictureOf(w: Who, feeling: Feeling = 'calm'): { url: string; face: boolean } {
  const e = JOURNEY[w.enc];
  if (e.npc) return { url: personUrl(e.npc, w.face, feeling), face: true };
  if (w.peer >= 0) return { url: portraitUrl(w.peer), face: true };
  return { url: propUrl(meetProp(e.prop ?? 'notice'), e.prop ?? 'notice'), face: false };
}
/** What was said and done at one stop, looked up again from its ids. */
export function recall(S: GameStore, me: number, c: Chapter): { title: string; choice: string; text: string } {
  const e = JOURNEY[c.enc], ch = pageOf(e, c.page).choices.find((q) => q.id === c.pick), list = c.ok ? ch?.out : ch?.bad ?? ch?.out;
  return { title: e.name, choice: ch?.pass ? 'Ran on' : say(S, ch?.label ?? '', me, c), text: list?.[c.o] ? say(S, list[c.o].say, me, c) : '' };
}
