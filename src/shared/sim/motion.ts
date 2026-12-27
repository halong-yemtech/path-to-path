/**
 * How a body answers to being steered. There is exactly one set of rules, used by the race itself (on the server or in the
 * page), by the AI, and by the page of a player to show their own racer without waiting for the server.
 *
 * Everything is measured along the road: `s` and `vs` go forward, `lat` and `vl` to the right, `face` is the way the body
 * looks, in radians from the direction of the road, to the right positive. No step depends on the length of the one before,
 * so the result is the same at 20, 30, 60 or 120 steps per second.
 */
export interface Motion { s: number; lat: number; vs: number; vl: number; face: number }
/** Directions that are held: x to the right, y forward, each from -1 to 1. */
export interface Stick { x: number; y: number }
export type Ride = 'foot' | 'swim' | 'climb' | 'cycle' | 'board' | 'motor';
/** What the moment allows: the body, the ground, the condition. Worked out by the race, see `driveOf`. */
export interface Drive {
  kind: Ride;
  /** Highest speed at this moment in metres per second, from attributes, stamina, equipment, terrain, weather and abilities. */
  top: number;
  /** How well the ground holds, 0 to 1. */
  grip: number;
  /** How well a driver handles this vehicle, 0 to 1. */
  skill: number;
  /** Metres per second gained each second, and the tightest turn in metres. Vehicles only. */
  accel: number; radius: number;
  /** Legs, or the engine, keep going without anybody holding forward. */
  auto: boolean;
  /** The handbrake is pulled. */
  brake: boolean;
  /** How far to the side one may go, and where the road ends. */
  wide: number; half: number;
  /** Sideways speed of a dodge that is under way. */
  push: number;
  /** The place across the road that automatic steering makes for, null for none. */
  goal: number | null;
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Part of the top speed that is left when going sideways and backwards. */
export const SIDE = 0.72, BACK = 0.55;
/** Beside the road the going is slower. */
export const VERGE = 0.78;
/** Seconds until legs run at full speed, and until they stand, on the best and on the worst ground. */
const START = [0.11, 0.17], STOP = [0.09, 0.14];
/** A body has turned nine tenths of the way after about 0.14 seconds. */
const TURN = 0.06;
/** How fast automatic steering drifts across the road, in metres per second. */
const DRIFT = 2.6;
/** Fastest way back in reverse gear, on pedals and on a board. */
const REVERSE = { motor: 3.4, cycle: 1.2, board: 1 } as const;

/** Which way a pair of held directions points, with opposite and too strong inputs taken care of. */
export function aim(x: number, y: number): Stick {
  const l = Math.hypot(x, y);
  return l > 1 ? { x: x / l, y: y / l } : { x, y };
}

/**
 * Velocity that legs and arms strive for. Its length never exceeds `top`, however many directions are held: a diagonal
 * is another way to go, not a faster one.
 */
export function strive(k: Stick, d: Drive, lat: number): { vs: number; vl: number } {
  const top = d.top * (Math.abs(lat) > d.half ? VERGE : 1), { x, y } = aim(k.x, k.y);
  // Whoever lets the racer run by itself only has to steer. Holding back still means back.
  const onward = d.auto && y > -0.5, blocked = (lat >= d.wide && x > 0) || (lat <= -d.wide && x < 0);
  if (y < 0 && !onward) return { vs: y * top * BACK, vl: blocked ? 0 : x * top * BACK };
  const vl = blocked ? 0 : x * top * SIDE;
  return { vs: Math.sqrt(top * top - vl * vl) * (onward ? 1 : Math.min(1, y * 2)), vl };
}

/** Whether somebody steps backwards with their eyes ahead, instead of turning round. */
export const backing = (vs: number, vl: number, face: number): boolean => vs < -0.15 && Math.abs(vl) < Math.abs(vs) * 0.5 && Math.abs(face) < 1.6;

/** One step for somebody on their own feet, in the water or on a wall. */
function legs(m: Motion, k: Stick, d: Drive, dt: number): void {
  const held = k.x !== 0 || k.y !== 0, w = held || d.auto ? strive(k, d, m.lat) : { vs: 0, vl: 0 };
  if (!held && d.auto) aside(m, w, d);
  // The same thrust in every direction, so that a change of direction is an arc and not a corner.
  const slow = d.kind === 'swim' ? 2.4 : 1, up = START[0] + (START[1] - START[0]) * (1 - d.grip), down = STOP[0] + (STOP[1] - STOP[0]) * (1 - d.grip);
  const dx = w.vs - m.vs, dy = w.vl - m.vl, far = Math.hypot(dx, dy), now = Math.hypot(m.vs, m.vl), goal = Math.hypot(w.vs, w.vl);
  const step = (Math.max(d.top, now, 1) / ((goal >= now - 0.01 ? up : down) * slow)) * dt;
  if (far <= step) { m.vs = w.vs; m.vl = w.vl; } else { m.vs += (dx / far) * step; m.vl += (dy / far) * step; }
  if (goal > 0.05) {
    // Straight back is walked backwards. Every other direction is one to turn to. A climber keeps facing the wall.
    const back = w.vs < 0 && Math.abs(w.vl) < -w.vs * 0.45, to = d.kind === 'climb' ? 0 : back ? Math.atan2(-w.vl, -w.vs) : Math.atan2(w.vl, w.vs);
    m.face = wrap(m.face + wrap(to - m.face) * (1 - Math.exp(-dt / (TURN * (d.kind === 'swim' ? 1.8 : 1)))));
  }
}
/** Automatic steering: towards a place across the road, at a price in forward speed like any other step aside. */
function aside(m: Motion, w: { vs: number; vl: number }, d: Drive): void {
  if (d.goal === null) return;
  const v = Math.hypot(w.vs, w.vl), side = Math.min(DRIFT, v * 0.6);
  // Slower the closer it gets, so that even a long step never carries the racer past the goal.
  w.vl = clamp((d.goal - m.lat) / 0.4, -side, side);
  w.vs = Math.sqrt(Math.max(0, v * v - w.vl * w.vl));
}

/** One step of something with wheels: it rolls where it points, and slides when it is asked for too much. */
function wheels(m: Motion, k: Stick, d: Drive, dt: number): void {
  const motor = d.kind === 'motor', { x, y } = aim(k.x, k.y), top = d.top * (Math.abs(m.lat) > d.half ? VERGE : 1), hold = d.grip * (0.7 + 0.3 * d.skill);
  let u = m.vs * Math.cos(m.face) + m.vl * Math.sin(m.face), w = m.vl * Math.cos(m.face) - m.vs * Math.sin(m.face);
  const fast = Math.abs(u), hand = d.brake && motor;

  // --- Pedals
  if (hand) u -= Math.sign(u) * Math.min(fast, (3.5 + 4 * hold) * dt);
  else if (y < -0.3) { if (u > 0) u = Math.max(0, u - (motor ? 5 + 6 * hold : 7) * dt); else u = Math.max(-REVERSE[d.kind as 'motor'], u - 3.2 * dt); }
  else if (y > 0.3 || d.auto) u = u < 0 ? Math.min(0, u + 9 * dt) : u < top ? Math.min(top, u + d.accel * dt) : Math.max(top, u - 14 * dt);
  // Nobody on the pedals: it rolls on, and out.
  else u -= Math.sign(u) * Math.min(fast, (motor ? 2.2 : 1.6) * dt);

  // --- Steering wheel. Fast vehicles need a wider bend, good drivers a smaller one.
  const blocked = (m.lat >= d.wide && x > 0) || (m.lat <= -d.wide && x < 0), v = Math.max(0.01, Math.abs(u)), reach = hand ? 1 : motor ? 0.6 : 0.85;
  let to = 0;
  if (x && !blocked) to = x * Math.min(reach, Math.asin(Math.min(1, (hand ? 9 : 6.2) / v)));
  else if (!x && d.goal !== null) to = Math.asin(clamp(clamp((d.goal - m.lat) / 0.9, -DRIFT, DRIFT) / v, -0.5, 0.5));
  if (u < -0.05) to = -to;
  const bend = d.radius * (1 + (v * v) / (motor ? 110 : 60)), yaw = Math.min(5.5, (v / bend) * (0.75 + 0.6 * d.skill) * (hand ? 2.1 : 1)) + (x ? 0 : Math.min(1, v / 3) * (1.6 + 2.4 * d.skill));
  const was = m.face, turn = clamp(wrap(to - m.face), -yaw * dt, yaw * dt);
  m.face = wrap(m.face + turn);

  // --- Grip. Speed keeps its old direction for a moment, and that is a drift.
  const vx = u * Math.cos(was) - w * Math.sin(was), vy = u * Math.sin(was) + w * Math.cos(was);
  u = vx * Math.cos(m.face) + vy * Math.sin(m.face); w = vy * Math.cos(m.face) - vx * Math.sin(m.face);
  const before = Math.hypot(u, w); w *= Math.exp(-dt * (hand ? 1.8 : motor ? 4 + 8 * hold : 16));
  // What the tyres take from the slide goes into rolling, so a good drift costs little.
  if (!hand && Math.abs(u) > 0.5) u = Math.sign(u) * Math.min(Math.max(Math.abs(u), top), Math.abs(u) + (before - Math.hypot(u, w)) * 0.5);
  m.vs = u * Math.cos(m.face) - w * Math.sin(m.face); m.vl = u * Math.sin(m.face) + w * Math.cos(m.face);
}

/** Longest step in which a bend is still a bend and not a corner, in seconds, and how many of them a long step is cut into at most. */
const FINE = 0.0125, CUTS = 5;

/** One step of whoever or whatever it is. Where the road, an obstacle or a decision ends it is up to the race. */
export function drive(m: Motion, k: Stick, d: Drive, dt: number): void {
  const rolls = d.kind === 'motor' || d.kind === 'cycle' || d.kind === 'board', n = rolls ? Math.max(1, Math.min(CUTS, Math.ceil(dt / FINE - 0.01))) : 1, h = dt / n;
  for (let i = 0; i < n; i++) {
    const vs = m.vs, vl = m.vl;
    if (rolls) wheels(m, k, d, h); else legs(m, k, d, h);
    // The way covered is the mean of the speed before and after, or fast screens would run a little shorter than slow ones.
    m.lat += ((vl + m.vl) / 2 + d.push) * h;
    if (m.lat > d.wide) { m.lat = Math.max(d.wide, m.lat - 6 * h); m.vl = Math.min(0, m.vl); } else if (m.lat < -d.wide) { m.lat = Math.min(-d.wide, m.lat + 6 * h); m.vl = Math.max(0, m.vl); }
    m.s += ((vs + m.vs) / 2) * h;
  }
}
