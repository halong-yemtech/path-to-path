import { useState } from 'react';
import { ATTRS, ATTR_LABEL } from '../../shared/data/attributes';
import { ITEMS, RARITY_COLOR } from '../../shared/data/items';
import { REGIONS } from '../../shared/data/terrain';
import { TERRAIN, type RegionId, type TerrainId } from '../../shared/data/terrain';
import { VEHICLES } from '../../shared/data/vehicles';
import { COMBAT_ACTIONS, type CombatAction } from '../../shared/sim/types';
import type { CombatView, SelfView } from '../../shared/sim/view';
import { buildingPicture, obstaclePicture, roadPicture } from '../art/pictures';
import { vehicleUrl } from '../art/vehicles';
import type { GameStore } from '../session/store';
import { ATTR_GLYPH, Badge, clock, cx, Glyph, ItemIcon, ItemTip, metres, Pips, stakeLabel, tipProps, useGame, vehicleNameOf } from './common';
import { COMBAT_INFO, leaning, promptKind, respond, routesOf, SLOT_NAME, turnKeys, type Turn } from './controls';
import { Arrow, useInput } from './MovePad';

const TERRAIN_GLYPH: Record<string, string> = { asphalt: 'driving', cobble: 'market', dirt: 'walking', grass: 'trail', forest: 'exploring', dense: 'clearing', sand: 'sand', rocky: 'climbing', swamp: 'crossing', snow: 'snow', cave: 'cave', climb: 'climbing', river: 'swimming', steps: 'stairs' };

/** The decision card. The race never pauses while it is open. */
export function Prompt() {
  const S = useGame('self', 'detail', 'ui', 'fast');
  const kind = promptKind(S), s = S.self;
  // Observers, finished players and players on autopilot see the fight of the racer on screen, without buttons.
  if (!s || !S.inControl) { const id = S.watching ? S.follow : S.me, c = id === null ? undefined : S.combats.find((q) => q.a.includes(id) || q.b.includes(id)); return c ? <CombatCard S={S} c={c} view={id!} /> : null; }
  const task = S.latest[S.me!]?.[14] ?? -1, d = S.detail[S.me!];
  if (kind === 'combat') { const c = S.combats.find((q) => q.id === s.combat); return c ? <CombatCard S={S} s={s} c={c} view={S.me!} /> : null; }
  if (task >= 0) return <div className="panel prompt busy"><b>{d.label}</b><span className="bar task"><i style={{ transform: `scaleX(${task})` }} /></span></div>;
  if (kind === 'building') return <BuildingCard S={S} s={s} b={s.building!} />;
  if (kind === 'obstacle') return <ObstacleCard S={S} o={s.obstacle!} />;
  if (kind === 'junction') return <JunctionCard S={S} j={s.junction!} />;
  return null;
}

