import { useEffect, useRef } from 'react';
import { CHARACTERS } from '../../shared/data/characters';
import { bakeCharacter, CELL_H, CELL_W, DIRS, POSE_FRAMES, type Pose } from '../art/character';
import { POSE_RATE } from '../art/poses';
import { cx } from './common';

const strips = new Map<string, HTMLCanvasElement>();
function strip(id: number, pose: Pose, dir: number): HTMLCanvasElement {
  const key = `${id}|${pose}|${dir}`; let c = strips.get(key);
  if (c) { strips.delete(key); strips.set(key, c); return c; }
  strips.set(key, (c = bakeCharacter(CHARACTERS[id].look, pose, dir, id + 1)));
  if (strips.size > 40) strips.delete(strips.keys().next().value!);
  return c;
}
/** The racer in full, moving the way they move on the island at this moment. */
export function Figure({ id, pose = 'run', dir = 1, turn = false, className }: { id: number; pose?: Pose; dir?: number; turn?: boolean; className?: string }) {
  const cv = useRef<HTMLCanvasElement>(null), want = useRef({ id, pose, dir });
  want.current = { id, pose, dir };
  useEffect(() => {
    const g = cv.current!.getContext('2d')!; let raf = 0, shown = '', from = performance.now();
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const w = want.current, t = still ? 0 : (now - from) / 1000, d = turn ? (w.dir + Math.floor(t / 1.6)) % DIRS : w.dir, f = Math.floor(t * POSE_RATE[w.pose]) % POSE_FRAMES[w.pose], key = `${w.id}|${w.pose}|${d}|${f}`;
      if (key === shown) return;
      shown = key;
      g.clearRect(0, 0, CELL_W, CELL_H); g.drawImage(strip(w.id, w.pose, d), f * CELL_W, 0, CELL_W, CELL_H, 0, 0, CELL_W, CELL_H);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [turn]);
  return <span className={cx('figure', className)}><canvas ref={cv} width={CELL_W} height={CELL_H} aria-hidden /></span>;
}
