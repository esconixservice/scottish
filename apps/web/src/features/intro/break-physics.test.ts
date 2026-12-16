import { describe, expect, it } from "vitest";
import { advanceTo, BallState, createBreak, FOOT_SPOT, HEAD_SPOT, isMoving, rackPositions, strike } from "./break-physics";
import { BALL_RADIUS, PLAY_HALF_X, PLAY_HALF_Z } from "./table-geometry";

/** The page is revealed this long after the break (IntroScene's REVEAL_AFTER_BREAK). */
const REVEAL_AFTER_BREAK = 1.3;

function playedTo(seconds: number) {
  const sim = createBreak();
  strike(sim);
  advanceTo(sim, seconds);
  return sim;
}

describe("intro break shot", () => {
  it("racks 15 balls in a tight triangle on the foot spot, apex towards the cue ball, the 8 in the middle of the third row", () => {
    const rack = rackPositions();
    expect(rack.map((ball) => ball.id).sort((a, b) => a - b)).toEqual(Array.from({ length: 15 }, (_, index) => index + 1));
    const apex = rack[0]!;
    expect(apex).toMatchObject({ id: 1, x: FOOT_SPOT.x, z: FOOT_SPOT.z });
    // Every other ball is further from the cue ball than the apex.
    expect(rack.slice(1).every((ball) => ball.z < apex.z)).toBe(true);
    const eight = rack.find((ball) => ball.id === 8)!;
    expect(eight.x).toBeCloseTo(FOOT_SPOT.x);
    expect(eight.z).toBeCloseTo(FOOT_SPOT.z - Math.sqrt(3));
    // Touching neighbours: each ball has one a diameter away, and none overlap.
    for (const ball of rack) {
      const distances = rack.filter((other) => other !== ball).map((other) => Math.hypot(other.x - ball.x, other.z - ball.z));
      expect(Math.min(...distances)).toBeGreaterThanOrEqual(2 * BALL_RADIUS);
      expect(Math.min(...distances)).toBeLessThan(2 * BALL_RADIUS + 0.01);
    }
  });

  it("puts the cue ball on the head string, in line with the apex", () => {
    const cue = createBreak().balls[0]!;
    expect(cue).toMatchObject({ id: 0, x: HEAD_SPOT.x, z: HEAD_SPOT.z });
    expect(HEAD_SPOT.x).toBe(FOOT_SPOT.x);
  });

  it("is the same break every time", () => {
    const a = playedTo(2.5);
    const b = playedTo(2.5);
    expect(a.balls.map(({ x, z, state }) => [x, z, state])).toEqual(b.balls.map(({ x, z, state }) => [x, z, state]));
  });

  it("reaches the rack in 0.4–0.5 s", () => {
    const sim = playedTo(1);
    expect(sim.breakTime).not.toBeNull();
    expect(sim.breakTime!).toBeGreaterThanOrEqual(0.4);
    expect(sim.breakTime!).toBeLessThanOrEqual(0.5);
  });

  it("spreads the rack wide and pots one or two balls (never the cue ball) before the reveal", () => {
    const breakTime = playedTo(1).breakTime!;
    const sim = playedTo(breakTime + REVEAL_AFTER_BREAK);
    const potted = sim.potted;
    expect(potted.length).toBeGreaterThanOrEqual(1);
    expect(potted.length).toBeLessThanOrEqual(2);
    expect(potted).not.toContain(0);
    const onTable = sim.balls.filter((ball) => ball.id !== 0 && ball.state === BallState.OnTable);
    const xs = onTable.map((ball) => ball.x);
    const zs = onTable.map((ball) => ball.z);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(PLAY_HALF_X);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(PLAY_HALF_Z / 2);
    // Still rolling when the page slides in.
    expect(isMoving(sim)).toBe(true);
  });

  it("keeps every ball on the table or in a pocket", () => {
    const sim = createBreak();
    strike(sim);
    for (let t = 0.05; t <= 6; t += 0.05) {
      advanceTo(sim, t);
      for (const ball of sim.balls) {
        if (ball.state !== BallState.OnTable) continue;
        expect(Math.abs(ball.x)).toBeLessThanOrEqual(PLAY_HALF_X + 1);
        expect(Math.abs(ball.z)).toBeLessThanOrEqual(PLAY_HALF_Z + 1);
      }
    }
    // And it comes to rest.
    advanceTo(sim, 30);
    expect(isMoving(sim)).toBe(false);
  });
});
