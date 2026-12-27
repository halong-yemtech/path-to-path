import { useRef, type CSSProperties } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import { VEHICLES } from '../../shared/data/vehicles';
import { ACTS } from '../../shared/sim/view';
import { vehicleUrl } from '../art/vehicles';
import { Badge, cx, exact, Glyph, level, metres, useGame } from './common';

/** Every racer, always visible: who they are, what they do, their energy and how far they are behind. */
export function Leaderboard() {
  const S = useGame('fast', 'detail', 'ui');
  const open = S.board, seen = useRef<{ rank: number; move: number; at: number }[]>([]);
  const rows = S.latest, lead = rows.find((r) => r[11] === 1), first = S.detail.find((d) => d.finish !== null && rows[d.id]?.[11] === 1), hold = 6 * Math.max(1, S.session?.dev?.speed ?? 1);
  // Places go by progress over the island, whatever road somebody is on, so the gaps are measured the same way.
  const course = lead && lead[12] < 0.98 ? lead[13] / (1 - lead[12]) : Math.max(...rows.map((r) => (r[12] < 0.98 ? r[13] / (1 - r[12]) : 0)), 7000);
  return (
    <section className={cx('panel board', !open && 'shut')} aria-label="Live leaderboard">
      <header><Glyph name="reward" size={17} /><h3>Leaderboard</h3><span className="live">Live</span><button className="icon-btn sm" onClick={() => S.ui({ board: !open })} aria-expanded={open} aria-label={open ? 'Collapse leaderboard' : 'Expand leaderboard'}><Glyph name="chevron" size={16} style={{ transform: open ? 'rotate(180deg)' : undefined }} /></button></header>
      <ol style={{ '--rows': open ? 15 : 3 } as CSSProperties}>
        {CHARACTERS.map((c) => {
          const f = rows[c.id], d = S.detail[c.id];
          if (!f) return null;
          const rank = f[11], act = ACTS[f[7]], was = (seen.current[c.id] ??= { rank, move: 0, at: -1e9 });
          if (was.rank !== rank) { was.move = was.rank - rank; was.rank = rank; was.at = S.t; }
          const moved = S.t > 3 && S.t - was.at >= 0 && S.t - was.at < hold ? was.move : 0, behind = Math.max(0, (lead?.[12] ?? 0) - f[12]) * course;
          return (
            <li key={c.id} style={{ transform: `translateY(calc(${rank - 1} * var(--row)))`, '--c': c.color } as CSSProperties} className={cx(rank < 4 && `p${rank}`, c.id === S.me && 'me', c.id === S.selected && S.panel === 'status' && 'sel', c.id === S.follow && S.watching && 'fol', !open && rank > 3 && 'gone', moved > 0 && 'rose', moved < 0 && 'fell')}>
              <button onClick={() => S.select(c.id)} data-racer={c.id} title={`${d?.name ?? c.name}: ${d?.label ?? act}, ${metres(f[13])} to the finish. Click for details.`}>
                <span className="rk"><b>{rank}</b><i className={cx(moved > 0 && 'up', moved < 0 && 'down')}>{moved > 0 ? '▲' : moved < 0 ? '▼' : ''}</i></span>
                <Badge id={c.id} size={28} />
                <span className="who-l"><span className="nm">{d?.name ?? c.name}{d?.human && <i className="hum" title="Human player" />}</span><span className="ac"><Glyph name={act} size={12} /><span>{d?.finish != null ? 'At the lighthouse' : d?.label ?? act}</span></span></span>
                {d?.vehicle && d.finish === null ? <img className="vh" src={vehicleUrl(d.vehicle.type)} alt={VEHICLES[d.vehicle.type].name} title={VEHICLES[d.vehicle.type].name} /> : <span />}
                <span className={cx('en', level(f[8]))} title={`Energy ${Math.round(f[8])}%`}><b>{Math.round(f[8])}%</b><u><i style={{ transform: `scaleX(${f[8] / 100})` }} /></u></span>
                <span className={cx('gap', rank === 1 && 'lead')}>{d?.finish != null ? (rank === 1 || !first ? exact(d.finish) : `+${exact(d.finish - first.finish!)}`) : rank === 1 ? metres(f[13]) : behind < 1 ? 'level' : `+${metres(behind)}`}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
