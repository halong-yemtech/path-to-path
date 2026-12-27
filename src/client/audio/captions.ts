/** Warnings that can be read: everything important that is heard is also written on the screen for a moment. */
export interface Caption { text: string; /** -1 is left, 1 is right. */ side: number }
export interface Shown extends Caption { key: number; until: number }
let list: Shown[] = [], n = 0;
const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());
export const captions = {
  get list(): Shown[] { return list; },
  add(c: Caption, now = performance.now()): void {
    const same = list.find((q) => q.text === c.text);
    if (same) { list = list.map((q) => (q === same ? { ...q, side: c.side, until: now + 3400 } : q)); tell(); return; }
    list = [...list.filter((q) => q.until > now), { ...c, key: ++n, until: now + 3400 }].slice(-3); tell();
    setTimeout(() => { const t = performance.now(), left = list.filter((q) => q.until > t + 40); if (left.length !== list.length) { list = left; tell(); } }, 3500);
  },
  clear(): void { if (list.length) { list = []; tell(); } },
  subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; },
};
