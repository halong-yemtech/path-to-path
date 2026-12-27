import type { GameStore } from '../session/store';

/** Picks what an observer should be looking at, the way a television director would. */
export class Director {
  private nextCut = 0;
  private recent: number[] = [];
  reason = '';

  update(store: GameStore, now: number): void {
    if (!store.director || store.phase === 'countdown') { this.nextCut = Math.min(this.nextCut, now + 1200); return; }
    const urgent = store.combats.length > 0 && !store.combats.some((c) => c.a.includes(store.follow ?? -1) || c.b.includes(store.follow ?? -1));
    if (now < this.nextCut && !(urgent && now > this.nextCut - 5500)) return;
    let best = -1, top = -Infinity, why = '';
    for (const r of store.rows.keys()) {
      const v = store.rows[r], d = store.detail[r];
      if (!v || !d || d.finish !== null) continue;
      const seen = this.recent.lastIndexOf(r);
      let s = Math.random() * 14 - (seen < 0 ? 0 : (seen + 1) * 7), w = 'In the pack';
      const add = (n: number, t: string) => { s += n; if (n > 12) w = t; };
      if (v.rank === 1) add(15, 'Leading the race');
      if (v.remaining < 700) add(46 - v.remaining * 0.03, 'Closing in on the Golden Lighthouse');
      if (store.combats.some((c) => c.a.includes(r) || c.b.includes(r))) add(52, 'In a fight');
      if (['climbing', 'swimming', 'crossing'].includes(v.act)) add(16, 'Tackling a crossing');
      if (['puzzle', 'clearing', 'exploring', 'repairing', 'helping', 'fishing'].includes(v.act)) add(13, 'Working on a problem');
      if (v.speed > 11) add(17, 'Flying along');
      if (['sleeping', 'shopping', 'eating', 'training'].includes(v.act)) add(-16, '');
      const near = store.rows.filter((o, k) => k !== r && Math.hypot(o.x - v.x, o.y - v.y) < 24).length;
      if (near) add(near * 6 + 7, `Side by side with ${near} other${near > 1 ? 's' : ''}`);
      if (s > top) { top = s; best = r; why = w; }
    }
    if (best >= 0) {
      this.recent = [...this.recent.filter((q) => q !== best), best].slice(-6);
      this.reason = why;
      store.ui({ follow: best, focus: null });
    }
    this.nextCut = now + 9000;
  }
}
