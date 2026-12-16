/**
 * Plan-view geometry of the intro's pool table, in ball diameters (the ball
 * has radius 0.5). Pure maths, no three.js, so it can be unit-tested.
 *
 * Axes: x across the table, z along it; +z is the foot end, nearest the
 * camera. The playing surface is 25 × 50, a real 2:1 table with the ball at
 * 1/50 of its length.
 */

export type Point = { x: number; z: number };
export type Pocket = { x: number; z: number; radius: number; kind: "corner" | "middle" };

export const BALL_RADIUS = 0.5;

/** Half the playing surface: 25 wide, 50 long. */
export const PLAY_HALF_X = 12.5;
export const PLAY_HALF_Z = 25;

/** Rubber cushions along each edge, and the wooden rail around them (twice as wide). */
export const CUSHION_WIDTH = 1;
export const CUSHION_TOP = 0.78;
export const RAIL_WIDTH = 2;
export const RAIL_TOP = 0.86;
export const RAIL_DEPTH = 1.8;

/** The felt runs under the cushions to the rail. */
export const BED_HALF_X = PLAY_HALF_X + CUSHION_WIDTH;
export const BED_HALF_Z = PLAY_HALF_Z + CUSHION_WIDTH;
export const OUTER_HALF_X = BED_HALF_X + RAIL_WIDTH;
export const OUTER_HALF_Z = BED_HALF_Z + RAIL_WIDTH;

/**
 * Where the cushion noses stop either side of a pocket. Corner jaws are cut at
 * 45° so the mouth is two balls wide; middle pockets narrow slightly.
 */
export const CORNER_MOUTH = 1.4;
export const MIDDLE_MOUTH_NOSE = 1.15;
export const MIDDLE_MOUTH_BACK = 0.95;

export const POCKETS: readonly Pocket[] = [
  ...[-1, 1].flatMap((sx) => [-1, 1].map((sz): Pocket => ({ x: sx * 12.95, z: sz * 25.45, radius: 1.1, kind: "corner" }))),
  ...[-1, 1].map((sx): Pocket => ({ x: sx * 13.3, z: 0, radius: 1.05, kind: "middle" })),
];

/** Diamond sights: every eighth of the long rails and every quarter of the short ones, on the rail's centre line. */
export const DIAMONDS: readonly Point[] = (() => {
  const railMid = (edge: number) => edge + CUSHION_WIDTH + RAIL_WIDTH / 2;
  const points: Point[] = [];
  for (let step = 1; step < 8; step += 1) {
    if (step === 4) continue; // the middle pocket sits there
    const z = -PLAY_HALF_Z + (step * 2 * PLAY_HALF_Z) / 8;
    points.push({ x: -railMid(PLAY_HALF_X), z }, { x: railMid(PLAY_HALF_X), z });
  }
  for (let step = 1; step < 4; step += 1) {
    const x = -PLAY_HALF_X + (step * 2 * PLAY_HALF_X) / 4;
    points.push({ x, z: -railMid(PLAY_HALF_Z) }, { x, z: railMid(PLAY_HALF_Z) });
  }
  return points;
})();

/**
 * One cushion in plan view, as a polygon: the nose along the playing edge,
 * the back against the rail, the ends cut into pocket jaws. Six of them: two
 * per long side (split by the middle pocket) and one per short end.
 */
export function cushionOutlines(): Point[][] {
  const outlines: Point[][] = [];
  const nose = PLAY_HALF_X;
  const back = BED_HALF_X;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // Long cushion from the middle pocket to a corner pocket.
      const noseFar = PLAY_HALF_Z - CORNER_MOUTH;
      const backFar = noseFar + CUSHION_WIDTH;
      outlines.push([
        { x: sx * nose, z: sz * MIDDLE_MOUTH_NOSE },
        { x: sx * nose, z: sz * noseFar },
        { x: sx * back, z: sz * backFar },
        { x: sx * back, z: sz * MIDDLE_MOUTH_BACK },
      ]);
    }
  }
  for (const sz of [-1, 1]) {
    // Short cushion between the two corner pockets of one end.
    const noseFar = PLAY_HALF_X - CORNER_MOUTH;
    const backFar = noseFar + CUSHION_WIDTH;
    outlines.push([
      { x: -noseFar, z: sz * PLAY_HALF_Z },
      { x: noseFar, z: sz * PLAY_HALF_Z },
      { x: backFar, z: sz * BED_HALF_Z },
      { x: -backFar, z: sz * BED_HALF_Z },
    ]);
  }
  return outlines;
}

/**
 * The rectangle ±halfX × ±halfZ with the pockets taken into account, walked
 * once around: "cut" bites the pocket circles out of it (the felt bed),
 * "merge" bulges it out around them (the hole in the rail frame).
 */
