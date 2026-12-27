import type { ItemDef } from '../../../shared/data/items';

/** Exact limits of an item: how long, how often, and what it does not go together with. */
export function itemFacts(d: ItemDef, qty = 0): string[] {
  const last = Math.max(0, ...(d.effects ?? []).map((e) => e.dur));
  return [
    last > 0 && last < 9000 && `Lasts ${last} s`,
    d.auto && 'Works by itself when it is needed',
    d.kind === 'tool' && !d.auto && (d.single ? 'Used up by helping once' : 'Can be used again and again'),
    d.kind === 'consumable' && (qty > 1 ? `${qty} uses left` : 'One use'),
    d.boost && `Only one ${{ speed: 'speed', fight: 'combat', body: 'body', mind: 'mind' }[d.boost]} boost works at a time`,
    d.rule?.replace(/\.$/, ''),
  ].filter(Boolean) as string[];
}
