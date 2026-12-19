import { rotate } from "../canvas/snap";
import { getDef } from "../catalogue";
import type { Placed, Track } from "../types";
import { roomBounds } from "./room";

export type Rect = { x: number; y: number; w: number; h: number };

/** Space left around the room when the whole layout is in view (mm). */
const MARGIN = 300;

/** The upright box round a placed piece, in room coordinates. */
export function worldBounds(piece: Placed): Rect {
  const { x, y, w, h } = getDef(piece.defId).bbox;
  const corners = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ].map((c) => {
    const r = rotate(c, piece.rotation);
    return { x: piece.pos.x + r.x, y: piece.pos.y + r.y, w: 0, h: 0 };
  });
  return union(corners);
}

/** The view that shows the whole room, and any piece that lies outside it. */
export function fitView(track: Track): Rect {
  const all = union([roomBounds(track.room), ...track.pieces.map(worldBounds)]);
  return { x: all.x - MARGIN, y: all.y - MARGIN, w: all.w + 2 * MARGIN, h: all.h + 2 * MARGIN };
}

/** The upright box round some others. */
export function union(rects: Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  return {
    x,
    y,
    w: Math.max(...rects.map((r) => r.x + r.w)) - x,
    h: Math.max(...rects.map((r) => r.y + r.h)) - y,
  };
}
