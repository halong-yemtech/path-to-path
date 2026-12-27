import type { CSSProperties } from 'react';
import { ATTRS, ATTR_LABEL, gradeOf } from '../../shared/data/attributes';
import { CHARACTERS } from '../../shared/data/characters';
import { EQUIP_SLOTS, ITEMS, RARITY_COLOR } from '../../shared/data/items';
import { REGIONS, TERRAIN } from '../../shared/data/terrain';
import { FAULTS, VEHICLES } from '../../shared/data/vehicles';
import { ACTS } from '../../shared/sim/view';
import { STRATEGY_NAMES, type LogKind, type MemoryEntry, type Stack } from '../../shared/sim/types';
import { POSE_OF } from '../art/poses';
import { vehicleUrl } from '../art/vehicles';
import { Figure } from './Figure';
import { JourneySection } from './journey/Journal';
import { Scrolls } from './journey/Scrolls';
import { ATTR_GLYPH, Badge, Bar, Bib, clock, cx, exact, Glyph, ItemIcon, ItemTip, metres, ordinal, Panel, plus, repLabel, speedKmh, tipProps, useGame, useLabel } from './common';

const LOG_GLYPH: Record<LogKind, string> = { item: 'gift', combat: 'fighting', vehicle: 'driving', attr: 'star', place: 'checkpoint', route: 'choosing', overtake: 'arrow', coop: 'handshake', rest: 'resting', obstacle: 'risk', event: 'storm', finish: 'finished' };

const TIE: Record<MemoryEntry['kind'], string> = { helped: 'was helped by them', shared: 'got something from them', betrayed: 'was betrayed by them', fought: 'fought with them', cooperated: 'worked with them', refused: 'was turned down', allied: 'was allied with them' };
const feeling = (n: number) => (n >= 45 ? 'Close friend' : n >= 10 ? 'Friendly' : n > -45 ? 'Resentful' : 'Enemy');
const Slot = ({ s, extra }: { s: Stack; extra?: string }) => { const it = ITEMS[s.item]; return <span className={cx('slot full', extra === 'Equipped' && 'worn')} style={{ borderColor: RARITY_COLOR[it.rarity] }} {...tipProps(() => <ItemTip id={s.item} lvl={s.lvl} extra={extra} />)}><ItemIcon name={it.icon} size={26} />{s.qty > 1 ? <i>{s.qty}</i> : s.lvl > 1 ? <i>{plus(s.lvl)}</i> : null}</span>; };

export function Attributes({ id, spend }: { id: number; spend?: boolean }) {
  const S = useGame('detail');
  const d = S.detail[id], start = CHARACTERS[id].attrs;
  return (
    <ul className="attrs">
      {ATTRS.map((a, i) => {
        const base = d.base[i], temp = d.temp[i], now = Math.max(1, Math.min(100, base + temp)), gain = base - start[a];
        return (
          <li key={a}>
            <Glyph name={ATTR_GLYPH[a]} size={14} /><span>{ATTR_LABEL[a]}</span>
            <span className="bar attr"><i style={{ transform: `scaleX(${Math.min(base, now) / 100})` }} />{temp !== 0 && <u className={temp > 0 ? 'up' : 'down'} style={{ left: `${Math.min(base, now)}%`, width: `${Math.abs(now - base)}%` }} />}</span>
            <b>{now}</b><em className={`grade g${gradeOf(now)[0]}`}>{gradeOf(now)}</em>
            <span className="delta">{gain !== 0 && <i className={gain > 0 ? 'up' : 'down'} title="Permanent change since the start">{gain > 0 ? '+' : ''}{gain}</i>}{temp !== 0 && <i className={temp > 0 ? 'up' : 'down'} title="Temporary change">({temp > 0 ? '+' : ''}{temp})</i>}</span>
            {spend && d.points > 0 && <button className="icon-btn sm hot" disabled={base >= 100} onClick={() => S.send({ t: 'enhance', attr: a })} title={`Spend a point: ${ATTR_LABEL[a]} +5`} aria-label={`Improve ${ATTR_LABEL[a]}`}><Glyph name="plus" size={12} /></button>}
          </li>
        );
      })}
    </ul>
  );
}
export function Abilities({ id }: { id: number }) {
  const S = useGame('detail');
  const c = CHARACTERS[id], d = S.detail[id];
  return (
    <div className="abil">
      <div><b><Glyph name="special" size={15} />{c.ability.name}</b><p>{c.ability.desc}</p><small className={d.ability.left > 0 ? 'down' : 'up'}>{d.ability.left > 0 ? `Ready in ${Math.ceil(d.ability.left)} s` : 'Ready'} · cooldown {c.ability.cooldown} s · {d.ability.uses >= 0 ? `${d.ability.uses} of ${c.ability.uses} uses left` : 'unlimited uses'}</small></div>
      <div><b><Glyph name="users" size={15} />{c.coop.name}</b><p>{c.coop.desc}</p><small className={d.coop.left > 0 ? 'down' : 'up'}>{d.coop.left > 0 ? `Ready in ${Math.ceil(d.coop.left)} s` : 'Ready'} · cooldown {c.coop.cooldown} s</small></div>
    </div>
  );
}