function JunctionCard({ S, j }: { S: GameStore; j: NonNullable<SelfView['junction']> }) {
  const [open, setOpen] = useState(true), list = routesOf(S), towards = (useInput(), j.chosen === null ? leaning(S) : null);
  return (
    <div className={cx('panel prompt', !open && 'mini')} data-testid="junction">
      <header><Glyph name="choosing" size={18} /><h3>{j.here ? `Choose a way out of ${j.name}` : `${j.name} in ${j.dist} m`}</h3>
        <span className="hint">{j.chosen !== null ? 'Route chosen. You can still change it.' : list.some((r) => r.slot !== null) ? 'Hold a direction, press a number, or click.' : 'Click a route or press its number.'}</span>
        <button className="icon-btn sm" onClick={() => setOpen(!open)} aria-label={open ? 'Collapse' : 'Expand'}><Glyph name="chevron" size={16} style={{ transform: open ? undefined : 'rotate(180deg)' }} /></button></header>
      <div className="routes">
        {list.map((r, i) => (
          <button key={r.edge} className={cx('route', r.edge === j.chosen && 'on', r.edge === towards && 'lean', r.edge === S.hoverEdge && 'hov')} onClick={() => S.send({ t: 'route', edge: r.edge })} onMouseEnter={() => S.ui({ hoverEdge: r.edge })} onMouseLeave={() => S.ui({ hoverEdge: null })} data-route={r.edge}>
            <span className="route-t pic" style={{ backgroundImage: `url(${roadPicture(r.terrain as TerrainId, r.region as RegionId)})` }}><kbd>{i + 1}</kbd><Way S={S} r={r} /><b>{r.name.replace(/^Route .: /, '')}</b></span>
            <span className="route-m"><Glyph name={TERRAIN_GLYPH[r.terrain]} size={14} /><span>{r.letter && j.routes.length === 5 && <><i className="long">Route </i>{r.letter}: </>}{TERRAIN[r.terrain as keyof typeof TERRAIN].name}</span></span>
            {open && <>
              <span className="route-n"><i title="Estimated time for you"><Glyph name="time" size={13} />{clock(r.seconds)}</i><i>{metres(r.length)}</i>{r.racers > 0 && <i title="Racers on this road"><Glyph name="users" size={13} />{r.racers}</i>}</span>
              <span className="route-p"><small>Risk</small><Pips n={r.risk} kind="risk" /><small>Reward</small><Pips n={r.reward} kind="reward" /></span>
              <span className="route-s">{r.services.length ? r.services.slice(0, 2).join(', ') : `${REGIONS[r.region as keyof typeof REGIONS].name}`}</span>
              <span className="route-tags">{r.best && <em className="up">Fastest for you</em>}{r.hidden && <em className="gold">Secret</em>}{r.losesVehicle && <em className="down">No vehicles</em>}{r.known.length > 0 && <em className="warn" title={r.known.join(', ')}>{r.known.length} obstacle{r.known.length > 1 ? 's' : ''} seen</em>}</span>
            </>}
          </button>
        ))}
      </div>
      {(j.buildings.length > 0 || j.closed.length > 0) && <footer>
        {j.buildings.length > 0 && <><span>Stop here first:</span>{j.buildings.map((b) => <button key={b.id} className={cx('chip', b.planned && 'on')} onClick={() => S.send({ t: 'visit', b: b.planned ? null : b.id })}><Glyph name={b.type} size={14} />{b.name}</button>)}</>}
        {j.closed.length > 0 && <span className="down">Closed: {j.closed.join(', ')}</span>}
      </footer>}
    </div>
  );
}

/** Which way a road goes, and the keys that take it. */
function Way({ S, r }: { S: GameStore; r: Turn }) {
  if (r.slot === null) return null;
  const { keys, angle } = turnKeys(S, r.slot);
  return <span className="way" title={`${SLOT_NAME[r.slot]}: hold ${keys.join(' and ')}`} aria-label={`${SLOT_NAME[r.slot]}, ${keys.join(' and ')}`}><Arrow angle={angle} />{keys.join('+')}</span>;
}

function ObstacleCard({ S, o }: { S: GameStore; o: NonNullable<SelfView['obstacle']> }) {
  return (
    <div className="panel prompt" data-testid="obstacle">
      <header className="pictured"><img src={obstaclePicture(o.type)} alt="" /><h3>{o.name}</h3><span className="hint">{o.desc}{o.fails > 0 ? ` Failed ${o.fails}×.` : ''}</span></header>
      <div className="routes">
        {o.options.map((p, i) => (
          <button key={p.id} className="route" disabled={!p.ok} onClick={() => S.send({ t: 'option', id: p.id })} title={p.why || (p.parts ? `Attribute ${Math.round(p.parts.attr)} against difficulty ${Math.round(p.parts.diff)}, equipment +${Math.round(p.parts.equipment)}, help +${Math.round(p.parts.cooperation)}` : undefined)}>
            <span className="route-t"><kbd>{i + 1}</kbd><b>{p.label}</b></span>
            <span className="route-m">{p.attr ? <><Glyph name={ATTR_GLYPH[p.attr]} size={14} />{ATTR_LABEL[p.attr]}</> : 'Always works'}</span>
            <span className="chance"><b className={p.chance >= 70 ? 'up' : p.chance >= 40 ? 'warn' : 'down'}>{Math.round(p.chance)}%</b><i title="Time"><Glyph name="time" size={13} />{Math.round(p.time)} s</i><i title="Energy"><Glyph name="energy" size={13} />{Math.round(p.energy)}</i>{p.cost > 0 && <i><Glyph name="money" size={13} />{p.cost}</i>}</span>
            <span className="route-tags">{!p.ok && <em className="down">{p.why}</em>}{p.item && <em className="up">{ITEMS[p.item]?.name ?? p.item}</em>}{p.helpers > 0 && <em className="up">{p.helpers} helping</em>}{p.clears && <em>Opens the road</em>}{p.foot && S.detail[S.me!].vehicle && <em className="down">Leave vehicle</em>}</span>
          </button>
        ))}
      </div>
      {o.assist.length > 0 && <footer><span>Already working on it:</span>{o.assist.map((a) => <button key={a} className="chip hot" onClick={() => S.send({ t: 'assist', target: a })}><Badge id={a} size={18} number={false} />Help {S.detail[a]?.name}</button>)}</footer>}
    </div>
  );
}

