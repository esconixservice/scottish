import { describe, expect, it } from "vitest";
import {
  BALL_RADIUS,
  BED_HALF_X,
  BED_HALF_Z,
  cushionOutlines,
  DIAMONDS,
  PLAY_HALF_X,
  PLAY_HALF_Z,
  pathLength,
  pocketedRectangle,
  pocketRim,
  POCKETS,
  pointAlong,
  SHOT_PATH,
  TARGET_POCKET,
} from "./table-geometry";

const inside = (point: { x: number; z: number }, polygon: { x: number; z: number }[]) => {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.z > point.z !== b.z > point.z && point.x < ((b.x - a.x) * (point.z - a.z)) / (b.z - a.z) + a.x) result = !result;
  }
  return result;
};

describe("intro billiard table geometry", () => {
  it("is a real 2:1 table with the ball at 1/50 of its length", () => {
    expect((2 * PLAY_HALF_Z) / (2 * PLAY_HALF_X)).toBe(2);
    expect((2 * BALL_RADIUS) / (2 * PLAY_HALF_Z)).toBe(1 / 50);
  });

  it("has six pockets and 18 diamond sights", () => {
    expect(POCKETS).toHaveLength(6);
    expect(POCKETS.filter((pocket) => pocket.kind === "corner")).toHaveLength(4);
    expect(DIAMONDS).toHaveLength(18);
  });

  it("cuts the pockets out of the felt bed and merges them into the rail opening", () => {
    const bed = pocketedRectangle(BED_HALF_X, BED_HALF_Z, POCKETS, "cut");
    const opening = pocketedRectangle(BED_HALF_X, BED_HALF_Z, POCKETS, "merge");
    for (const outline of [bed, opening]) {
      expect(outline.every((p) => Number.isFinite(p.x) && Number.isFinite(p.z))).toBe(true);
    }
    for (const pocket of POCKETS) {
      expect(inside(pocket, bed)).toBe(false);
      expect(inside(pocket, opening)).toBe(true);
    }
    expect(inside({ x: 0, z: 0 }, bed)).toBe(true);
    // The opening bulges past the bed edge only at the pockets.
    expect(opening.some((p) => Math.abs(p.x) > BED_HALF_X + 0.3)).toBe(true);
  });

  it("gives every pocket a rim arc in the rail", () => {
    for (const pocket of POCKETS) {
      const rim = pocketRim(pocket);
      expect(rim.length).toBeGreaterThan(6);
      // Within one sampling step of the bed edge: the arc ends where the walk first entered the pocket.
      expect(rim.every((p) => Math.abs(p.x) >= BED_HALF_X - 0.02 || Math.abs(p.z) >= BED_HALF_Z - 0.02)).toBe(true);
    }
  });

  it("keeps six cushions on the table edge, clear of the pocket mouths", () => {
    const cushions = cushionOutlines();
    expect(cushions).toHaveLength(6);
    for (const cushion of cushions) {
      for (const pocket of POCKETS) expect(inside(pocket, cushion)).toBe(false);
    }
  });

  it("plays the shot clear of the cushions and ends in the far corner pocket", () => {
    const length = pathLength(SHOT_PATH);
    for (let s = 0; s <= length; s += 0.1) {
      const { point } = pointAlong(SHOT_PATH, s);
      // Until the ball reaches the mouth it stays a radius inside the cushion noses.
      if (point.z > -(PLAY_HALF_Z - 1.4)) {
        expect(Math.abs(point.x)).toBeLessThanOrEqual(PLAY_HALF_X - BALL_RADIUS);
      }
    }
    expect(pointAlong(SHOT_PATH, length).point).toEqual({ x: TARGET_POCKET.x, z: TARGET_POCKET.z });
    expect(TARGET_POCKET.x).toBeLessThan(0);
    expect(TARGET_POCKET.z).toBeLessThan(0);
  });
});
