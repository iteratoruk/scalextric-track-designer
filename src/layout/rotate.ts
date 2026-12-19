import { rotate, worldConnector } from "../canvas/snap";
import type { Placed, Track, Vec } from "../types";
import { componentOf, movingWith } from "./component";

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
  return turned(track, new Set(componentOf(track.pieces, uid)), pivotOf(selected), deltaDeg);
}

function turned(track: Track, turning: Set<string>, pivot: Vec, deltaDeg: number): Track {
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

/** The same for several pieces at once. If they aren't all joined together they turn
 *  about the middle of them all, so that they keep their places among each other. */
export function rotateTogether(track: Track, uids: string[], deltaDeg: number): Track {
  const free = uids.filter((uid) => track.pieces.some((p) => p.uid === uid && !p.host));
  if (free.length === 0) return track;
  const turning = new Set(movingWith(track.pieces, free));
  if (turning.size === componentOf(track.pieces, free[0]!).length) return rotateLayout(track, free[0]!, deltaDeg);
  const places = track.pieces.filter((p) => turning.has(p.uid)).map((p) => p.pos);
  const mean = (axis: "x" | "y") => places.reduce((sum, p) => sum + p[axis], 0) / places.length;
  return turned(track, turning, { x: mean("x"), y: mean("y") }, deltaDeg);
}

/** The lowest-numbered joined end, which stays put as the layout turns, so
 *  turning back retraces the same path. A free piece turns about its origin. */
function pivotOf(piece: Placed): Vec {
  const joined = piece.mates.findIndex((m) => m !== null);
  return joined === -1 ? piece.pos : worldConnector(piece, joined).pos;
}
