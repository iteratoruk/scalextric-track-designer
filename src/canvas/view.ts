import type { Rect } from "../layout/bounds";
import type { Vec } from "../types";

/** The view after dragging the canvas by `px` screen pixels: the track under the
 *  cursor stays under it. */
export function panned(view: Rect, px: Vec, pxPerMm: number): Rect {
  return { ...view, x: view.x - px.x / pxPerMm, y: view.y - px.y / pxPerMm };
}
