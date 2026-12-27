import type { MapEdge } from './types';

export interface Pose { x: number; y: number; tx: number; ty: number }

/** Position and unit tangent at distance s along an edge. */
export function poseAt(e: MapEdge, s: number, out: Pose = { x: 0, y: 0, tx: 1, ty: 0 }): Pose {
  const cum = e.cum;
  const n = cum.length;
  const d = s < 0 ? 0 : s > e.length ? e.length : s;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  const seg = cum[hi] - cum[lo] || 1;
  const t = (d - cum[lo]) / seg;
  const x0 = e.pts[lo * 2], y0 = e.pts[lo * 2 + 1], x1 = e.pts[hi * 2], y1 = e.pts[hi * 2 + 1];
  out.x = x0 + (x1 - x0) * t;
  out.y = y0 + (y1 - y0) * t;
  // The direction turns evenly from one corner of the line to the next. With a jump at every corner, whoever runs
  // beside the middle of the road would be thrown sideways there, the further out the more.
  const dx = (x1 - x0) / seg, dy = (y1 - y0) / seg;
  let ax = dx, ay = dy, bx = dx, by = dy;
  if (lo > 0) { const l = cum[lo] - cum[lo - 1] || 1; ax += (x0 - e.pts[lo * 2 - 2]) / l; ay += (y0 - e.pts[lo * 2 - 1]) / l; const k = Math.hypot(ax, ay) || 1; ax /= k; ay /= k; }
  if (hi < n - 1) { const l = cum[hi + 1] - cum[hi] || 1; bx += (e.pts[hi * 2 + 2] - x1) / l; by += (e.pts[hi * 2 + 3] - y1) / l; const k = Math.hypot(bx, by) || 1; bx /= k; by /= k; }
  const tx = ax + (bx - ax) * t, ty = ay + (by - ay) * t, k = Math.hypot(tx, ty);
  out.tx = k > 1e-6 ? tx / k : dx;
  out.ty = k > 1e-6 ? ty / k : dy;
  return out;
}

/** Starting places from left to right across the road, shuffled so that numbers next to each other do not stand together. */
export const GRID = 15, GRID_STEP = 1.7;
export const gridLane = (id: number): number => ((id * 7) % GRID) - (GRID - 1) / 2;
/** How far behind the line a racer is drawn at the start, in metres. Three rows, so that nobody hides behind the next one. All of them race from the line itself. */
export const gridRow = (id: number): number => (((id * 7) % GRID) % 3) * 1.5;

/** World position with a lateral offset that fades out near both ends so junctions join cleanly. */
export function worldPos(e: MapEdge, s: number, lat: number, out: Pose = { x: 0, y: 0, tx: 1, ty: 0 }): Pose {
  poseAt(e, s, out);
  // Everybody comes together at a junction, but not at the starting line.
  const fade = Math.min(1, 0.35 + (e.open ? e.length - s : Math.min(s, e.length - s)) / 14);
  const l = lat * Math.max(0.35, fade);
  out.x += -out.ty * l;
  out.y += out.tx * l;
  return out;
}

export function catmull(ctrl: number[][], step: number): number[] {
  const pts: number[] = [];
  const n = ctrl.length;
  const at = (i: number) => ctrl[Math.max(0, Math.min(n - 1, i))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const k = Math.max(1, Math.round(len / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t;
      for (let a = 0; a < 2; a++) {
        pts.push(0.5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3));
      }
    }
  }
  pts.push(ctrl[n - 1][0], ctrl[n - 1][1]);
  return pts;
}

export function cumulative(pts: number[]): number[] {
  const cum = [0];
  for (let i = 2; i < pts.length; i += 2) {
    cum.push(cum[cum.length - 1] + Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]));
  }
  return cum;
}
