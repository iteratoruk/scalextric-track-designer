import type { Placed, Vec } from "../types";

/** How far the pointer must travel before a press becomes a drag. It is a
 *  distance on screen, because it allows for an unsteady hand, not for anything
 *  about the track: in millimetres, one pixel of jitter would count as a drag
 *  when zoomed out. */
export const DRAG_THRESHOLD_PX = 4;

/** Whether a press at `start` has become a drag at `now` (screen pixels). */
export function isDrag(start: Vec, now: Vec): boolean {
  return Math.hypot(now.x - start.x, now.y - start.y) >= DRAG_THRESHOLD_PX;
}

/** Where pieces being dragged should count as having started, once they have been
 *  turned on the way. A drag moves each from its start by the same amount, so without
 *  this the next move would put them back where they were, but still turned. */
export function turnedInHand(starts: Map<string, Vec>, before: Placed[], after: Placed[]): Map<string, Vec> {
  return new Map(
    [...starts].map(([uid, start]) => {
      const from = before.find((p) => p.uid === uid)?.pos;
      const to = after.find((p) => p.uid === uid)?.pos;
      return [uid, from && to ? { x: start.x + to.x - from.x, y: start.y + to.y - from.y } : start];
    }),
  );
}
