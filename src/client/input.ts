import type { Action } from './keys';

export type Dir = 'forward' | 'back' | 'left' | 'right';
export const DIRS4: Dir[] = ['forward', 'left', 'right', 'back'];
export const isDir = (a: string | null): a is Dir => a === 'forward' || a === 'back' || a === 'left' || a === 'right';
const clamp1 = (v: number): number => (v > 0.01 ? 1 : v < -0.01 ? -1 : 0);

/**
 * Everything the player holds at this moment, whatever it is held with: keys, mouse, one finger or three. The race hears
 * one direction, and the buttons on the screen light up from the same place, so both always tell the same story.
 */
export class Input {
  /** Direction keys that are down. */
  private keys = new Set<Dir>();
  /** Keys that were down when the player pressed stop. They count again once they have been let go. */
  private muted = new Set<Dir>();
  /** Buttons that are held with a pointer, by pointer. */
  private points = new Map<number, { x: number; y: number }>();
  /** Actions whose key or button is down, only to light up the buttons. */
  private downs = new Map<Action, number>();
  private subs = new Set<() => void>();
  private rev = 0;
  /** Direction last told, so that nothing is said twice. */
  private told = '0,0';
  onDirection: ((x: number, y: number) => void) | null = null;

  subscribe = (f: () => void): (() => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  version = (): number => this.rev;
  private changed(): void {
    const { x, y } = this.direction, now = `${x},${y}`;
    if (now !== this.told) { this.told = now; this.onDirection?.(x, y); }
    this.rev++; this.subs.forEach((f) => f());
  }

  /** The sum of everything held. Opposite directions cancel each other out. */
  get direction(): { x: number; y: number } {
    let x = 0, y = 0;
    for (const k of this.keys) if (!this.muted.has(k)) { x += k === 'right' ? 1 : k === 'left' ? -1 : 0; y += k === 'forward' ? 1 : k === 'back' ? -1 : 0; }
    for (const p of this.points.values()) { x += p.x; y += p.y; }
    return { x: clamp1(x), y: clamp1(y) };
  }
  /** Whether a button should be lit. */
  held(a: Action): boolean {
    if (!isDir(a)) return (this.downs.get(a) ?? 0) > 0;
    if (this.keys.has(a) && !this.muted.has(a)) return true;
    for (const p of this.points.values()) if ((a === 'right' && p.x > 0) || (a === 'left' && p.x < 0) || (a === 'forward' && p.y > 0) || (a === 'back' && p.y < 0)) return true;
    return false;
  }

  key(d: Dir, down: boolean): void { if (down) { if (this.keys.has(d)) return; this.keys.add(d); } else { this.muted.delete(d); if (!this.keys.delete(d)) return; } this.changed(); }
  /** A pointer is on a part of the pad that stands for a direction. The middle is neither here nor there: 0, 0. */
  point(id: number, x: number, y: number): void { const p = this.points.get(id); if (p && p.x === x && p.y === y) return; this.points.set(id, { x, y }); this.changed(); }
  lift(id: number): void { if (this.points.delete(id)) this.changed(); }
  press(a: Action, down: boolean): void { const n = (this.downs.get(a) ?? 0) + (down ? 1 : -1); if (n > 0) this.downs.set(a, n); else this.downs.delete(a); this.changed(); }

  /** The stop button: whatever is held means nothing until it is pressed again. */
  stop(): void { for (const k of this.keys) this.muted.add(k); this.points.clear(); this.changed(); }
  /** Pointers go, keys stay. For windows that open over the pad. */
  dropPointers(): void { if (this.points.size) { this.points.clear(); this.changed(); } }
  /** The page lost the keyboard, or something covers the race: nobody holds anything any more. */
  clear(): void { this.keys.clear(); this.muted.clear(); this.points.clear(); this.downs.clear(); this.changed(); }
}
export const input = new Input();
