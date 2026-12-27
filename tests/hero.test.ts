import { describe, expect, it } from 'vitest';
import { halve, shade, sheet, unit, type V } from '../scripts/hero/core';
import { glb } from '../scripts/hero/glb';
import { MOODS } from '../scripts/hero/head';
import { moves } from '../scripts/hero/moves';
import { ANKLE, B, BONES, swapSide } from '../scripts/hero/rig';

const names = Object.keys(MOODS), clips = moves(names);
type Q = number[];
const mulQ = (a: Q, b: Q): Q => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const spin = (q: Q, v: number[]): V => { const [x, y, z] = mulQ(mulQ(q, [...v, 0]), [-q[0], -q[1], -q[2], q[3]]); return [x, y, z]; };
/** Where a bone is in one picture of a movement, counted from the hips as any 3D program does it. */
function place(c: (typeof clips)[number], frame: number, bone: number): { p: V; q: Q } {
  const k = c.turns[bone], q = k.q[Math.min(frame, k.q.length - 1)], b = BONES[bone]; if (b.parent < 0) return { p: c.hips!.p[frame], q };
  const w = place(c, frame, b.parent), o = BONES[b.parent].at, r = spin(w.q, [b.at[0] - o[0], b.at[1] - o[1], b.at[2] - o[2]]); return { p: [w.p[0] + r[0], w.p[1] + r[1], w.p[2] + r[2]], q: mulQ(w.q, q) };
}

describe('the 3D model of Alex', () => {
  it('has the skeleton of a human with every finger, the same on both sides', () => {
    expect(new Set(BONES.map((b) => b.name)).size).toBe(BONES.length);
    for (const n of ['Hips', 'Spine', 'Neck', 'Head', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase']) expect(B[n], n).toBeGreaterThanOrEqual(0);
    for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (const j of [1, 2, 3]) expect(B[`RightHand${f}${j}`], f).toBeGreaterThan(0);
    BONES.forEach((b, i) => { expect(b.parent).toBeLessThan(i); if (!b.name.startsWith('Left')) return; const o = BONES[swapSide(i)]; expect(o.at[0]).toBeCloseTo(-b.at[0]); expect(o.at[1]).toBeCloseTo(b.at[1]); });
  });
  it('knows the six expressions of the reference sheet', () => { for (const m of ['happy', 'determined', 'exhausted', 'angry', 'surprised', 'confident', 'blink']) expect(names).toContain(m); });
  it('moves in closed loops with clean turns', () => {
    expect(clips.map((c) => c.name)).toEqual(['Idle', 'Run', 'Sprint', 'Cheer', 'OutOfBreath']);
    for (const c of clips) {
      expect(Object.keys(c.turns)).toHaveLength(BONES.length); expect(c.mood!.w.every((w) => w.length === names.length && w.every((x) => x >= 0 && x <= 1.001))).toBe(true);
      for (const k of Object.values(c.turns)) { for (const q of k.q) expect(Math.hypot(...q)).toBeCloseTo(1, 5); const a = k.q[0], b = k.q[k.q.length - 1]; expect(Math.abs(a.reduce((s, x, i) => s + x * b[i], 0)), c.name).toBeGreaterThan(0.9995); }
    }
  });
  it('never sinks into the ground, and stands on it when it should', () => {
    for (const c of clips) {
      const low = c.hips!.t.map((_, f) => Math.min(...['Left', 'Right'].flatMap((s) => { const foot = place(c, f, B[`${s}Foot`]), toe = place(c, f, B[`${s}ToeBase`]), m = s === 'Left' ? 1 : -1, heel = spin(foot.q, [m * -0.0005, -ANKLE[1], -0.053]), tip = spin(toe.q, [m * 0.004, -0.014, 0.088]); return [foot.p[1] + heel[1], toe.p[1] + tip[1]]; })));
      expect(Math.min(...low), c.name).toBeGreaterThan(-0.02); expect(Math.min(...low), c.name).toBeLessThan(0.02);
      if (c.name === 'Idle' || c.name === 'OutOfBreath') expect(Math.max(...low), c.name).toBeLessThan(0.01); else expect(Math.max(...low), `${c.name} flies`).toBeGreaterThan(0.012);
    }
  });
  it('is written as a file other programs can read', async () => {
    const ball = sheet('ball', 'skin', 24, 12, (u, v) => { const a = u * Math.PI * 2, b = v * Math.PI; return [Math.sin(b) * Math.cos(a) * 0.1, 1.6 + Math.cos(b) * 0.1, Math.sin(b) * Math.sin(a) * 0.1]; }, (p) => unit([p[0], p[1] - 1.6, p[2]]));
    ball.paint = () => ({ c: [0.8, 0.5, 0.4], rough: 0.5 }); ball.skin = ball.pos.map(() => [[B.Head, 0.75], [B.Neck, 0.25]]); await shade([ball], 8); expect(ball.ao.every((a) => a > 0.95)).toBe(true); expect(halve(ball).tri.length).toBeLessThan(ball.tri.length / 3);
    const { file } = glb([ball], [{ name: 'skin', size: 128 }], clips, names, 'Test'), j = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
    expect(file.toString('latin1', 0, 4)).toBe('glTF'); expect(file.readUInt32LE(8)).toBe(file.length); expect(j.skins[0].joints).toHaveLength(BONES.length); expect(j.animations).toHaveLength(clips.length);
    for (const v of j.bufferViews) expect(v.byteOffset + v.byteLength).toBeLessThanOrEqual(j.buffers[0].byteLength);
  });
});
