import { rotate, worldConnector } from "../canvas/snap";
import type { Placed, Track, Vec } from "../types";
import { componentOf } from "./component";

/** One press of R or a rotation handle. Every Sport curve turns through a
 *  multiple of 22.5°, so this one step reaches every direction a layout can
 *  face. Turns are relative, never rounded to it: joint flex leaves the pieces
 *  of a closed circuit slightly off. */
export const ROTATE_STEP_DEG = 22.5;

/**
 * Turns a piece, and everything joined to it, by `deltaDeg` clockwise. A joined
 * chain turns as one rigid layout, just as it drags as one, so no joint is
 * broken or strained. A border clipped onto a host doesn't turn: the host fixes
 * its orientation.
 */
export function rotateLayout(track: Track, uid: string, deltaDeg: number): Track {
  const selected = track.pieces.find((p) => p.uid === uid);
  if (!selected || selected.host) return track;
  const pivot = pivotOf(selected);
  const turning = new Set(componentOf(track.pieces, uid));
  return {
    ...track,
    pieces: track.pieces.map((p) => {
      if (!turning.has(p.uid)) return p;
      const r = rotate({ x: p.pos.x - pivot.x, y: p.pos.y - pivot.y }, deltaDeg);
      return {
        ...p,
        pos: { x: pivot.x + r.x, y: pivot.y + r.y },
        rotation: (((p.rotation + deltaDeg) % 360) + 360) % 360,
      };
    }),
  };
}

/** The lowest-numbered joined end, which stays put as the layout turns, so
 *  turning back retraces the same path. A free piece turns about its origin. */
function pivotOf(piece: Placed): Vec {
  const joined = piece.mates.findIndex((m) => m !== null);
  return joined === -1 ? piece.pos : worldConnector(piece, joined).pos;
}
