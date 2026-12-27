import { itemFacts } from './journey/facts';
import { createContext, useContext, useEffect, useReducer, useState, useSyncExternalStore, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import type { Attr } from '../../shared/data/attributes';
import { ITEMS, RARITY_COLOR } from '../../shared/data/items';
import { VEHICLES } from '../../shared/data/vehicles';
import type { Stake } from '../../shared/sim/types';
import { Glyph, ItemIcon } from '../art/icons';
import { portraitUrl } from '../art/portrait';
import type { Channel, GameStore } from '../session/store';
import { onSettings, settings } from '../settings';

const Ctx = createContext<GameStore | null>(null);
export const StoreProvider = Ctx.Provider;
/** Read the race store and re-render whenever one of the named channels changes. */
export function useGame(...channels: Channel[]): GameStore {
  const store = useContext(Ctx)!;
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const key = channels.join();
  useEffect(() => {
    const off = key.split(',').filter(Boolean).map((c) => store.subscribe(c as Channel, redraw));
    redraw();
    return () => off.forEach((f) => f());
  }, [store, key]);
  return store;
}
let settingsVersion = 0;
onSettings(() => { settingsVersion++; });
export function useSettings() { useSyncExternalStore(onSettings, () => settingsVersion); return settings; }

export const clock = (t: number): string => { const s = Math.max(0, Math.floor(t)); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
export const exact = (t: number): string => `${clock(t)}.${String(Math.floor((t % 1) * 100)).padStart(2, '0')}`;
export const metres = (m: number): string => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
export const ordinal = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export const level = (v: number) => (v > 60 ? 'good' : v > 30 ? 'mid' : 'low');
export const speedKmh = (v: number) => `${Math.round(v * 3.6)} km/h`;
export const ATTR_GLYPH: Record<Attr, string> = {
  speed: 'running', strength: 'training', stamina: 'stamina', intelligence: 'puzzle', combat: 'fighting', driving: 'driveschool', cycling: 'cycling', swimming: 'swimming',
  climbing: 'climbing', agility: 'sprinting', mechanical: 'repairing', survival: 'campsite', luck: 'dice', recovery: 'recovering', negotiation: 'negotiating',
};

export function Badge({ id, size = 26, number = true }: { id: number; size?: number; number?: boolean }) {
  const c = CHARACTERS[id];
  return (
    <span className="badge" style={{ width: size, height: size, '--c': c.color } as CSSProperties}>
      <img src={portraitUrl(id)} alt="" width={size} height={size} draggable={false} />
      {number && <b style={{ fontSize: Math.max(9, size * 0.36) }}>{id + 1}</b>}
    </span>
  );
}
export function Bib({ id }: { id: number }) { return <span className="bib" style={{ '--c': CHARACTERS[id].color } as CSSProperties}>{id + 1}</span>; }

export function Bar({ value, max = 100, kind, label, glyph, tip }: { value: number; max?: number; kind: string; label?: string; glyph?: string; tip?: string }) {
  const p = Math.max(0, Math.min(1, value / max));
  return (
    <div className="stat" title={tip} role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max}>
      {glyph && <Glyph name={glyph} size={14} />}
      {label && <span className="stat-l">{label}</span>}
      <span className={cx('bar', kind, p < 0.3 && kind !== 'xp' && kind !== 'fatigue' && 'low')}><i style={{ transform: `scaleX(${p})` }} /></span>
      <span className="stat-v">{Math.round(value)}</span>
    </div>
  );
}
export function Pips({ n, of = 5, kind }: { n: number; of?: number; kind: 'risk' | 'reward' }) {
  return <span className={cx('pips', kind)} aria-label={`${kind} ${n} of ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>;
}
export function Panel({ title, icon, onClose, children, className, actions }: { title: ReactNode; icon?: string; onClose: () => void; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cx('panel window', className)} role="dialog" aria-label={typeof title === 'string' ? title : undefined}>
      <header className="window-h">{icon && <Glyph name={icon} size={20} />}<h2>{title}</h2><div className="window-a">{actions}<button className="icon-btn" onClick={onClose} aria-label="Close" title="Close (Esc)"><Glyph name="close" size={18} /></button></div></header>
      <div className="window-b">{children}</div>
    </section>
  );
}

// --- Tooltip -------------------------------------------------------------------------
type Tip = { x: number; y: number; body: ReactNode } | null;
let showTip: (t: Tip) => void = () => undefined;
export function TipHost() {
  const [tip, set] = useState<Tip>(null);
  useEffect(() => { showTip = set; return () => { showTip = () => undefined; }; }, []);
  if (!tip) return null;
  const right = tip.x > window.innerWidth - 270, low = tip.y > window.innerHeight * 0.55;
  return <div className="tip" style={{ left: right ? undefined : tip.x + 14, right: right ? window.innerWidth - tip.x + 14 : undefined, top: low ? undefined : tip.y + 14, bottom: low ? window.innerHeight - tip.y + 14 : undefined }}>{tip.body}</div>;
}
export const hideTip = () => showTip(null);
export const tipProps = (body: () => ReactNode) => ({
  onMouseEnter: (e: MouseEvent) => showTip({ x: e.clientX, y: e.clientY, body: body() }),
  onMouseMove: (e: MouseEvent) => showTip({ x: e.clientX, y: e.clientY, body: body() }),
  onMouseLeave: hideTip,
});
/** Items start at level 1, so the first upgrade is "+1". */
export const plus = (lvl: number): string => (lvl > 1 ? `+${lvl - 1}` : '');
export function ItemTip({ id, lvl = 1, extra }: { id: string; lvl?: number; extra?: ReactNode }) {
  const d = ITEMS[id];
  return <div className="item-tip"><b style={{ color: RARITY_COLOR[d.rarity] }}>{d.name} {plus(lvl)}</b><em>{d.rarity} {d.kind === 'equip' ? `equipment, ${d.slot}` : d.kind}</em><p>{d.desc}</p><small>{d.weight} kg{d.cooldown ? `, ${d.cooldown} s cooldown` : ''}{d.useTime ? `, ${d.useTime} s to use` : ''}</small>{itemFacts(d).length > 0 && <small>{itemFacts(d).join('. ')}.</small>}{extra && <small className="tip-extra">{extra}</small>}</div>;
}
/** What clicking an item in the pack would do, or null when it only works by being carried. */
export function useLabel(id: string, driving: boolean): string | null {
  const d = ITEMS[id];
  if (d.kind === 'equip') return 'Wear';
  if (d.kind === 'book') return 'Read';
  if (d.kind === 'consumable') return 'Use';
  if (d.kind === 'part') return driving ? 'Fit' : null;
  return driving && ['repairkit', 'fuelcan', 'battery'].includes(id) ? 'Use' : null;
}
export const useHint = (id: string, driving: boolean): string => {
  const d = ITEMS[id], u = useLabel(id, driving);
  return u ? `Click to ${u === 'Wear' ? 'wear it' : u === 'Read' ? 'read it' : u === 'Fit' ? 'fit it to your vehicle' : 'use it'}` : d.kind === 'part' ? 'Get into a vehicle to fit it' : ['repairkit', 'fuelcan', 'battery'].includes(id) ? 'Needed when a vehicle breaks down' : 'Helps while you carry it';
};
export const repLabel = (n: number): string => (n >= 45 ? 'Admired' : n >= 15 ? 'Trusted' : n > -15 ? 'Unproven' : n > -45 ? 'Distrusted' : 'Notorious');
export function stakeLabel(s: Stake, vehicleName?: string): string { return s.k === 'item' ? ITEMS[s.item].name : s.k === 'money' ? `${s.amount} coins` : s.k === 'vehicle' ? vehicleName ?? 'vehicle' : 'nothing'; }
export const vehicleNameOf = (store: GameStore, id: number): string => {
  const v = store.world?.vehs.find((q) => q.id === id)?.type ?? store.detail.find((d) => d.vehicle?.id === id)?.vehicle?.type;
  return v ? VEHICLES[v].name.toLowerCase() : 'vehicle';
};
export { Glyph, ItemIcon };
