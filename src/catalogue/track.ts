import type { StraightEdge, Vec } from "../types";

/** Sport track width in mm. The bends nest concentrically (each radius's outer
 *  edge is the next radius's inner edge: 214 / 370 / 526 / 682 mm), so this is
 *  also the radial pitch between R1–R4. Source: the official Scalextric Track
 *  Designer models and the Scalextric track-sections sheet. */
export const TRACK_WIDTH = 156;

/** How far each slot runs from the centre line of ordinary track, in mm.
 *  Measured, like the hairpin's below, from the official Track Designer models. */
export const SLOT_OFFSET = 39;

/** In the C8201 hairpin both slots run towards the outside of the bend. The
 *  outer one stays at SLOT_OFFSET; the inner one is only this far inside the
 *  centre line. The C8246 chicanes bring it across and back. */
export const HAIRPIN_INNER_SLOT = 7.5;

/** A lane's metalwork: two 5 mm rails with a 5 mm slot between them. Judged from
 *  product photographs; only the drawing depends on it. */
export const RAIL_WIDTH = 15;

/** Eases 0 to 1, level at both ends, so a lane that changes sides leaves each end
 *  of its piece in line with the next. */
export const smooth = (t: number) => t * t * (3 - 2 * t);

/** Both edges of a straight piece of track running between two points. */
export function edgesBetween(a: Vec, b: Vec): [StraightEdge, StraightEdge] {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const heading = (p: Vec, q: Vec) => (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
  return [
    { from: a, angle: heading(a, b), length },
    { from: b, angle: heading(b, a), length },
  ];
}
