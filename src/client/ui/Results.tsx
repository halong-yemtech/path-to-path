import type { ReactNode } from 'react';
import { TALE_LABEL } from '../../shared/sim/journey/chronicle';
import type { RacerDetail } from '../../shared/sim/view';
import { Figure } from './Figure';
import { Badge, cx, exact, Glyph, metres, ordinal, Panel, useGame } from './common';

/** Awards are worked out from the race statistics, so every race hands them to different people. */
function awards(all: RacerDetail[], order: number[]): Map<number, { name: string; why: string }[]> {
  const out = new Map<number, { name: string; why: string }[]>();
  const give = (id: number, name: string, why: string) => out.set(id, [...(out.get(id) ?? []), { name, why }]);
  const top = (f: (d: RacerDetail) => number, name: string, why: (v: number) => string, min = 1) => { const best = [...all].sort((a, b) => f(b) - f(a) || order.indexOf(a.id) - order.indexOf(b.id))[0]; if (f(best) >= min) give(best.id, name, why(f(best))); };
  if (all[order[0]]?.finish != null) give(order[0], 'Golden Bell', 'First to the lighthouse');
  top((d) => (d.finish !== null ? d.stats.worstRank - (order.indexOf(d.id) + 1) : 0), 'Comeback', (v) => `Gained ${v} places from their lowest point`, 4);
  top((d) => d.stats.coop, 'Good company', (v) => `${v} team actions`, 2);
  top((d) => d.stats.obstacles, 'Road opener', (v) => `${v} obstacles cleared`, 4);
  top((d) => d.stats.combatWins, 'Unshaken', (v) => `${v} fight${v > 1 ? 's' : ''} won`);
  top((d) => d.stats.shortcuts, 'Pathfinder', (v) => `${v} secret trail${v > 1 ? 's' : ''} used`);
  top((d) => d.stats.repairs, 'Grease and grit', (v) => `${v} repairs`);
  top((d) => d.stats.vehicles, 'Anything with wheels', (v) => `${v} vehicles used`, 2);
  top((d) => d.stats.attrGains, 'Fast learner', (v) => `+${v} attribute points`, 4);
  top((d) => d.stats.items, 'Collector', (v) => `${v} items found`, 6);
  top((d) => d.stats.rescues, 'Lifeline', (v) => `${v} rescue${v > 1 ? 's' : ''}`);
  top((d) => d.stats.moneyEarned, 'Dealmaker', (v) => `${Math.round(v)} coins earned`, 150);
  top((d) => (d.finish !== null && d.stats.failures === 0 ? d.stats.obstacles : 0), 'Clean run', () => 'No failed attempt all race', 3);
  top((d) => d.stats.overtakes, 'Slipstream', (v) => `${v} overtakes`, 10);
  return out;
}
/** What people will still talk about when the times are long forgotten. */
function Story() {
  const S = useGame('detail');
  if (!S.tales.length) return null;
  return <section className="tales" data-testid="tales"><h3>The story of this race</h3><ul>{S.tales.map((q) => <li key={q.kind}><span className="tale-w"><button className="plain" onClick={() => S.select(q.who)} aria-label={S.detail[q.who]?.name}><Badge id={q.who} size={30} /></button>{q.other >= 0 && <button className="plain" onClick={() => S.select(q.other)} aria-label={S.detail[q.other]?.name}><Badge id={q.other} size={30} /></button>}</span><div><small>{TALE_LABEL[q.kind]}</small><p>{q.text}</p></div></li>)}</ul></section>;
}

export function Results({ onMenu, onAgain, againLabel }: { onMenu: () => void; onAgain?: () => void; againLabel: string }) {
  const S = useGame('fast', 'detail', 'ui');
  const all = S.detail, list = S.order.map((i) => all[i]).filter(Boolean), won = awards(all, S.order), done = list.filter((d) => d.finish !== null).length, first = all[S.order[0]];
  return (
    <Panel title={done === 15 ? 'Final results' : `Results so far: ${done} of 15 finished`} icon="reward" className="results" onClose={() => S.ui({ panel: null })} actions={<><button className="btn sm" onClick={onMenu}>Main menu</button>{onAgain && <button className="btn sm hot" onClick={onAgain}>{againLabel}</button>}</>}>
      <div className="podium">{[1, 0, 2].map((k) => { const d = list[k]; return d?.finish != null ? <button key={k} className={`pod p${k + 1}`} onClick={() => S.select(d.id)}><Figure id={d.id} pose="cheer" dir={k === 1 ? 2 : k === 0 ? 4 : 6} /><b>{d.name}</b><small>{exact(d.finish)}</small><i>{k + 1}</i></button> : <div key={k} className={`pod p${k + 1}`}><i>{k + 1}</i></div>; })}</div>
      <div className="scroll-x"><table className="res" data-testid="results"><thead><tr><th>Place</th><th>Racer</th><th>Time</th><th>Gap</th><th>Distance</th><th title="Vehicles used">Vehicles</th><th title="Fights won and lost">Fights</th><th>Obstacles</th><th>Items</th><th title="Attribute points gained">Skills</th><th title="Team actions">Teamwork</th><th>Awards</th></tr></thead>
        <tbody>{list.map((d, i) => <tr key={d.id} className={cx(d.id === S.me && 'me')}><td>{ordinal(i + 1)}</td><td><button className="plain nm" onClick={() => S.select(d.id)}><Badge id={d.id} size={26} />{d.name}</button></td><td>{d.finish !== null ? exact(d.finish) : 'Racing'}</td><td>{d.finish !== null && first.finish !== null && i ? `+${exact(d.finish - first.finish)}` : ''}</td><td>{metres(d.stats.distance)}</td><td>{d.stats.vehicles}</td><td>{d.stats.combatWins}–{d.stats.combatLosses}</td><td>{d.stats.obstacles}</td><td>{d.stats.items}</td><td>+{Math.round(d.stats.attrGains)}</td><td>{d.stats.coop}</td><td className="aw">{(won.get(d.id) ?? []).map((a) => <span key={a.name} title={a.why}>{a.name}</span>)}</td></tr>)}</tbody></table></div>
      <Story />
    </Panel>
  );
}

/** Shown when the player reaches the lighthouse while others are still racing. */
export function FinishCard({ onClose, best }: { onClose: () => void; best: string }): ReactNode {
  const S = useGame('detail');
  const d = S.me !== null ? S.detail[S.me] : null;
  if (!d || d.finish === null || S.phase === 'finished') return null;
  const place = S.latest[S.me!][11];
  return <div className="panel finish-card" role="dialog" aria-label="You finished"><Figure id={S.me!} pose="cheer" dir={4} /><h2>{place === 1 ? 'You won the Great Wild Race' : `You finished ${ordinal(place)}`}</h2><p>The bell rang for you after {exact(d.finish)}. The others are still out there.</p>{best && <p className="up" data-testid="best"><Glyph name="star" size={14} /> {best}</p>}<div><button className="btn hot" onClick={() => { S.ui({ director: true, panel: null }); onClose(); }}>Watch the rest of the race</button><button className="btn" onClick={() => { S.ui({ panel: 'results' }); onClose(); }}>Results so far</button></div></div>;
}