/** Live status of any racer. Read only: it never sends a command. */
export function StatusPanel() {
  const S = useGame('fast', 'detail', 'ui');
  const id = S.selected ?? S.me ?? 0, d = S.detail[id], f = S.latest[id], c = CHARACTERS[id];
  if (!d || !f) return null;
  const edge = S.map.edges[f[5]], node = d.atNode !== null ? S.map.nodes[d.atNode] : null, dest = S.map.nodes[edge.to], after = d.next !== null ? S.map.edges[d.next] : null, v = d.vehicle, at = S.order.indexOf(id);
  const go = (k: number) => S.ui({ selected: S.order[(at + k + 15) % 15], ...(S.watching ? { follow: S.order[(at + k + 15) % 15], director: false } : {}) });
  return (
    <Panel title={d.name} className="status" onClose={() => S.ui({ panel: null })} actions={<>
      <button className="icon-btn" onClick={() => go(-1)} title="Racer ahead" aria-label="Racer ahead"><Glyph name="chevron" size={18} style={{ transform: 'rotate(90deg)' }} /></button>
      <button className="icon-btn" onClick={() => go(1)} title="Racer behind" aria-label="Racer behind"><Glyph name="chevron" size={18} style={{ transform: 'rotate(-90deg)' }} /></button>
      <button className={cx('btn sm', S.compare.includes(id) && 'on')} onClick={() => { S.toggleCompare(id); }}><Glyph name="compare" size={14} />{S.compare.includes(id) ? 'In comparison' : 'Compare'}</button>
      {S.compare.length > 1 && <button className="btn sm" onClick={() => S.ui({ panel: 'compare' })}>Show comparison</button>}
      <button className="btn sm" onClick={() => S.ui({ ping: { x: f[0], y: f[1], at: performance.now() }, fullMap: true })}><Glyph name="checkpoint" size={14} />On map</button>
      <button className={cx('btn sm', S.mapFollow === id && 'on')} onClick={() => S.trackOnMap(S.mapFollow === id ? S.me : id)} title="Keep the minimap on this racer"><Glyph name="target" size={14} />{S.mapFollow === id ? 'Following' : 'Follow'}</button>
    </>}>
      <div className="st-top" data-testid="status" data-racer={id} style={{ '--c': c.color } as CSSProperties}>
        <Badge id={id} size={92} number={false} /><Figure id={id} pose={POSE_OF[ACTS[f[7]]] ?? 'idle'} dir={1} />
        <div className="st-id"><p className="st-title"><Bib id={id} />{c.title}<span className={cx('who', d.human ? 'hu' : 'ai')}>{d.human ? (d.ai ? 'Human, AI driving' : id === S.me ? 'You' : 'Human') : `AI, ${c.personality}`}</span></p><p className="st-act"><Glyph name="running" size={15} />{d.label}</p>
          <div className="st-prog"><i style={{ width: `${f[12] * 100}%`, background: c.color }} /><span>{(f[12] * 100).toFixed(1)}%</span></div></div>
        <div className="st-rank"><small>Rank</small><b>{ordinal(f[11])}</b><small>Level {d.level}</small></div>
      </div>
      <div className="st-grid">
        <section><h4>Where and what</h4>
          <dl>
            <dt>Location</dt><dd>{node ? node.name : edge.name.replace(/^Route .: /, '')}</dd>
            <dt>Region</dt><dd>{REGIONS[edge.region].name}, {TERRAIN[edge.terrain].name.toLowerCase()}</dd>
            <dt>Route</dt><dd>{d.route}</dd>
            <dt>Next stop</dt><dd>{d.finish !== null ? 'Golden Lighthouse reached' : node && after ? S.map.nodes[after.to].name : dest.name}{after && !node ? `, then ${after.name.replace(/^Route .: /, '')}` : ''}</dd>
            <dt>Position</dt><dd>{Math.round(f[0])}, {Math.round(f[1])}</dd>
            <dt>Speed</dt><dd>{speedKmh(f[4])}</dd>
            <dt>Travelled</dt><dd>{metres(d.distance)}</dd>
            <dt>Remaining</dt><dd>{d.finish !== null ? `Finished in ${exact(d.finish)}` : metres(f[13])}</dd>
            <dt>Plan</dt><dd>{d.finish !== null ? 'Finished' : d.ai ? STRATEGY_NAMES[d.strategy] : 'Decides for themselves'}</dd>
            <dt>Alliance</dt><dd>{d.allies.length ? d.allies.map((a) => <button key={a} className="chip" onClick={() => S.select(a)}><Badge id={a} size={16} number={false} />{S.detail[a]?.name}</button>) : 'Racing alone'}</dd>
          </dl></section>
        <section><h4>Condition</h4>
          <Bar label="Energy" glyph="energy" value={f[8]} kind="energy" /><Bar label="Stamina" glyph="stamina" value={f[9]} kind="wind" /><Bar label="Hunger" glyph="hunger" value={d.hunger} kind="hunger" /><Bar label="Hydration" glyph="hydration" value={d.hydration} kind="hydration" /><Bar label="Fatigue" glyph="fatigue" value={d.fatigue} kind="fatigue" /><Bar label="Morale" glyph="morale" value={d.morale} kind="morale" /><Bar label="Combat balance" glyph="balance" value={f[10]} kind="balance" /><Bar label="Experience" glyph="star" value={d.xp % 100} kind="xp" />
          <p className="st-line"><span><Glyph name="money" size={14} />{d.money} coins</span><span><Glyph name="weight" size={14} />{d.weight}/{d.carry} kg</span><span>Fight rating {d.combatScore}</span></p>
          {d.mods.length > 0 && <div className="mods">{d.mods.filter((m, i) => d.mods.findIndex((q) => q.label === m.label) === i).map((m, i) => <span key={m.key + i} className={m.good ? 'up' : 'down'}>{m.label} <i>{m.left}s</i></span>)}</div>}
        </section>
        <section className="tall"><h4>Attributes</h4><Attributes id={id} /></section>
        <section><h4>Vehicle</h4>
          {v ? <div className="veh-box"><img src={vehicleUrl(v.type)} alt={VEHICLES[v.type].name} /><div><b>{VEHICLES[v.type].name}</b>{d.ride !== null && <small>Passenger of {S.detail[d.ride]?.name}</small>}
            <dl><dt>Speed</dt><dd>{speedKmh(f[4])} of {speedKmh(v.topSpeed)}</dd><dt>Durability</dt><dd>{Math.round(v.dur)}/{v.maxDur}</dd>{VEHICLES[v.type].energy !== 'none' && <><dt>{VEHICLES[v.type].energy === 'battery' ? 'Battery' : 'Fuel'}</dt><dd>{Math.round(v.fuel * 100)}%</dd></>}<dt>{VEHICLES[v.type].kind === 'motor' ? 'Engine' : 'Drivetrain'}</dt><dd className={v.fault || v.dur / v.maxDur <= 0.3 ? 'down' : v.dur / v.maxDur > 0.6 ? 'up' : 'warn'}>{v.fault ? FAULTS[v.fault].name : v.dur / v.maxDur > 0.6 ? 'Good' : v.dur / v.maxDur > 0.3 ? 'Worn' : 'Poor'}</dd><dt>Breakdown risk</dt><dd>{(v.risk * 100).toFixed(1)}% per 100 m</dd><dt>Passengers</dt><dd>{v.passengers.length ? v.passengers.map((p) => S.detail[p]?.name).join(', ') : 'None'}</dd><dt>Storage</dt><dd>{v.storage ? `${v.cargo.length} of ${v.storage} slots` : 'None'}</dd></dl>{v.cargo.length > 0 && <div className="st-inv st-boot">{v.cargo.map((s, i) => <Slot key={i} s={s} extra="In the vehicle" />)}</div>}</div></div>
            : <p className="note">On foot{f[4] > 0.3 && d.finish === null ? `, moving at ${speedKmh(f[4])}` : ''}.</p>}
        </section>
        <section><h4>Inventory <small>{d.inv.length}/{d.slots} slots</small></h4>
          <div className="st-inv">{EQUIP_SLOTS.map((s) => { const e = d.equip[s]; return e ? <Slot key={s} s={e} extra="Equipped" /> : null; })}{d.inv.map((s, i) => <Slot key={i} s={s} />)}{!d.inv.length && !Object.values(d.equip).some(Boolean) && <p className="note">Travelling light.</p>}</div>
        </section>
        <section><h4>Abilities</h4><Abilities id={id} /></section>
        <section><h4>Reputation <small className={cx('rep', d.rep >= 15 ? 'up' : d.rep <= -15 && 'down')}>{repLabel(d.rep)}</small></h4>
          {d.ties.length ? <ul className="ties">{d.ties.map((q) => <li key={q.id}><button className="chip" onClick={() => S.select(q.id)}><Badge id={q.id} size={16} number={false} />{S.detail[q.id]?.name}</button><span className={q.rel > 0 ? 'up' : 'down'}>{feeling(q.rel)}</span>{q.last && <small>{TIE[q.last]}</small>}</li>)}</ul> : <p className="note">No strong feelings about anybody yet.</p>}
        </section>
        <JourneySection d={d} />
        <section className="wide"><h4>Recent activity</h4>
          <ol className="log">{[...d.log].reverse().map((l, i) => <li key={`${l.t}-${i}`}><time>{clock(l.t)}</time><Glyph name={LOG_GLYPH[l.kind]} size={14} /><span>{l.text}</span></li>)}{!d.log.length && <li className="note">The race has only just begun.</li>}</ol></section>
      </div>
    </Panel>
  );
}

