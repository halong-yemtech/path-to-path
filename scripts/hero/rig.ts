/** The skeleton: names and joints as most tools expect them of a human. Left is the side of the character, +X. */
import { add, unit, sub, type Part, type V } from './core';

/** The head sits this much lower on the neck than it was sculpted. */
const DROP = 0.016;
export const settle = (p: V): V => [p[0], p[1] - DROP * Math.min(1, Math.max(0, (p[1] - 1.43) / 0.075)), p[2]];
/** Sets parts that were sculpted with the head on their lower place. The paint still sees them where they were sculpted. */
export function lower(parts: Part[]): Part[] {
  for (const p of parts) {
    p.pos = p.pos.map(settle); for (const m of Object.values(p.morphs)) m.pos = m.pos.map(settle);
    const paint = p.paint; if (paint) p.paint = (s) => { let y = s.p[1]; for (let i = 0; i < 4; i++) y = s.p[1] + DROP * Math.min(1, Math.max(0, (y - 1.43) / 0.075)); return paint({ ...s, p: [s.p[0], y, s.p[2]] }); };
  }
  return parts;
}
const S: [name: string, parent: string, at: V][] = [['Hips', '', [0, 0.935, 0]], ['Spine', 'Hips', [0, 1.02, -0.004]], ['Spine1', 'Spine', [0, 1.125, -0.012]], ['Spine2', 'Spine1', [0, 1.235, -0.018]], ['Neck', 'Spine2', [0, 1.4, -0.024]], ['Head', 'Neck', settle([0, 1.505, -0.01])], ['LeftEye', 'Head', settle([0.0437, 1.6315, 0.0716])], ['RightEye', 'Head', settle([-0.0437, 1.6315, 0.0716])]];
/** The left arm hangs away from the body, a little bent, with the palm towards the thigh. */
export const SHOULDER: V = [0.176, 1.352, -0.018], ELBOW: V = [0.332, 1.148, -0.03], WRIST: V = [0.452, 0.962, 0.004];
const dirHand = unit(sub(WRIST, ELBOW));
const side = (l: [string, string, V][]): [string, string, V][] => [...l.map(([n, p, a]): [string, string, V] => [`Left${n}`, /^(Spine2|Hips)$/.test(p) ? p : `Left${p}`, a]), ...l.map(([n, p, a]): [string, string, V] => [`Right${n}`, /^(Spine2|Hips)$/.test(p) ? p : `Right${p}`, [-a[0], a[1], a[2]]])];
/** Frame of the hand: along the fingers, towards the thumb, out of the back of the hand. */
export const HAND = (() => { const y = dirHand, z = unit([-0.12, 0.05, 1] as V), out = unit([y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]] as V), thumb: V = unit([out[1] * y[2] - out[2] * y[1], out[2] * y[0] - out[0] * y[2], out[0] * y[1] - out[1] * y[0]] as V); return { y, thumb, back: [-out[0], -out[1], -out[2]] as V }; })();
export const inHand = (along: number, thumb: number, back: number): V => add(WRIST, [HAND.y[0] * along + HAND.thumb[0] * thumb + HAND.back[0] * back, HAND.y[1] * along + HAND.thumb[1] * thumb + HAND.back[1] * back, HAND.y[2] * along + HAND.thumb[2] * thumb + HAND.back[2] * back]);
/** Joints of each finger, from the knuckle to the tip, in the frame of the hand, and the thickness at each. */
export const FINGERS: { name: string; joints: V[]; r: number[] }[] = [
  { name: 'Thumb', joints: [[0.026, 0.026, -0.009], [0.052, 0.046, -0.016], [0.078, 0.054, -0.021], [0.099, 0.055, -0.025]], r: [0.0145, 0.0122, 0.011, 0.0092] },
  { name: 'Index', joints: [[0.088, 0.0262, 0.001], [0.127, 0.029, -0.005], [0.152, 0.0285, -0.0145], [0.1725, 0.0275, -0.0245]], r: [0.0108, 0.0099, 0.0091, 0.0078] },
  { name: 'Middle', joints: [[0.092, 0.0078, 0.0025], [0.1355, 0.0088, -0.0045], [0.163, 0.0085, -0.0155], [0.185, 0.008, -0.0275]], r: [0.0111, 0.0101, 0.0092, 0.0079] },
  { name: 'Ring', joints: [[0.088, -0.0102, 0.001], [0.128, -0.0112, -0.0075], [0.154, -0.0115, -0.0195], [0.174, -0.0115, -0.032]], r: [0.0106, 0.0096, 0.0088, 0.0076] },
  { name: 'Pinky', joints: [[0.08, -0.0265, -0.003], [0.111, -0.0302, -0.0115], [0.131, -0.031, -0.0215], [0.1475, -0.031, -0.032]], r: [0.0094, 0.0084, 0.0077, 0.0067] },
];
export const HIP: V = [0.0855, 0.905, 0], KNEE: V = [0.0965, 0.492, 0.004], ANKLE: V = [0.1045, 0.088, -0.022], TOE: V = [0.118, 0.026, 0.092];
/** The two loose ends of the headband. */
export const TAILS: V[][] = [[[-0.006, 1.6735, -0.158], [-0.03, 1.662, -0.214], [-0.062, 1.672, -0.272], [-0.092, 1.654, -0.33], [-0.138, 1.664, -0.386]], [[0.006, 1.666, -0.157], [0.006, 1.634, -0.204], [-0.012, 1.614, -0.256], [-0.032, 1.582, -0.302], [-0.072, 1.572, -0.342]]];
S.push(...side([['Shoulder', 'Spine2', [0.03, 1.366, -0.012]], ['Arm', 'Shoulder', SHOULDER], ['ForeArm', 'Arm', ELBOW], ['Hand', 'ForeArm', WRIST], ...FINGERS.flatMap((f): [string, string, V][] => [1, 2, 3].map((i) => [`Hand${f.name}${i}`, i === 1 ? 'Hand' : `Hand${f.name}${i - 1}`, inHand(...f.joints[i - 1])])), ['UpLeg', 'Hips', HIP], ['Leg', 'UpLeg', KNEE], ['Foot', 'Leg', ANKLE], ['ToeBase', 'Foot', TOE]]));
TAILS.forEach((l, i) => l.slice(0, 3).forEach((p, k) => S.push([`Band${'AB'[i]}${k + 1}`, k ? `Band${'AB'[i]}${k}` : 'Head', settle(p)])));
export const BONES = S.map(([name, parent, at]) => ({ name, parent: S.findIndex((q) => q[0] === parent), at }));
/** Number of a bone by its name. */
export const B: Record<string, number> = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
export const swapSide = (i: number): number => { const n = BONES[i].name; return n.startsWith('Left') ? B[`Right${n.slice(4)}`] : n.startsWith('Right') ? B[`Left${n.slice(5)}`] : i; };
