/**
 * The break shot's ball simulation: a small, deterministic 2D model on the
 * table plane (x across, z along; see table-geometry.ts). No three.js here,
 * so it can be unit-tested and tuned offline.
 *
 * - Equal-mass ball–ball collisions resolved along the line of centres.
 * - Cushion bounces inside the playing area, open at the pocket mouths.
 * - Rolling friction: a constant deceleration plus a little speed drag.
 * - Pocket capture: a ball whose centre gets near a pocket sinks and is gone.
 * - Fixed substeps, and every bit of "randomness" comes from one seed, so the
 *   break plays out exactly the same on every device, every time.
 */

import { BALL_RADIUS, CORNER_MOUTH, MIDDLE_MOUTH_NOSE, PLAY_HALF_X, PLAY_HALF_Z, POCKETS } from "./table-geometry";

/** Simulation substep: small enough that a fast ball moves well under a tenth of its diameter per step. */
export const SUBSTEP = 1 / 960;

export const BALL_RESTITUTION = 0.95;
export const CUSHION_RESTITUTION = 0.8;
/** Constant rolling deceleration (ball diameters / s²) plus drag proportional to speed (1 / s). */
export const ROLL_DECEL = 2.5;
export const ROLL_DRAG = 0.2;
/** Below this speed a ball has stopped. */
export const STOP_SPEED = 0.06;
/** How long a captured ball takes to drop out of sight. */
export const SINK_TIME = 0.3;

/** Cue ball speed off the tip (ball diameters / s): reaches the rack in about 0.45 s. */
export const BREAK_SPEED = 58;
/**
 * A real break hits about three times harder than a cue ball that takes
 * 0.45 s to reach the rack, so once the impact has run through the rack the
 * object balls get this much more speed: the spread of a full-power break
 * with a cue ball slow enough to follow.
 */
export const BREAK_BOOST = 2.5;
/** When the boost applies, after the first contact: long enough for the impact to cross the rack. */
const BOOST_DELAY = 0.03;
/** The seed that gives the chosen break: a wide spread, the 13 into a far corner pocket, then the 5 back into a near one as the page reveals; no scratch. */
export const BREAK_SEED = 70;

/** Spots: the cue ball on the head string (near the camera), the rack's apex on the foot spot. */
export const HEAD_SPOT = { x: 0, z: PLAY_HALF_Z / 2 };
export const FOOT_SPOT = { x: 0, z: -PLAY_HALF_Z / 2 };

/** A standard 15-ball rack, apex first: the 1 on the spot, the 8 in the middle of the third row, a solid and a stripe in the back corners. */
export const RACK_ROWS: readonly (readonly number[])[] = [[1], [9, 2], [10, 8, 3], [11, 7, 14, 4], [5, 13, 15, 6, 12]];

const ROW_SPACING = Math.sqrt(3) / 2;
/** Racked balls almost touch: a hair apart so nothing starts overlapping. */
const RACK_GAP = 0.002;

export const BallState = { OnTable: 0, Sinking: 1, Gone: 2 } as const;
export type BallState = (typeof BallState)[keyof typeof BallState];

export interface SimBall {
  /** 0 is the cue ball; 1–15 the numbered balls. */
  id: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  state: BallState;
  /** 0 → 1 while it drops into a pocket. */
  sink: number;
  /** Where it was captured, and the pocket's centre, for the drop animation. */
  captureX: number;
  captureZ: number;
  pocketX: number;
  pocketZ: number;
}

export interface BreakSim {
  balls: SimBall[];
  /** Simulated seconds since the strike. */
  time: number;
  /** When the cue ball first touched the rack, or null. */
  breakTime: number | null;
  /** Ball ids in the order they were potted. */
  potted: number[];
  boosted: boolean;
  random: () => number;
}

/** Small, fast, seedable PRNG (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The racked position of every numbered ball (no jitter): rows run away from the camera, towards −z. */
export function rackPositions(): { id: number; x: number; z: number }[] {
  const pitch = 2 * BALL_RADIUS + RACK_GAP;
  return RACK_ROWS.flatMap((row, rowIndex) =>
    row.map((id, index) => ({
      id,
      x: FOOT_SPOT.x + (index - (row.length - 1) / 2) * pitch,
      z: FOOT_SPOT.z - rowIndex * ROW_SPACING * pitch,
    })),
  );
}

function makeBall(id: number, x: number, z: number): SimBall {
  return { id, x, z, vx: 0, vz: 0, state: BallState.OnTable, sink: 0, captureX: x, captureZ: z, pocketX: 0, pocketZ: 0 };
}

/** A racked table, waiting for the shot. */
export function createBreak(seed = BREAK_SEED): BreakSim {
  const random = seededRandom(seed);
  // A real rack is never perfect: each ball sits a few hundredths off its ideal spot (never overlapping).
  const balls = [
    makeBall(0, HEAD_SPOT.x, HEAD_SPOT.z),
    ...rackPositions().map(({ id, x, z }) => makeBall(id, x + (random() - 0.5) * 0.012, z + (random() - 0.5) * 0.012)),
  ];
  // Shift the rack as a whole so the apex sits exactly on the foot spot, in line with the cue ball.
  const apex = balls.find((ball) => ball.id === RACK_ROWS[0]![0])!;
  const dx = FOOT_SPOT.x - apex.x;
  const dz = FOOT_SPOT.z - apex.z;
  for (const ball of balls) {
    if (ball.id === 0) continue;
    ball.x += dx;
    ball.z += dz;
  }
  return { balls, time: 0, breakTime: null, potted: [], boosted: false, random };
}