function BuildingCard({ S, s, b }: { S: GameStore; s: SelfView; b: NonNullable<SelfView['building']> }) {
  const [tab, setTab] = useState<'do' | 'buy' | 'veh' | 'sell'>('do'), [pick, setPick] = useState<string | null>(null);
  const d = S.detail[S.me!];
  void s;
  const tabs = [['do', 'Services', b.actions.length], ['buy', 'Shop', b.stock.length], ['veh', 'Vehicles', b.vehicles.length], ['sell', 'Sell', b.sell ? d.inv.length : 0]] as const;
  return (
    <div className="panel prompt building" data-testid="building">
      <header className="pictured"><img src={buildingPicture(b.type)} alt="" /><h3>{b.name}</h3><span className="hint">{b.desc}</span><span className="coins"><Glyph name="money" size={14} />{d.money}</span><button className="btn sm" onClick={() => S.send({ t: 'leave' })}>Back to the race</button></header>
      <nav data-snd="ui/switch">{tabs.filter((t) => t[2] > 0).map(([k, l, n]) => <button key={k} className={cx(tab === k && 'on')} onClick={() => setTab(k)}>{l}<i>{n}</i></button>)}</nav>
      {tab === 'do' && <div className="routes">{b.actions.map((a, i) => (
        <button key={a.id} className="route" disabled={!a.ok} data-no={/coin|money|afford/i.test(a.why ?? '') ? 'items/no-money' : undefined} title={a.why || a.desc} onClick={() => (a.choose ? setPick(pick === a.id ? null : a.id) : S.send({ t: 'do', act: a.id }))}>
          <span className="route-t"><kbd>{i + 1}</kbd><b>{a.label}</b></span><span className="route-d">{a.desc}</span>
          <span className="chance"><i><Glyph name="time" size={13} />{a.time} s</i><i><Glyph name="money" size={13} />{a.price || 'Free'}</i></span>{!a.ok && <span className="route-tags"><em className="down">{a.why}</em></span>}
        </button>))}</div>}
      {tab === 'do' && pick && <footer><span>Train:</span>{ATTRS.map((q) => <button key={q} className="chip" onClick={() => { S.send({ t: 'do', act: pick, arg: q }); setPick(null); }}><Glyph name={ATTR_GLYPH[q]} size={13} />{ATTR_LABEL[q]}</button>)}</footer>}
      {tab === 'buy' && <div className="stock">{b.stock.map((l) => { const it = ITEMS[l.item]; return <button key={l.item} className="stock-i" aria-disabled={l.price > d.money} data-no="items/no-money" onClick={() => l.price <= d.money && S.send({ t: 'buy', item: l.item })} style={{ borderColor: RARITY_COLOR[it.rarity] }} {...tipProps(() => <ItemTip id={l.item} />)}><ItemIcon name={it.icon} size={30} /><span><b>{it.name}</b><small>{l.price} coins, {l.qty} left</small></span></button>; })}</div>}
      {tab === 'veh' && <div className="stock">{b.vehicles.map((v) => <button key={v.id} className="stock-i veh" aria-disabled={v.price > d.money} data-no="items/no-money" onClick={() => v.price <= d.money && S.send({ t: 'buyveh', id: v.id })}><img src={vehicleUrl(v.type)} alt="" /><span><b>{VEHICLES[v.type].name}</b><small>{v.price} coins, condition {Math.round(v.dur * 100)}%</small></span></button>)}</div>}
      {tab === 'sell' && b.sell && <div className="stock">{d.inv.map((q, i) => { const it = ITEMS[q.item]; return <button key={i} className="stock-i" onClick={() => S.send({ t: 'sell', slot: i })} style={{ borderColor: RARITY_COLOR[it.rarity] }}><ItemIcon name={it.icon} size={30} /><span><b>{it.name}{q.qty > 1 ? ` ×${q.qty}` : ''}</b><small>Sell for {b.sell![i]} coins</small></span></button>; })}</div>}
    </div>
  );
}

