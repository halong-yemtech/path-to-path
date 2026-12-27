import { useState } from 'react';
import type { FeedEvent } from '../../shared/sim/types';
import type { GameStore } from '../session/store';
import { Badge, clock, cx, Glyph, useGame } from './common';

export const KIND_GLYPH: Record<FeedEvent['kind'], string> = { race: 'ready', combat: 'fighting', vehicle: 'driving', item: 'gift', attr: 'star', coop: 'handshake', world: 'storm', discovery: 'trail', story: 'story', finish: 'finished' };
const KIND_LABEL: Record<FeedEvent['kind'], string> = { race: 'Race', combat: 'Combat', vehicle: 'Vehicles', item: 'Items', attr: 'Skills', coop: 'Teamwork', world: 'Island', discovery: 'Discoveries', story: 'Encounters', finish: 'Finish' };

/** Racer news opens their status screen, island news is shown on the map. */
function open(S: GameStore, e: FeedEvent): void {
  if (e.racer >= 0) { S.select(e.racer); return; }
  if (e.x !== undefined && e.y !== undefined) S.ui({ ping: { x: e.x, y: e.y, at: performance.now() }, fullMap: true, ...(S.watching ? { focus: { x: e.x, y: e.y }, director: false } : {}) });
}
export function Feed() {
  const S = useGame('feed', 'fast');
  const [all, setAll] = useState(false), [kind, setKind] = useState<FeedEvent['kind'] | null>(null);
  const speed = Math.max(1, S.session?.dev?.speed ?? 1);
  const recent = S.feed.filter((e) => S.t - e.t < (e.big ? 26 : 15) * speed).slice(-5);
  const list = all ? S.feed.filter((e) => !kind || e.kind === kind).slice().reverse() : recent;
  return (
    <section className={cx('feed', all && 'panel open')} aria-label="Race events">
      <header><button className="feed-t" onClick={() => setAll(!all)} aria-expanded={all}><Glyph name={all ? 'close' : 'time'} size={14} />{all ? 'Close history' : 'Race history'}</button>
        {all && <div className="feed-f">{(Object.keys(KIND_LABEL) as FeedEvent['kind'][]).map((k) => <button key={k} className={cx(kind === k && 'on')} onClick={() => setKind(kind === k ? null : k)} title={KIND_LABEL[k]} aria-label={`Show only ${KIND_LABEL[k]}`}><Glyph name={KIND_GLYPH[k]} size={14} /></button>)}</div>}</header>
      <ul>
        {list.map((e) => <li key={e.id} className={cx(e.big && 'big')}><button onClick={() => open(S, e)}>{e.racer >= 0 ? <Badge id={e.racer} size={22} /> : <span className="feed-i"><Glyph name={KIND_GLYPH[e.kind]} size={14} /></span>}<span>{e.text}</span>{all && <time>{clock(e.t)}</time>}</button></li>)}
        {all && !list.length && <li className="note">Nothing of this kind has happened yet.</li>}
      </ul>
    </section>
  );
}
/** Island-wide events get a short banner. */
export function Banner() {
  const S = useGame('feed', 'fast');
  const speed = Math.max(1, S.session?.dev?.speed ?? 1);
  // The start itself needs no banner: everybody has just seen the countdown.
  const e = [...S.feed].reverse().find((q) => q.big && q.t > 0.5 && S.t - q.t < 6 * speed);
  if (!e || S.phase !== 'racing') return null;
  return <button key={e.id} className="banner" onClick={() => open(S, e)}>{e.racer >= 0 ? <Badge id={e.racer} size={30} /> : <Glyph name={KIND_GLYPH[e.kind]} size={22} />}<b>{e.racer >= 0 ? S.detail[e.racer]?.name : KIND_LABEL[e.kind]}</b><span>{e.text}</span></button>;
}