/** The cue hits the cue ball: straight up the table, with a hair of seeded aim error so the spread isn't mirror-perfect. */
export function strike(sim: BreakSim, speed = BREAK_SPEED): void {
  const cue = sim.balls[0]!;
  const angle = (sim.random() - 0.5) * 0.004;
  cue.vx = Math.sin(angle) * speed;
  cue.vz = -Math.cos(angle) * speed;
}

const LIMIT_X = PLAY_HALF_X - BALL_RADIUS;
const LIMIT_Z = PLAY_HALF_Z - BALL_RADIUS;
/** Past the cushion line at a pocket mouth, the jaws and rail stop a ball that misses the pocket. */
const BACKSTOP_X = PLAY_HALF_X + 0.7;
const BACKSTOP_Z = PLAY_HALF_Z + 0.7;
/** Cushions are open where a ball can reach a pocket. */
const CORNER_OPEN = CORNER_MOUTH - 0.3;
const MIDDLE_OPEN = MIDDLE_MOUTH_NOSE - 0.15;
/** A ball whose centre comes this close to a pocket's centre drops. */
const CAPTURE = { corner: 1.15, middle: 1.0 } as const;

function inMouthAlongSide(z: number): boolean {
  return Math.abs(z) < MIDDLE_OPEN || Math.abs(z) > PLAY_HALF_Z - CORNER_OPEN;
}
function inMouthAlongEnd(x: number): boolean {
  return Math.abs(x) > PLAY_HALF_X - CORNER_OPEN;
}

function bounce(ball: SimBall, axis: "x" | "z", limit: number): void {
  const position = ball[axis];
  if (Math.abs(position) <= limit) return;
  const side = Math.sign(position);
  ball[axis] = side * limit - (position - side * limit) * CUSHION_RESTITUTION;
  const velocity = axis === "x" ? "vx" : "vz";
  const tangent = axis === "x" ? "vz" : "vx";
  if (ball[velocity] * side > 0) {
    ball[velocity] = -ball[velocity] * CUSHION_RESTITUTION;
    // The cushion's grip takes a little of the sideways speed too.
    ball[tangent] *= 0.96;
  }
}

function substep(sim: BreakSim, dt: number): void {
  const { balls } = sim;

  for (const ball of balls) {
    if (ball.state === BallState.Sinking) {
      ball.sink = Math.min(1, ball.sink + dt / SINK_TIME);
      if (ball.sink >= 1) ball.state = BallState.Gone;
      continue;
    }
    if (ball.state !== BallState.OnTable) continue;

    // Rolling friction.
    const speed = Math.hypot(ball.vx, ball.vz);
    if (speed > 0) {
      const next = speed - (ROLL_DECEL + ROLL_DRAG * speed) * dt;
      const scale = next <= STOP_SPEED ? 0 : next / speed;
      ball.vx *= scale;
      ball.vz *= scale;
    }
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;

    // Pockets.
    for (const pocket of POCKETS) {
      if (Math.hypot(ball.x - pocket.x, ball.z - pocket.z) < CAPTURE[pocket.kind]) {
        ball.state = BallState.Sinking;
        ball.captureX = ball.x;
        ball.captureZ = ball.z;
        ball.pocketX = pocket.x;
        ball.pocketZ = pocket.z;
        ball.vx = 0;
        ball.vz = 0;
        sim.potted.push(ball.id);
        break;
      }
    }
    if (ball.state !== BallState.OnTable) continue;

    // Cushions (open at the pocket mouths, where the jaws and rail stop it further out).
    bounce(ball, "x", inMouthAlongSide(ball.z) ? BACKSTOP_X : LIMIT_X);
    bounce(ball, "z", inMouthAlongEnd(ball.x) ? BACKSTOP_Z : LIMIT_Z);
  }

  // Ball–ball contacts: separate overlaps, exchange momentum along the line of centres.
  const diameter = 2 * BALL_RADIUS;
  for (let i = 0; i < balls.length; i += 1) {
    const a = balls[i]!;
    if (a.state !== BallState.OnTable) continue;
    for (let j = i + 1; j < balls.length; j += 1) {
      const b = balls[j]!;
      if (b.state !== BallState.OnTable) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const distanceSquared = dx * dx + dz * dz;
      if (distanceSquared >= diameter * diameter || distanceSquared === 0) continue;
      const distance = Math.sqrt(distanceSquared);
      const nx = dx / distance;
      const nz = dz / distance;
      const push = (diameter - distance) / 2;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
      const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (closing <= 0) continue;
      const impulse = ((1 + BALL_RESTITUTION) / 2) * closing;
      a.vx -= impulse * nx;
      a.vz -= impulse * nz;
      b.vx += impulse * nx;
      b.vz += impulse * nz;
      if (sim.breakTime === null && (a.id === 0 || b.id === 0)) sim.breakTime = sim.time;
    }
  }

  if (!sim.boosted && sim.breakTime !== null && sim.time >= sim.breakTime + BOOST_DELAY) {
    sim.boosted = true;
    for (const ball of balls) {
      if (ball.id === 0) continue;
      ball.vx *= BREAK_BOOST;
      ball.vz *= BREAK_BOOST;
    }
  }

  sim.time += dt;
}

/** Advance the simulation to `time` seconds after the strike, in fixed substeps. */
export function advanceTo(sim: BreakSim, time: number): void {
  while (sim.time + SUBSTEP <= time) substep(sim, SUBSTEP);
}

/** True while anything is still moving or dropping. */
export function isMoving(sim: BreakSim): boolean {
  return sim.balls.some((ball) => ball.state === BallState.Sinking || (ball.state === BallState.OnTable && (ball.vx !== 0 || ball.vz !== 0)));
}