/** A fight from the side of one racer. Without `s` it is read only. */
function CombatCard({ S, s, c, view }: { S: GameStore; s?: SelfView; c: CombatView; view: number }) {
  const mine = !!c.npc || c.a.includes(view);
  const side = (ids: number[]) => ids.map((i) => <div key={i} className="fighter"><Badge id={i} size={36} /><div><b>{S.detail[i]?.name}</b><span className="bar balance"><i style={{ transform: `scaleX(${Math.max(0, S.latest[i][10]) / 100})` }} /></span><small>{COMBAT_INFO[c.last[i] as CombatAction]?.label ?? 'Sizing up the opponent'}</small></div></div>);
  return (
    <div className="panel prompt combat" data-testid="combat">
      <header><Glyph name="fighting" size={18} /><h3>{c.kind === 'bandits' ? 'Bandit ambush' : c.kind === 'arena' ? 'Arena bout' : 'Contest'}</h3><span className="hint">{c.stake.k !== 'none' ? `At stake: ${stakeLabel(c.stake, c.stake.k === 'vehicle' ? vehicleNameOf(S, c.stake.id) : undefined)}. ` : ''}Next exchange in {Math.max(0, c.next).toFixed(1)} s</span></header>
      <div className="sides"><div>{side(mine ? c.a : c.b)}</div><b className="vs">VS</b><div>{c.npc ? <div className="fighter npc"><span className="npc-i"><Glyph name="fighting" size={20} /></span><div><b>{c.npc.name}{c.npc.count > 1 ? ` ×${c.npc.count}` : ''}</b><span className="bar balance"><i style={{ transform: `scaleX(${c.npc.balance / 100})` }} /></span><small>Looking for an opening</small></div></div> : side(mine ? c.b : c.a)}</div></div>
      {s && <div className="moves">{COMBAT_ACTIONS.filter((a) => a !== 'special' || s.special).map((a, i) => <button key={a} className={cx('move', s.acts === a && 'on')} onClick={() => S.send({ t: 'combat', act: a })} title={COMBAT_INFO[a].tip}><kbd>{i + 1}</kbd><Glyph name={COMBAT_INFO[a].glyph} size={17} /><b>{COMBAT_INFO[a].label}</b><small>{COMBAT_INFO[a].tip}</small></button>)}</div>}
      {c.log.length > 0 && <p className="fight-log">{c.log.slice(-2).join(' · ')}</p>}
    </div>
  );
}

/** Offers from other racers, answered with Y and N. */
export function Offers() {
  const S = useGame('self', 'detail');
  if (!S.self || !S.inControl) return null;
  const inbox = S.self.offers.filter((o) => o.to === S.me), sent = S.self.offers.filter((o) => o.from === S.me);
  if (!inbox.length && !sent.length) return null;
  const part = (p?: { item?: string; money?: number }) => [p?.item && ITEMS[p.item].name, p?.money ? `${p.money} coins` : ''].filter(Boolean).join(' and ') || 'nothing';
  const vehicleOf = (id: number) => { const v = S.detail[id]?.vehicle; return v ? VEHICLES[v.type].name.toLowerCase() : 'vehicle'; };
  const text = (o: (typeof inbox)[number]) => o.kind === 'ally' ? 'wants to form an alliance' : o.kind === 'ride' ? 'asks for a ride' : o.kind === 'swap' ? `wants to swap their ${vehicleOf(o.from)} for your ${vehicleOf(o.to)}` : o.kind === 'challenge' ? `challenges you for ${o.stake ? stakeLabel(o.stake, o.stake.k === 'vehicle' ? `your ${vehicleNameOf(S, o.stake.id)}` : undefined) : 'honour'}` : `offers ${part(o.give)} for ${part(o.want)}`;
  return (
    <div className="offers" aria-live="polite">
      {inbox.map((o, i) => <div key={o.id} className={cx('panel offer', o.kind === 'challenge' && 'challenge')}><Badge id={o.from} size={34} /><div><b>{S.detail[o.from]?.name}</b> {text(o)}<small>{o.kind === 'challenge' ? `The fight starts in ${Math.ceil(o.left)} s` : `${Math.ceil(o.left)} s left`}</small></div><button className="btn sm hot" onClick={() => respond(S, o, true)}>{o.kind === 'challenge' ? 'Fight' : 'Accept'}{i === 0 && <kbd>Y</kbd>}</button><button className="btn sm" onClick={() => respond(S, o, false)} title={o.kind === 'challenge' ? 'Hand over what is at stake and run on' : undefined}>{o.kind === 'challenge' ? 'Give it up' : 'Decline'}{i === 0 && <kbd>N</kbd>}</button></div>)}
      {sent.map((o) => <div key={o.id} className="panel offer sent"><Badge id={o.to} size={26} /><div>Waiting for {S.detail[o.to]?.name} to answer</div></div>)}
    </div>
  );
}
