import { useEffect, useRef, useState } from 'react';
import { ITEMS, RARITY_COLOR } from '../../../shared/data/items';
import { STASHES } from '../../../shared/data/roadside';
import { keyName } from '../../keys';
import { Badge, cx, Glyph, ItemIcon, ordinal, useGame } from '../common';
import { doJump, doKey, promptKind, roadTarget, spareSlot } from '../controls';
import { nameOf } from './text';

interface Pass { id: number; up: boolean; at: number; key: number }
/** Who just went by, in either direction. Most useful while standing at the roadside. */
export function Overtakes() {
  const S = useGame('fast', 'ui');
  const who = S.watching ? S.follow : S.me, was = useRef<{ who: number | null; rank: number[]; t: number }>({ who: null, rank: [], t: 0 }), n = useRef(0);
  const [list, set] = useState<Pass[]>([]);
  useEffect(() => {
    const rank = S.latest.map((r) => r[11]), w = was.current, now = performance.now();
    if (who === null || !rank.length || S.phase !== 'racing') return;
    // Places jump around at the start, and when an observer changes the racer or the speed.
    if (w.who === who && S.t > 6 && S.t - w.t < 5 && (S.session?.dev?.speed ?? 1) <= 2) {
      const fresh = rank.map((q, i) => ({ i, up: q > rank[who], turned: i !== who && w.rank[i] !== undefined && (w.rank[i] < w.rank[who]) !== (q < rank[who]) })).filter((q) => q.turned && S.detail[q.i]?.finish == null);
      if (fresh.length && fresh.length < 5) {
        set((l) => [...l.filter((q) => now - q.at < 3600 && !fresh.some((f) => f.i === q.id)), ...fresh.map((f) => ({ id: f.i, up: f.up, at: now, key: n.current++ }))].slice(-3));
      }
    }
    was.current = { who, rank, t: S.t };
  }, [S.latest, who, S]);
  const now = performance.now(), live = list.filter((q) => now - q.at < 3600);
  if (!live.length || who === null) return null;
  const mine = who === S.me, self = mine ? 'You' : nameOf(S, who), way = (up: boolean) => live.filter((q) => q.up === up);
  // Three lines with the same place at the end say less than one.
  const lines = [way(true), way(false)].filter((l) => l.length).map((l) => { const names = l.map((q) => nameOf(S, q.id)), some = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]; return { l, up: l[0].up, text: l[0].up ? `${self} passed ${some}` : `${some} passed ${mine ? 'you' : self}` }; });
  return <ul className="jn-pass" aria-live="polite">{lines.map((q) => <li key={q.up ? 'up' : 'dn'} className={q.up ? 'up' : 'dn'}>{q.l.map((x) => <Badge key={x.id} id={x.id} size={22} />)}<span>{q.text}</span>{q.up === (live.at(-1)!.up) && <b>{ordinal(S.latest[who][11])}</b>}</li>)}</ul>;
}

/** What is lying, standing or waiting right next to the player. */
export function Nearby() {
  const S = useGame('self', 'detail');
  const j = S.self?.j;
  if (!j || !S.inControl || S.phase !== 'racing' || j.test || j.card?.talking) return null;
  const kind = promptKind(S), it = roadTarget(S);
  if (j.stash && kind !== 'combat' && kind !== 'obstacle') { const x = STASHES[j.stash.type]; return <button className="panel jn-near" data-testid="stash" onClick={() => it?.run()}><Glyph name={x.lock ? 'chest' : 'searching'} size={18} /><span><b>{x.name}</b><small>{x.verb}{x.lock ? '' : `, about ${Math.round(x.secs)} s`}</small></span><kbd>{keyName(doKey(S))}</kbd></button>; }
  if (j.swap && kind !== 'combat') {
    const a = ITEMS[j.swap.item], slot = spareSlot(S), old = S.detail[S.me!]?.inv[slot];
    if (old) return <div className="panel jn-near"><ItemIcon name={a.icon} size={28} /><span><b style={{ color: RARITY_COLOR[a.rarity] }}>{a.name}</b><small>Your pack is full. {a.desc}</small></span><button className="btn sm" onClick={() => S.send({ t: 'exchange', id: j.swap!.id, slot })}>Leave {ITEMS[old.item].name}{it?.label.startsWith('Swap') && <kbd>{keyName(doKey(S))}</kbd>}</button></div>;
  }
  if (j.hurdle >= 0 && j.hurdle < 14 && kind !== 'combat') return <button className={cx('jn-jump', j.hurdle < 6 && 'now')} onPointerDown={() => doJump(S)}>Jump<kbd>{keyName('jump')}</kbd></button>;
  return null;
}
/** Items of rare quality announce themselves the moment they are in the pack. */
export function Pickups() {
  const S = useGame('detail');
  const last = useRef<number | null>(null), d = S.me === null ? null : S.detail[S.me], top = d?.j.recent.at(-1), t = top?.t ?? 0;
  const [shown, show] = useState<{ item: string; at: number } | null>(null);
  useEffect(() => {
    if (last.current === null) { last.current = t; return; }
    if (t <= last.current) return;
    last.current = t;
    const tier = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythical'].indexOf(ITEMS[top!.item].rarity);
    show({ item: top!.item, at: performance.now() });
    const id = setTimeout(() => show(null), 3200 + tier * 500);
    return () => clearTimeout(id);
  }, [t]);
  if (!shown) return null;
  const it = ITEMS[shown.item];
  return <div className={cx('jn-got', it.rarity)} key={shown.at} role="status" style={{ '--r': RARITY_COLOR[it.rarity] } as React.CSSProperties}><ItemIcon name={it.icon} size={38} /><span><em>{it.rarity}</em><b>{it.name}</b><small>{it.desc}</small></span></div>;
}