export function pocketedRectangle(halfX: number, halfZ: number, pockets: readonly Pocket[], mode: "cut" | "merge", step = 0.01): Point[] {
  const corners: Point[] = [
    { x: -halfX, z: -halfZ },
    { x: halfX, z: -halfZ },
    { x: halfX, z: halfZ },
    { x: -halfX, z: halfZ },
  ];
  const insideRect = (p: Point) => Math.abs(p.x) < halfX - 1e-9 && Math.abs(p.z) < halfZ - 1e-9;
  const pocketAt = (p: Point) => pockets.findIndex((pocket) => Math.hypot(p.x - pocket.x, p.z - pocket.z) < pocket.radius);

  // Start the walk somewhere no pocket touches: the middle of the first edge's left half.
  const edges = corners.map((from, index) => ({ from, to: corners[(index + 1) % 4]! }));
  const samples: Point[] = [];
  for (const { from, to } of edges) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const count = Math.max(1, Math.round(length / step));
    for (let index = 0; index < count; index += 1) {
      const t = index / count;
      samples.push({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t });
    }
  }
  const start = samples.findIndex((p) => pocketAt(p) < 0);
  const ordered = [...samples.slice(start), ...samples.slice(0, start)];

  const outline: Point[] = [];
  const isCorner = (p: Point) => corners.some((corner) => Math.abs(corner.x - p.x) < step / 2 && Math.abs(corner.z - p.z) < step / 2);
  let entry: { point: Point; pocket: number } | null = null;

  for (const point of ordered) {
    const pocket = pocketAt(point);
    if (pocket >= 0) {
      if (!entry) {
        entry = { point, pocket };
      }
      continue;
    }
    if (entry) {
      outline.push(...arc(pockets[entry.pocket]!, entry.point, point, mode === "merge" ? (p) => !insideRect(p) : insideRect));
      entry = null;
    }
    if (outline.length === 0 || isCorner(point)) outline.push(point);
  }
  if (entry) outline.push(...arc(pockets[entry.pocket]!, entry.point, ordered[0]!, mode === "merge" ? (p) => !insideRect(p) : insideRect));
  return outline;
}

/** Points on the pocket circle from `from` to `to`, going the way whose midpoint satisfies `wanted`. */
function arc(pocket: Pocket, from: Point, to: Point, wanted: (p: Point) => boolean): Point[] {
  const a1 = Math.atan2(from.z - pocket.z, from.x - pocket.x);
  let a2 = Math.atan2(to.z - pocket.z, to.x - pocket.x);
  // Try counter-clockwise first; fall back to clockwise.
  let sweep = a2 - a1;
  if (sweep <= 0) sweep += Math.PI * 2;
  const mid = (angle: number) => ({ x: pocket.x + Math.cos(angle) * pocket.radius, z: pocket.z + Math.sin(angle) * pocket.radius });
  if (!wanted(mid(a1 + sweep / 2))) {
    sweep -= Math.PI * 2;
  }
  a2 = a1 + sweep;
  const segments = Math.max(6, Math.ceil(Math.abs(sweep) / (Math.PI / 24)));
  return Array.from({ length: segments + 1 }, (_, index) => mid(a1 + (sweep * index) / segments));
}

/** The arc of a pocket's rim that lies in the rail (outside the bed), for the brass/leather trim. */
export function pocketRim(pocket: Pocket): Point[] {
  const outline = pocketedRectangle(BED_HALF_X, BED_HALF_Z, [pocket], "merge", 0.005);
  return outline.filter((p) => Math.abs(Math.hypot(p.x - pocket.x, p.z - pocket.z) - pocket.radius) < 1e-6);
}

/** Total length of a polyline. */
export function pathLength(points: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(points[index]!.x - points[index - 1]!.x, points[index]!.z - points[index - 1]!.z);
  }
  return length;
}

/** The point at distance `s` along a polyline, and the direction of travel there. */
export function pointAlong(points: readonly Point[], s: number): { point: Point; direction: Point } {
  let remaining = Math.max(0, s);
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1]!;
    const to = points[index]!;
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const direction = { x: (to.x - from.x) / length, z: (to.z - from.z) / length };
    if (remaining <= length || index === points.length - 1) {
      const t = Math.min(remaining, length);
      return { point: { x: from.x + direction.x * t, z: from.z + direction.z * t }, direction };
    }
    remaining -= length;
  }
  const last = points[points.length - 1]!;
  return { point: last, direction: { x: 0, z: -1 } };
}

/** The ball's spot: left of centre, level with the foot spot. */
export const BALL_START: Point = { x: -8.5, z: 10 };

/** The far left corner pocket, which the shot pots the ball into. */
export const TARGET_POCKET = POCKETS.find((pocket) => pocket.x < 0 && pocket.z < 0)!;

/**
 * The shot: along the left rail, through the middle of the far corner's
 * mouth (clear of both jaws), then into the pocket.
 */
export const SHOT_PATH: readonly Point[] = [
  BALL_START,
  { x: -(PLAY_HALF_X - CORNER_MOUTH / 2) + 0.1, z: -(PLAY_HALF_Z - CORNER_MOUTH / 2) + 0.1 },
  { x: TARGET_POCKET.x, z: TARGET_POCKET.z },
];
