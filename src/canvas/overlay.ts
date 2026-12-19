import type { Vec } from "../types";

/** Transform for a group drawn in screen pixels and anchored to a point on the
 *  track. It cancels the zoom, so controls stay the same size on screen. */
export function onScreen(at: Vec, pxPerMm: number): string {
  return `translate(${at.x} ${at.y}) scale(${1 / pxPerMm})`;
}