const SLOT_GLYPH: Record<(typeof EQUIP_SLOTS)[number], string> = { feet: 'walking', body: 'person', hands: 'interact', gear: 'gear', back: 'bag' };
const pick = (v: number[], high = true) => (high ? Math.max(...v) : Math.min(...v));
export function ComparePanel() {
  const S = useGame('fast', 'detail', 'ui');
  const ids = S.compare.filter((i) => S.detail[i]);
  const row = (label: string, val: (i: number) => number, show: (v: number, i: number) => string = (v) => String(Math.round(v)), high = true, of = 0) => {
    const v = ids.map(val), b = pick(v, high);
    return <tr key={label}><th>{label}</th>{ids.map((i, k) => <td key={i} className={v[k] === b && new Set(v).size > 1 ? 'best' : ''}>{show(v[k], i)}{of > 0 && <i className="cmp-bar"><u style={{ width: `${Math.max(2, Math.min(100, (v[k] / of) * 100))}%`, background: CHARACTERS[i].color }} /></i>}</td>)}</tr>;
  };
  return (
    <Panel title="Compare racers" icon="compare" className="compare" onClose={() => S.ui({ panel: null })}>
      <div className="cmp-pick">{CHARACTERS.map((c) => <button key={c.id} className={cx(ids.includes(c.id) && 'on')} onClick={() => S.toggleCompare(c.id)} aria-pressed={ids.includes(c.id)} title={S.detail[c.id]?.name}><Badge id={c.id} size={32} /></button>)}<small>Pick up to four racers.</small></div>
      {ids.length > 0 && <table><thead><tr><th />{ids.map((i) => <th key={i} style={{ '--c': CHARACTERS[i].color } as CSSProperties}><div className="cmp-head"><Figure id={i} pose={POSE_OF[ACTS[S.latest[i][7]]] ?? 'idle'} dir={3} /><b><Bib id={i} /> {S.detail[i].name}</b></div></th>)}</tr></thead><tbody>
        {row('Rank', (i) => S.latest[i][11], (v) => ordinal(v), false)}{row('Remaining', (i) => S.latest[i][13], metres, false)}{row('Speed', (i) => S.latest[i][4], speedKmh)}{row('Energy', (i) => S.latest[i][8], undefined, true, 100)}{row('Fatigue', (i) => S.detail[i].fatigue, undefined, false)}{row('Coins', (i) => S.detail[i].money)}{row('Fight rating', (i) => S.detail[i].combatScore)}{row('Level', (i) => S.detail[i].level)}
        <tr><th>Doing</th>{ids.map((i) => <td key={i}>{S.detail[i].label}</td>)}</tr><tr><th>Vehicle</th>{ids.map((i) => <td key={i}>{S.detail[i].vehicle ? VEHICLES[S.detail[i].vehicle!.type].name : 'On foot'}</td>)}</tr>
        {ATTRS.map((a, k) => row(ATTR_LABEL[a], (i) => S.detail[i].base[k] + S.detail[i].temp[k], (v) => `${Math.max(1, Math.min(100, v))} ${gradeOf(Math.max(1, Math.min(100, v)))}`, true, 100))}
        {row('Obstacles cleared', (i) => S.detail[i].stats.obstacles)}{row('Fights won', (i) => S.detail[i].stats.combatWins)}{row('Team actions', (i) => S.detail[i].stats.coop)}
      </tbody></table>}
    </Panel>
  );
}

