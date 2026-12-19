import { rotate } from "../canvas/snap";
import { getDef } from "../catalogue";
import { area, cut } from "../catalogue/shape";
import type { Placed, Track, Vec } from "../types";
import { worldBounds, type Rect } from "./bounds";
import { outsideRoom, roomBounds, type Region } from "./room";

/** A piece that doesn't fit in the room, and the parts of it that are outside. */
export type Misfit = { uid: string; outline: Vec[][]; outside: Vec[][] };

/** How far a piece can reach past a wall and still count as fitting, in mm. One
 *  joint's flex swings the end of the longest straight, laid along a wall, by
 *  about this much. */
const SLACK_MM = 3;

/** The pieces that cross a wall, or lie outside the room or over a gap in it. */
export function misfits(track: Track): Misfit[] {
  const regions = outsideRoom(track.room);
  return track.pieces.flatMap((piece) => {
    const { x, y, w, h } = worldBounds(piece);
    const near = regions.some((r) => x + w > r.left && x < r.right && y + h > r.top && y < r.bottom);
    if (!near) return []; // most pieces, and quick to tell
    const outline = worldOutline(piece);
    if (within(outline, regions, SLACK_MM).length === 0) return [];
    return [{ uid: piece.uid, outline, outside: within(outline, regions, 0) }];
  });
}

/** A placed piece's outline, in room coordinates. */
export function worldOutline(piece: Placed): Vec[][] {
  return getDef(piece.defId).outline.map((shape) =>
    shape.map((p) => {
      const r = rotate(p, piece.rotation);
      return { x: piece.pos.x + r.x, y: piece.pos.y + r.y };
    }),
  );
}

/** The parts of some shapes that lie in any of these regions, each first drawn in
 *  by `inset` on every side. */
function within(shapes: Vec[][], regions: Region[], inset: number): Vec[][] {
  return shapes.flatMap((shape) =>
    regions
      .map(({ left, right, top, bottom }) => {
        const sides = [
          (p: Vec) => p.x - (left + inset),
          (p: Vec) => right - inset - p.x,
          (p: Vec) => p.y - (top + inset),
          (p: Vec) => bottom - inset - p.y,
        ];
        return sides.reduce((part, side) => (part.length === 0 ? part : cut(part, side)), shape);
      })
      .filter((part) => area(part) > 1),
  );
}

/** The box a picture of the layout has to show: the room, and any piece that
 *  reaches outside it. */
export function pictureBounds(track: Track): Rect {
  const { x, y, w, h } = roomBounds(track.room);
  const points = [{ x, y }, { x: x + w, y: y + h }, ...misfits(track).flatMap((m) => m.outline.flat())];
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  return { x: left, y: top, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
}
