/** The last steps before a sound becomes a file: no offset, no silence, an even loudness and safe peaks. */
import { around, eq, fade, gain, hp, SR, type Buf } from './dsp';

/** Everything is brought to about the same loudness, so the volumes in the manifest can be compared with each other. */
const LOUD = { shot: -15, loop: -21 }, PEAK = 0.84;
export const db = (x: number): number => 20 * Math.log10(Math.max(1e-9, x));
export const top = (c: Buf[]): number => { let m = 0; for (const b of c) for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i])); return m; };
/** Loudness in decibels as an ear judges it: little bass, more presence, the loudest tenth of a second. Loops count as a whole. */
export function loudness(c: Buf[], whole: boolean): number {
  const w = c.map((b) => eq(hp(b, 90, 0.6), 3200, 0.5, 1.5)), n = Math.min(w[0].length, whole ? w[0].length : Math.round(SR * 0.1)); let best = 0, sum = 0;
  for (let i = 0; i < w[0].length; i++) { for (const b of w) sum += b[i] ** 2 / w.length; if (i >= n) for (const b of w) sum -= b[i - n] ** 2 / w.length; if (i >= n - 1) best = Math.max(best, sum); }
  return 10 * Math.log10(Math.max(1e-12, best / n));
}
export function master(raw: Buf | [Buf, Buf], loop: boolean): Buf[] {
  let c: Buf[] = Array.isArray(raw) ? raw : [raw];
  if (loop) c = c.map((b) => around(b, (d) => hp(d, 34)));
  else {
    c = c.map((b) => hp(b, 28)); const floor = top(c) * 0.0016; let end = 0, from = c[0].length;
    for (const b of c) { for (let i = b.length - 1; i > end; i--) if (Math.abs(b[i]) > floor) { end = i; break; } for (let i = 0; i < from; i++) if (Math.abs(b[i]) > floor) { from = i; break; } }
    c = c.map((b) => fade(b.slice(Math.max(0, from - 24), Math.min(b.length, end + 400)), 0.0006, 0.012));
  }
  const k = Math.min(10 ** (((loop ? LOUD.loop : LOUD.shot) - loudness(c, loop)) / 20), PEAK / Math.max(1e-6, top(c)));
  return c.map((b) => gain(b, k));
}
/** MP3 adds a little silence at both ends. A loop therefore gets more of itself on both sides, and the game repeats a stretch from the middle. */
export const ROLL = 0.15;
export const roll = (b: Buf): Buf => { const p = Math.round(ROLL * SR), o = new Float32Array(b.length + p * 2); o.set(b.subarray(b.length - p)); o.set(b, p); o.set(b.subarray(0, p), p + b.length); return o; };