export function CharacterPanel() {
  const S = useGame('detail', 'ui');
  const id = S.watching ? S.follow ?? S.me ?? 0 : S.me!, d = S.detail[id], c = CHARACTERS[id];
  if (!d) return null;
  return (
    <Panel title={d.name} icon="person" className="character" onClose={() => S.ui({ panel: null })}>
      <div className="ch-top"><Figure id={id} pose="idle" dir={3} /><div><p><Bib id={id} /> {c.title}, level {d.level}</p><p>{c.bio}</p><p className="down">{c.weakness}</p></div></div>
      {id === S.me && d.points > 0 && <p className="callout">You have {d.points} enhancement point{d.points > 1 ? 's' : ''}. Each adds 5 to one attribute.</p>}
      <Attributes id={id} spend={id === S.me && S.inControl} />
      <h4>Abilities</h4><Abilities id={id} />
      {id === S.me && S.self?.speed && <><h4>What sets your speed right now</h4><p className="formula">{(['base', 'skill', 'vehicle', 'terrain', 'energy', 'weather', 'equipment', 'ability', 'pace', 'condition'] as const).map((k) => <span key={k}><small>{k}</small>{k === 'base' ? `${S.self!.speed![k].toFixed(1)} m/s` : `×${S.self!.speed![k].toFixed(2)}`}</span>)}<span className="sum"><small>total</small>{S.self.speed.total.toFixed(1)} m/s</span></p></>}
    </Panel>
  );
}

