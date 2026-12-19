import type { Vec } from "../types";

/** How far the pointer must travel before a press becomes a drag. It is a
 *  distance on screen, because it allows for an unsteady hand, not for anything
 *  about the track: in millimetres, one pixel of jitter would count as a drag
 *  when zoomed out. */
export const DRAG_THRESHOLD_PX = 4;

/** Whether a press at `start` has become a drag at `now` (screen pixels). */
export function isDrag(start: Vec, now: Vec): boolean {
  return Math.hypot(now.x - start.x, now.y - start.y) >= DRAG_THRESHOLD_PX;
}
