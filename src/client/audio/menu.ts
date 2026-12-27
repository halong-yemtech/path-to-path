import type { AudioManager } from './engine';

/** Behind the menus: a quiet morning on the island, with birds, wind in the trees and now and then a car far away. */
export class MenuSound {
  private next = [2, 9, 16, 24]; private t = 0;
  constructor(private a: AudioManager, private random: () => number = Math.random) { a.ear.x = 0; a.ear.y = 0; a.ear.span = 34; a.surround(0, false); }
  update(dt: number): void {
    const a = this.a, r = this.random, due = (i: number, min: number, max: number) => { if (this.t < this.next[i]) return false; this.next[i] = this.t + min + r() * (max - min); return true; };
    this.t += dt; a.overview += (1 - a.overview) * Math.min(1, dt * 4);
    a.hold('menu', 'environment/menu');
    const at = (near: number, far: number) => { const w = r() * Math.PI * 2, d = near + r() * (far - near); return { x: Math.cos(w) * d, y: Math.sin(w) * d }; };
    if (due(0, 3, 9)) a.play('environment/bird', { at: at(14, 40), volume: 0.8 });
    if (due(1, 12, 26)) a.play('environment/gust', { at: at(10, 30), volume: 0.5 });
    if (due(2, 16, 34)) a.play('environment/rustle', { at: at(8, 22), volume: 0.6 });
    if (due(3, 28, 60)) a.play('environment/car-pass', { at: at(48, 66), volume: 0.8 });
  }
  dispose(): void { this.a.hush(0.8); }
}
