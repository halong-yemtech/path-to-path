import { useState } from 'react';
import { EQUIP_SLOTS, ITEMS, RARITY_COLOR } from '../../shared/data/items';
import { VEHICLES } from '../../shared/data/vehicles';
import { keyName } from '../keys';
import type { GameStore } from '../session/store';
import { Badge, cx, Glyph, ItemIcon, ItemTip, plus, stakeLabel, tipProps, useGame, useHint, useLabel, vehicleNameOf } from './common';
import { promptKind } from './controls';
import { Offers } from './Prompts';

const SLOT_GLYPH = { feet: 'walking', body: 'person', hands: 'interact', gear: 'gear', back: 'bag' } as const;

/** Lower centre: equipment and pack. Observers see the pack of the racer they follow, read only. */
export function InventoryBar() {
  const S = useGame('detail', 'self', 'ui');
  const id = S.watching ? S.follow ?? S.selected ?? 0 : S.me!, d = S.detail[id];
  if (!d) return null;
  const mine = S.canAct && id === S.me, keys = mine && (!S.inControl || promptKind(S) === null), driving = !!d.vehicle && d.ride === null, boot = driving && d.vehicle!.storage ? d.vehicle! : null;
  return (
    <section className="panel inv" aria-label="Inventory">
      <button className={cx('icon-btn jn-open', S.panel === 'journal' && 'on')} onClick={() => S.ui({ panel: S.panel === 'journal' ? null : 'journal' })} title={`Journal: people, stories and finds (${keyName('journal')})`} aria-label="Journal"><Glyph name="story" size={18} /></button>
      <div className="inv-eq">
        {EQUIP_SLOTS.map((s) => { const e = d.equip[s], it = e && ITEMS[e.item]; return <button key={s} className={cx('slot eq', it && 'full')} disabled={!mine || !it} style={it ? { borderColor: RARITY_COLOR[it.rarity] } : undefined} onClick={() => S.send({ t: 'unequip', slot: s })} {...(it ? tipProps(() => <ItemTip id={it.id} lvl={e.lvl} extra={mine ? 'Click to take it off' : undefined} />) : { title: `${s}: empty` })}>{it ? <ItemIcon name={it.icon} size={24} /> : <Glyph name={SLOT_GLYPH[s]} size={15} />}{e && e.lvl > 1 && <i>{plus(e.lvl)}</i>}</button>; })}
      </div>
      <div className="inv-pack">
        {Array.from({ length: Math.max(d.slots, d.inv.length) }, (_, i) => {
          const s = d.inv[i], it = s && ITEMS[s.item], cd = it ? d.cds[it.id] ?? 0 : 0;
          return (
            <button key={i} className={cx('slot', it && 'full', i >= d.slots && 'over')} disabled={!it || !mine || cd > 0} style={it ? { borderColor: RARITY_COLOR[it.rarity] } : undefined}
              onClick={() => { if (!useLabel(it!.id, driving)) return; S.send({ t: 'use', slot: i }); }} aria-label={it ? it.name : 'Empty slot'}
              {...(it ? tipProps(() => <ItemTip id={it.id} lvl={s.lvl} extra={mine ? S.self?.j?.blocks[i] || useHint(it.id, driving) : undefined} />) : {})}>
              {it && <ItemIcon name={it.icon} size={28} />}
              {s && s.qty > 1 && <i>{s.qty}</i>}
              {i < 9 && keys && it && <kbd>{i + 1}</kbd>}
              {cd > 0 && <em style={{ height: `${Math.min(100, (cd / (it!.cooldown || cd)) * 100)}%` }}>{Math.ceil(cd)}</em>}
            </button>
          );
        })}
      </div>
      {boot && <button className="inv-boot" onClick={() => S.ui({ panel: 'inventory' })} title={`Storage of the ${VEHICLES[boot.type].name.toLowerCase()}: ${boot.cargo.map((q) => ITEMS[q.item].name).join(', ') || 'empty'}`}><Glyph name="driving" size={14} />{boot.cargo.length}/{boot.storage}</button>}
      <div className={cx('inv-w', d.weight > d.carry && 'low')} title="Weight carried and what you can carry before slowing down"><Glyph name="weight" size={14} />{d.weight}<small>/{d.carry} kg</small></div>
    </section>
  );
}

