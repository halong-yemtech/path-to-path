import type { WorldView } from './view';

/**
 * The island holds well over a thousand things, and most of them never change. After the first full picture only the
 * differences are sent.
 */
const LISTS = ['obs', 'picks', 'vehs', 'meets', 'stashes', 'hurdles'] as const;
type ListName = (typeof LISTS)[number];
export interface WorldPatch {
  rev: number; from: number;
  set: { [K in ListName]?: WorldView[K] };
  gone: { [K in ListName]?: number[] };
  closed: WorldView['closed']; trails: WorldView['trails']; fuelShortage: number;
}
type Row = { id: number };
const same = (a: Row, b: Row): boolean => { for (const k in b) if (a[k as 'id'] !== b[k as 'id']) return false; return true; };

export function diffWorld(a: WorldView, b: WorldView): WorldPatch {
  const p: WorldPatch = { rev: b.rev, from: a.rev, set: {}, gone: {}, closed: b.closed, trails: b.trails, fuelShortage: b.fuelShortage };
  for (const k of LISTS) {
    const old = new Map((a[k] as Row[]).map((q) => [q.id, q])), set: Row[] = [];
    for (const q of b[k] as Row[]) { const o = old.get(q.id); if (!o || !same(o, q)) set.push(q); old.delete(q.id); }
    if (set.length) (p.set as Record<string, Row[]>)[k] = set;
    if (old.size) p.gone[k] = [...old.keys()];
  }
  return p;
}
export function patchWorld(a: WorldView, p: WorldPatch): WorldView {
  const out: WorldView = { ...a, rev: p.rev, closed: p.closed, trails: p.trails, fuelShortage: p.fuelShortage };
  for (const k of LISTS) {
    const set = p.set[k] as Row[] | undefined, gone = p.gone[k];
    if (!set && !gone) continue;
    const m = new Map((a[k] as Row[]).map((q) => [q.id, q]));
    for (const id of gone ?? []) m.delete(id);
    for (const q of set ?? []) m.set(q.id, q);
    (out as unknown as Record<string, Row[]>)[k] = [...m.values()];
  }
  return out;
}
