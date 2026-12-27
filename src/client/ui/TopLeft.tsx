import { CHARACTERS } from '../../shared/data/characters';
import { TERRAIN } from '../../shared/data/terrain';
import { WEATHER, dayTime, darkness } from '../../shared/sim/formulas';
import type { CSSProperties } from 'react';
import { Badge, Bar, Bib, clock, cx, Glyph, level, metres, ordinal, speedKmh, useGame } from './common';

/** Upper left: condition of the player, or of the racer an observer is following. */
export function PlayerPanel() {
  const S = useGame('fast', 'detail', 'ui');
  const id = S.watching ? S.follow ?? S.selected ?? S.me ?? 0 : S.me!;
  const d = S.detail[id], f = S.latest[id], c = CHARACTERS[id];
  if (!d || !f) return null;
  return (
    <section className="panel me-panel" aria-label="Racer condition" style={{ '--c': c.color, '--e': f[8] / 100 } as CSSProperties}>
      <div className="me-h">
        <button className={cx('plain dial', level(f[8]))} onClick={() => S.select(id)} title={`Energy ${Math.round(f[8])}%. Open the full status screen`}><Badge id={id} size={62} number={false} /><Bib id={id} /></button>
        <div>
          <h3>{d.name}</h3>
          <p>Level {d.level}<span className={cx('who', d.ai ? 'ai' : 'hu')}>{d.human ? (d.ai ? 'AI driving' : 'You') .replace('You', id === S.me ? 'You' : 'Human') : 'AI'}</span></p>
          <p className="money"><Glyph name="money" size={14} /> {d.money} <Glyph name="distance" size={14} /> {speedKmh(f[4])}{d.points > 0 && id === S.me && <button className="pill-btn" onClick={() => S.ui({ panel: 'character' })}>{d.points} point{d.points > 1 ? 's' : ''} to spend</button>}</p>
        </div>
      </div>
      <Bar label="Energy" glyph="energy" value={f[8]} kind="energy" tip="Below 60 you slow down. Below 15 you can barely walk." />
      <Bar label="Stamina" glyph="stamina" value={f[9]} kind="wind" tip="Spent by sprinting. Comes back when you ease off." />
      <Bar label="Hunger" glyph="hunger" value={d.hunger} kind="hunger" tip="Eat before it runs out, or you lose speed." />
      <Bar label="Hydration" glyph="hydration" value={d.hydration} kind="hydration" tip="Drink before it runs out, or you lose speed." />
      <Bar label="Balance" glyph="balance" value={f[10]} kind="balance" tip="Combat balance. At zero you are staggered and lose the fight." />
      {d.mods.length > 0 && <div className="mods">{d.mods.filter((m, i) => d.mods.findIndex((q) => q.label === m.label) === i).slice(0, 6).map((m, i) => <span key={m.key + i} className={m.good ? 'up' : 'down'} title={`${m.label}, ${m.left} s left`}>{m.label} <i>{m.left}s</i></span>)}</div>}
    </section>
  );
}

/** Upper centre: race clock, place, distance, checkpoint, weather and overall progress. */
export function TopBar() {
  const S = useGame('fast', 'detail', 'ui');
  const id = S.watching ? S.follow ?? S.selected ?? S.me ?? 0 : S.me!;
  const f = S.latest[id], d = S.detail[id], lead = S.latest.findIndex((r) => r[11] === 1);
  if (!f || !d) return null;
  const h = dayTime(S.t) * 24, dark = darkness(S.t) > 0.5, w = S.weather.id;
  const cp = d.checkpoint;
  const edge = S.map.edges[f[5]];
  return (
    <section className="panel topbar" aria-label="Race status">
      <div className="tb-row">
        <div className={cx('tb place', f[11] < 4 && `p${f[11]}`)}><small>{S.watching ? d.name : 'Your place'}</small><b>{ordinal(f[11])}<i> / 15</i></b></div>
        <div className="tb big"><small>Race time</small><b>{clock(S.t)}</b></div>
        <div className="tb"><small>To the finish</small><b>{d.finish !== null ? 'Finished' : metres(f[13])}</b></div>
        <div className="tb wide"><small>Checkpoint {cp} of {S.map.checkpoints}</small><b className="cut">{cp ? S.map.checkpointNames[cp] : S.map.nodes[S.map.start].name}</b></div>
        <div className={cx('tb sky', dark && 'dark')}><small>{String(Math.floor(h)).padStart(2, '0')}:{String(Math.floor((h % 1) * 60)).padStart(2, '0')} · {edge ? TERRAIN[edge.terrain].name : ''}</small><b className="wx"><Glyph name={w === 'clear' && dark ? 'night' : w} size={18} />{w === 'clear' && dark ? 'Clear night' : WEATHER[w].name}</b></div>
      </div>
      <div className="track" aria-label="Race progress of all racers">
        <i style={{ width: `${f[12] * 100}%` }} />
        {S.latest.map((r, i) => <button key={i} style={{ left: `${r[12] * 100}%`, background: CHARACTERS[i].color, zIndex: i === id ? 30 : 16 - r[11] }} className={i === id ? 'me' : i === lead ? 'lead' : ''} onClick={() => S.select(i)} title={`${S.detail[i]?.name}: ${Math.round(r[12] * 100)}%`} aria-label={`${S.detail[i]?.name}, ${Math.round(r[12] * 100)} percent`}>{(i === id || i === lead) && <Badge id={i} size={20} number={false} />}</button>)}
        <Glyph name="finished" size={16} />
      </div>
    </section>
  );
}
