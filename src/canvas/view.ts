import type { Rect } from "../layout/bounds";
import type { Vec } from "../types";

/** Two fingers on the canvas, in screen pixels. */
export type Pinch = [Vec, Vec];

const middle = ([a, b]: Pinch): Vec => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const spread = ([a, b]: Pinch) => Math.max(20, Math.hypot(a.x - b.x, a.y - b.y));

/** What two fingers do as they move: shift the view by `px`, then scale how much of
 *  the track is in it by `scale`, about the point midway between them. */
export function pinched(from: Pinch, to: Pinch): { px: Vec; scale: number; about: Vec } {
  const [a, b] = [middle(from), middle(to)];
  return { px: { x: b.x - a.x, y: b.y - a.y }, scale: spread(from) / spread(to), about: b };
}

/** The view after dragging the canvas by `px` screen pixels: the track under the
 *  cursor stays under it. */
export function panned(view: Rect, px: Vec, pxPerMm: number): Rect {
  return { ...view, x: view.x - px.x / pxPerMm, y: view.y - px.y / pxPerMm };
}
