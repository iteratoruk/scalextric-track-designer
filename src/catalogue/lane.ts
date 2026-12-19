import type { Lane, Vec } from "../types";

/** Which side of the track a lane is on, as a car drives from the first end to the
 *  second. 0 is the middle, at a single-lane end. */
export type Side = -1 | 0 | 1;
export const [LEFT, MIDDLE, RIGHT]: [Side, Side, Side] = [-1, 0, 1];

/** A lane that runs from one end of a piece to another. */
export function lane(path: string, length: number, from: Side, to: Side = from, ends: [number, number] = [0, 1]): Lane {
  // Sides of an end are told looking out of it, which at the start is backwards.
  const out = from === LEFT ? RIGHT : from === RIGHT ? LEFT : MIDDLE;
  return { path, length, ends: [{ idx: ends[0], side: out }, { idx: ends[1], side: to }] };
}

/** A lane along a line of points. */
export function laneThrough(points: Vec[], from: Side, to: Side = from, ends?: [number, number]): Lane {
  const length = points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y), 0);
  return lane(`M ${points.map((p) => `${p.x} ${p.y}`).join(" L ")}`, length, from, to, ends);
}