export function InventoryPanel() {
  const S = useGame('detail', 'ui');
  const id = S.watching ? S.follow ?? S.me ?? 0 : S.me!, d = S.detail[id], mine = S.inControl && id === S.me;
  if (!d) return null;
  const boot = d.vehicle, driving = !!boot && d.ride === null;
  return (
    <Panel title={mine ? 'Your pack' : `${d.name}'s pack`} icon="bag" className="inventory" onClose={() => S.ui({ panel: null })}>
      <p className="st-line"><span><Glyph name="weight" size={14} />{d.weight} of {d.carry} kg</span><span><Glyph name="bag" size={14} />{d.inv.length} of {d.slots} slots</span><span><Glyph name="money" size={14} />{d.money} coins</span></p>
      <h4>Wearing</h4>
      <ul className="inv-list">{EQUIP_SLOTS.map((s) => { const e = d.equip[s], it = e && ITEMS[e.item]; return <li key={s}>{it ? <><span className="slot full" style={{ borderColor: RARITY_COLOR[it.rarity] }}><ItemIcon name={it.icon} size={28} /></span><div><b>{it.name} {plus(e.lvl)}</b><small>{it.desc}</small></div>{mine && <button className="btn sm" onClick={() => S.send({ t: 'unequip', slot: s })}>Take off</button>}</> : <><span className="slot bare"><Glyph name={SLOT_GLYPH[s]} size={20} /></span><div><b>{s[0].toUpperCase() + s.slice(1)}</b><small>Nothing equipped</small></div></>}</li>; })}</ul>
      <h4>Carrying</h4>{mine && <Scrolls d={d} />}
      <ul className="inv-list">{d.inv.map((s, i) => { const it = ITEMS[s.item]; return <li key={i}><span className="slot full" style={{ borderColor: RARITY_COLOR[it.rarity] }}><ItemIcon name={it.icon} size={28} />{s.qty > 1 && <i>{s.qty}</i>}</span><div><b style={{ color: RARITY_COLOR[it.rarity] }}>{it.name} {plus(s.lvl)}</b><small>{it.desc}</small></div>{mine && useLabel(it.id, driving) && <button className="btn sm hot" disabled={(d.cds[it.id] ?? 0) > 0} onClick={() => S.send({ t: 'use', slot: i })}>{useLabel(it.id, driving)}</button>}{mine && driving && boot!.cargo.length < boot!.storage && <button className="btn sm" onClick={() => S.send({ t: 'stow', slot: i })}>Stow</button>}{mine && <button className="btn sm" onClick={() => S.send({ t: 'drop', slot: i })}>Drop</button>}</li>; })}{!d.inv.length && <li className="note">Nothing yet. Look for glowing items along the road.</li>}</ul>
      {boot && boot.storage > 0 && <><h4>In the {VEHICLES[boot.type].name.toLowerCase()} <small>{boot.cargo.length} of {boot.storage} slots</small></h4>
        <ul className="inv-list" data-testid="boot">{boot.cargo.map((s, i) => { const it = ITEMS[s.item]; return <li key={i}><Slot s={s} /><div><b style={{ color: RARITY_COLOR[it.rarity] }}>{it.name} {plus(s.lvl)}</b><small>{it.desc}</small></div>{mine && driving && <button className="btn sm hot" disabled={d.inv.length >= d.slots && !d.inv.some((q) => q.item === s.item)} onClick={() => S.send({ t: 'unstow', slot: i })}>Take out</button>}</li>; })}{!boot.cargo.length && <li className="note">Empty. What you put here weighs nothing on your back, but it stays with the vehicle.</li>}</ul></>}
    </Panel>
  );
}
