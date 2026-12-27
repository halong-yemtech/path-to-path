import { Baker, canvas, shade } from './baker';

/** Animals of the island: one body plan with different measures, walking or grazing. */
export type Beast = 'boar' | 'deer' | 'sheep' | 'goat' | 'fox' | 'camel' | 'cow' | 'rabbit';
interface Plan { long: number; high: number; fat: [number, number]; leg: number; neck: [number, number]; head: number; snout: number; coat: string; under: string; feet: string }
const PLAN: Record<Beast, Plan> = {
  boar: { long: 7, high: 8.4, fat: [4.6, 5.6], leg: 1.3, neck: [4, 0], head: 3.4, snout: 4.4, coat: '#6b4b38', under: '#4c352a', feet: '#2b2024' },
  deer: { long: 7.4, high: 14, fat: [3.6, 4], leg: 0.95, neck: [4.6, 8.4], head: 2.3, snout: 3, coat: '#b5793f', under: '#e8d2ac', feet: '#4b3222' },
  sheep: { long: 6, high: 8.6, fat: [4.6, 4.8], leg: 1, neck: [3, 2.2], head: 2.4, snout: 2.4, coat: '#f1ead9', under: '#d8cfbb', feet: '#39323a' },
  goat: { long: 5.6, high: 9.6, fat: [3.4, 3.7], leg: 0.95, neck: [3.4, 4.8], head: 2.1, snout: 2.8, coat: '#dcd6ca', under: '#a89f92', feet: '#4a4048' },
  fox: { long: 5, high: 6, fat: [2.4, 2.7], leg: 0.8, neck: [2.8, 2.4], head: 2.1, snout: 2.8, coat: '#db7430', under: '#fbeedb', feet: '#33262a' },
  camel: { long: 8.6, high: 17, fat: [4.4, 4.8], leg: 1.25, neck: [7, 6.4], head: 2.4, snout: 3.6, coat: '#cfa164', under: '#b0824a', feet: '#7a5a38' },
  cow: { long: 8.6, high: 11.4, fat: [5, 5.2], leg: 1.35, neck: [4.4, 1.6], head: 2.9, snout: 3.4, coat: '#f4eee2', under: '#d9cdbd', feet: '#3a3036' },
  rabbit: { long: 2.6, high: 3.2, fat: [2.4, 2], leg: 0.7, neck: [1.8, 1.8], head: 1.7, snout: 1.2, coat: '#b69a7c', under: '#efe6d6', feet: '#8a7058' },
};
/** Draw a beast; frames 0-5 walk, 6-7 graze. */
export function beast(b: Baker, kind: Beast, f: number, x = 0, y = 0, k = 1): void {
  const P = PLAN[kind], graze = f > 5, ph = (f / 6) * 6.283, at = (u: number, v: number, z: number): [number, number, number] => [x + u * k, y + v * k, z * k], leg = (u: number, v: number, p: number) => {
    const a = graze ? 0 : Math.sin(p) * P.high * 0.24, up = graze ? 0 : Math.max(0, Math.cos(p)) * P.high * 0.12;
    b.limb(at(u, v, P.high), at(u + a * 0.4 + 0.3, v, P.high * 0.48 + up * 0.6), P.leg * 1.9 * k, P.leg * 1.1 * k, P.coat, -0.3).limb(at(u + a * 0.4 + 0.3, v, P.high * 0.48 + up * 0.6), at(u + a, v, 0.8 + up), P.leg * k, P.leg * 0.8 * k, kind === 'sheep' || kind === 'boar' ? P.feet : shadeOf(P.coat, -0.16), -0.2).ball(at(u + a + 0.3, v, 0.7 + up), P.leg * 0.95 * k, P.feet);
  };
  for (const v of [-1, 1]) { leg(-P.long * 0.86, v * P.fat[0] * 0.55, ph + (v > 0 ? 0 : 3.14)); leg(P.long * 0.8, v * P.fat[1] * 0.55, ph + (v > 0 ? 3.14 : 0)); }
  b.limb(at(-P.long, 0, P.high + 1), at(P.long, 0, P.high + 1.3), P.fat[0] * k, P.fat[1] * k, P.coat);
  if (kind === 'sheep') for (const [u, v, z, r] of [[-6, 0, 2, 3.4], [-3, -3, 4, 3], [-3, 3, 4, 3], [1, -3, 4.4, 3], [1, 3, 4.4, 3], [4.6, 0, 3.6, 3.2], [-1, 0, 5.4, 3], [-5, 2, 1, 3], [4, 3, 1, 2.8]]) b.ball(at(u, v, P.high + z - 1), r * k, P.coat, 0.6);
  if (kind === 'camel') b.limb(at(-1, 0, P.high + 3.6), at(0, 0, P.high + 8.6), 4 * k, 2 * k, P.coat, 0.2);
  if (kind === 'cow') for (const [u, v, z, r] of [[-4, 3.6, 2.6, 2.2], [2.4, 4, 1.4, 1.8], [-1, -3.4, 4.4, 2.1], [5, -2, 4.6, 1.7]]) b.ball(at(u, v, P.high + z), r * k, '#7a4a30', 1.4);
  const hx = P.long + P.neck[0], hz = graze ? 2.6 + P.head * 0.5 : P.high + P.neck[1] + 1.4 + Math.sin(ph * 2) * 0.3;
  b.limb(at(P.long * 0.86, 0, P.high + 2), at(hx, 0, hz), P.fat[1] * 0.66 * k, P.head * 0.86 * k, kind === 'camel' || kind === 'deer' ? shadeOf(P.coat, 0.06) : P.coat, 0.2);
  const face = kind === 'sheep' ? P.feet : P.coat, tx = hx + P.snout * (graze ? 0.5 : 0.94), tz = hz - P.snout * (graze ? 0.8 : 0.34);
  b.limb(at(hx, 0, hz), at(tx, 0, tz), P.head * k, P.head * 0.58 * k, face, 0.5).ball(at(tx + P.head * 0.45, 0, tz + 0.1), P.head * 0.3 * k, '#2a2024', 0.8);
  for (const v of [-1, 1]) {
    b.ball(at(hx + P.head * 0.72, v * P.head * 0.62, hz + P.head * 0.3), 0.55 * k, '#17131c', 1.6);
    if (kind === 'rabbit') b.limb(at(hx - 0.6, v * 0.7, hz + 1.2), at(hx - 1.8, v * 1.1, hz + 4.8), 0.7 * k, 0.5 * k, P.coat, 0.4); else b.limb(at(hx - P.head * 0.4, v * P.head * 0.7, hz + P.head * 0.6), at(hx - P.head * 0.9, v * P.head * 1.5, hz + P.head * (kind === 'fox' ? 1.7 : 0.8)), 0.75 * k, 0.4 * k, shadeOf(face, -0.1), 0.4);
    if (kind === 'deer') { const a = at(hx - 1, v * 0.9, hz + 1.8), c = at(hx - 3, v * 2.8, hz + 6.6), d = at(hx + 0.4, v * 3.8, hz + 9.6); b.limb(a, c, 0.5 * k, 0.45 * k, '#8a6a48', 0.4).limb(c, d, 0.45 * k, 0.28 * k, '#8a6a48', 0.4).limb(c, at(hx - 5, v * 3.2, hz + 9), 0.42 * k, 0.26 * k, '#8a6a48', 0.4).limb(at(hx - 2, v * 1.8, hz + 4.2), at(hx + 1.2, v * 2.4, hz + 5.6), 0.4 * k, 0.26 * k, '#8a6a48', 0.5); }
    if (kind === 'goat' || kind === 'cow') b.limb(at(hx - 0.6, v * 1, hz + 1.8), at(hx - (kind === 'goat' ? 3.4 : -0.6), v * (kind === 'goat' ? 1.5 : 3.2), hz + 4.4), 0.6 * k, 0.32 * k, '#8d8272', 0.4);
    if (kind === 'boar') b.limb(at(tx - 0.4, v * 1.7, tz - 0.6), at(tx + 0.9, v * 2.4, tz + 1.4), 0.5 * k, 0.24 * k, '#f6efdc', 1.2);
  }
  if (kind === 'boar') for (let i = 0; i < 6; i++) b.limb(at(-3 + i * 1.7, 0, P.high + 6 + Math.sin(i) * 0.3), at(-4 + i * 1.7, 0, P.high + 8), 0.55 * k, 0.2 * k, P.under, 0.6);
  if (kind === 'fox') { b.limb(at(-P.long - 1, 0, P.high + 1), at(-P.long - 6, Math.sin(ph) * 1.2, P.high + 0.4), 1.6 * k, 1.9 * k, P.coat, -0.2).ball(at(-P.long - 7.4, Math.sin(ph) * 1.4, P.high + 0.2), 1.4 * k, P.under, -0.1); b.ball(at(tx - 0.5, 0, tz - 0.6), 1.1 * k, P.under, 0.7); }
  else if (kind === 'deer' || kind === 'rabbit' || kind === 'goat') b.ball(at(-P.long - P.fat[0] * 0.9, 0, P.high + 2.4), (kind === 'rabbit' ? 1.1 : 1.3) * k, P.under, 0.2); else b.limb(at(-P.long - P.fat[0] * 0.8, 0, P.high + 2), at(-P.long - P.fat[0] - 0.8, Math.sin(ph) * 0.8, P.high - 3.4), 0.55 * k, 0.4 * k, P.coat);
}
const shadeOf = (h: string, k: number): string => { const m = shade(h, k).match(/\d+/g)!.map(Number); return `#${((1 << 24) | (m[0] << 16) | (m[1] << 8) | m[2]).toString(16).slice(1)}`; };

export const BEAST_CELL = 132, BEAST_FRAMES = 8, BEAST_FOOT = 0.78;
export function bakeBeast(kind: Beast, yaw: number): HTMLCanvasElement {
  const [c, g] = canvas(BEAST_CELL * BEAST_FRAMES, BEAST_CELL);
  for (let f = 0; f < BEAST_FRAMES; f++) { const b = new Baker(g, (f + 0.42) * BEAST_CELL + (Math.cos(yaw) < 0 ? BEAST_CELL * 0.16 : 0), BEAST_CELL * BEAST_FOOT, 2.6, yaw); beast(b, kind, f === 7 ? 6 : f); b.render(1.7); }
  return c;
}