/** Something from the pack that would do the other racer good right now. */
function snack(inv: { item: string }[], q: { hunger: number; hydration: number }): string | null {
  const has = (k: 'hunger' | 'hydration') => inv.find((s) => (ITEMS[s.item].restore?.[k] ?? 0) > 0)?.item ?? null;
  return (q.hydration < 60 && has('hydration')) || (q.hunger < 60 && has('hunger')) || null;
}
/** Nearby racers with everything you can offer them or demand from them. */
export function Social({ pop, close }: { pop: 'coop' | 'fight'; close: () => void }) {
  const S = useGame('self', 'detail');
  const [trade, setTrade] = useState<number | null>(null);
  const s = S.self!, me = S.detail[S.me!];
  const list = s.near.filter((n) => S.detail[n.id]);
  return (
    <div className="panel social">
      <header><h3>{pop === 'fight' ? 'Challenge a rival' : 'Work together'}</h3><button className="icon-btn sm" onClick={close} aria-label="Close"><Glyph name="close" size={14} /></button></header>
      <Offers />
      {pop === 'fight' && s.challengeLeft > 0 && <p className="note">You can challenge again in {s.challengeLeft} s.</p>}
      {pop === 'fight' && s.fights.map((f) => <button key={f} className="btn sm" onClick={() => { S.send({ t: 'joinfight', id: f }); close(); }}><Glyph name="fighting" size={14} />Join the fight next to you</button>)}
      {!list.length && <p className="note">Nobody is within reach. Catch up with somebody first.</p>}
      <ul>
        {list.map((n) => {
          const q = S.detail[n.id], food = snack(me.inv, q);
          return (
            <li key={n.id}>
              <div className="soc-h"><button className="plain" onClick={() => S.select(n.id)}><Badge id={n.id} size={28} /></button><b>{q.name}</b><small>{n.dist} m · {n.allied ? 'ally' : n.rel > 25 ? 'friendly' : n.rel < -25 ? 'hostile' : 'neutral'}</small></div>
              {pop === 'fight' ? (
                n.block ? <p className="note">{n.block}</p> : !n.stakes.length ? <p className="note">Has nothing worth fighting for right now.</p> :
                  <div className="soc-b">{n.stakes.map((k, i) => <button key={i} className="btn sm" onClick={() => { S.send({ t: 'challenge', target: n.id, stake: k }); close(); }}>For {stakeLabel(k, k.k === 'vehicle' ? `the ${vehicleNameOf(S, k.id)}` : undefined)}</button>)}</div>
              ) : (
                <div className="soc-b">
                  {n.canAlly && <button className="btn sm" onClick={() => S.send({ t: 'ally', target: n.id })}>Propose alliance</button>}
                  {n.aid && <button className="btn sm hot" onClick={() => S.send({ t: 'aid', target: n.id })}>Help recover</button>}
                  {n.assist && <button className="btn sm hot" onClick={() => S.send({ t: 'assist', target: n.id })}>Assist here</button>}
                  {n.ride && <button className="btn sm" onClick={() => S.send({ t: 'ride', target: n.id })}>Ask for a ride</button>}
                  {n.swap && <button className="btn sm" onClick={() => S.send({ t: 'swap', target: n.id })} title={`Your ${VEHICLES[me.vehicle!.type].name.toLowerCase()} for their ${VEHICLES[q.vehicle!.type].name.toLowerCase()}`}>Swap vehicles</button>}
                  {n.tell > 0 && <button className="btn sm" onClick={() => S.send({ t: 'guide', target: n.id })} title="Tell them about hidden trails and obstacles ahead. They will remember it.">Share {n.tell} finding{n.tell > 1 ? 's' : ''}</button>}
                  {food && <button className="btn sm" onClick={() => S.send({ t: 'trade', target: n.id, give: { item: food }, want: {} })}>Give {ITEMS[food].name.toLowerCase()}</button>}
                  <button className="btn sm" onClick={() => setTrade(trade === n.id ? null : n.id)}>Trade</button>
                  {trade === n.id && <Trade S={S} id={n.id} done={() => setTrade(null)} />}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {pop === 'coop' && me.allies.length > 0 && <div className="soc-ally"><span>Allied with {me.allies.map((a) => S.detail[a]?.name).join(', ')}</span><button className="btn sm" onClick={() => S.send({ t: 'unally' })}>Leave alliance</button></div>}
    </div>
  );
}
function Trade({ S, id, done }: { S: GameStore; id: number; done: () => void }) {
  const me = S.detail[S.me!], q = S.detail[id];
  const [give, setGive] = useState(''), [gm, setGm] = useState(0), [want, setWant] = useState(''), [wm, setWm] = useState(0);
  const ok = give || gm || want || wm;
  return (
    <form className="trade" onSubmit={(e) => { e.preventDefault(); S.send({ t: 'trade', target: id, give: { item: give || undefined, money: gm }, want: { item: want || undefined, money: wm } }); done(); }}>
      <label>You give<select value={give} onChange={(e) => setGive(e.target.value)}><option value="">No item</option>{me.inv.map((s, i) => <option key={i} value={s.item}>{ITEMS[s.item].name}</option>)}</select></label>
      <label>and coins<input type="number" min={0} max={me.money} value={gm} onChange={(e) => setGm(Math.max(0, Math.min(me.money, Number(e.target.value) || 0)))} /></label>
      <label>You get<select value={want} onChange={(e) => setWant(e.target.value)}><option value="">No item</option>{q.inv.map((s, i) => <option key={i} value={s.item}>{ITEMS[s.item].name}</option>)}</select></label>
      <label>and coins<input type="number" min={0} max={q.money} value={wm} onChange={(e) => setWm(Math.max(0, Math.min(q.money, Number(e.target.value) || 0)))} /></label>
      <button className="btn sm hot" disabled={!ok}>Make the offer</button>
    </form>
  );
}
