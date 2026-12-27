import { ATTRS, ATTR_LABEL } from '../../../shared/data/attributes';
import { ITEMS } from '../../../shared/data/items';
import type { RacerDetail } from '../../../shared/sim/view';
import { ATTR_GLYPH, Glyph, useGame } from '../common';

/** A mastery scroll asks what it should teach. */
export function Scrolls({ d }: { d: RacerDetail }) {
  const S = useGame('detail'), slot = d.inv.findIndex((s) => ITEMS[s.item].hook === 'mastery');
  if (slot < 0) return null;
  return <div className="jn-scroll" data-testid="scroll"><b className="jn-h5">{ITEMS[d.inv[slot].item].name}: choose what to learn, +5</b><div className="route-tags">{ATTRS.map((a) => <button key={a} className="chip" onClick={() => S.send({ t: 'use', slot, arg: a })}><Glyph name={ATTR_GLYPH[a]} size={14} />{ATTR_LABEL[a]}</button>)}</div></div>;
}
