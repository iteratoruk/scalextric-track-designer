import type { RoomRect, Vec } from "../types";
import type { Rect } from "./bounds";

/** Corners drawn for the room snap to this, in mm, or to the finer step for
 *  walls that don't fall on it. */
export const ROOM_GRID_MM = 50;
export const FINE_ROOM_GRID_MM = 10;

export function rectangularRoom(w: number, h: number): RoomRect[] {
  return [{ op: "add", x: 0, y: 0, w, h }];
}

/** The room a new layout starts with. */
export const defaultRoom = () => rectangularRoom(4000, 3000);

/**
 * Adds a rectangle to the room. One already inside the room adds nothing, so isn't
 * recorded, unless the room is still the one a new layout starts with: then it
 * becomes the room, which is how to draw a smaller one.
 */
export function addToRoom(room: RoomRect[], rect: Rect, hasTrack: boolean): RoomRect[] {
  const added: RoomRect = { op: "add", ...rect };
  const larger = ifDifferent(room, [...room, added]);
  return larger === room && isUntouched(room, hasTrack) ? [added] : larger;
}

/** Whether this is still the room a new layout starts with, and nothing is in it. */
export const isUntouched = (room: RoomRect[], hasTrack: boolean) => !hasTrack && same(room, defaultRoom());

/** Cuts a rectangle out of the room. One that would change nothing, or leave no
 *  room at all, is ignored. */
export function removeFromRoom(room: RoomRect[], rect: Rect): RoomRect[] {
  const smaller: RoomRect[] = [...room, { op: "remove", ...rect }];
  return roomOutline(smaller).length === 0 ? room : ifDifferent(room, smaller);
}

const ifDifferent = (before: RoomRect[], after: RoomRect[]) =>
  same(roomOutline(after), roomOutline(before)) ? before : after;

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A dragged corner, snapped to the grid. */
export function snapCorner(p: Vec, fine: boolean): Vec {
  const step = fine ? FINE_ROOM_GRID_MM : ROOM_GRID_MM;
  return { x: Math.round(p.x / step) * step, y: Math.round(p.y / step) * step };
}

/** The rectangle with these opposite corners, or null if it has no area. */
export function rectBetween(a: Vec, b: Vec): Rect | null {
  const rect = {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
  return rect.w > 0 && rect.h > 0 ? rect : null;
}

/** The upright box round the whole room. Its top-left is the room's corner,
 *  which the rulers and grid measure from. */
export function roomBounds(room: RoomRect[]): Rect {
  const points = roomOutline(room).flat();
  if (points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** The rectangles' edges cut the plane into cells, each wholly in or out of the
 *  room. Cell (i, j) starts at xs[i], ys[j]. */
function cells(room: RoomRect[]) {
  const cuts = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const xs = cuts(room.flatMap((r) => [r.x, r.x + r.w]));
  const ys = cuts(room.flatMap((r) => [r.y, r.y + r.h]));
  const inside = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const x = (xs[i]! + xs[i + 1]!) / 2;
    const y = (ys[j]! + ys[j + 1]!) / 2;
    // Applied in order, so the last rectangle to cover a cell decides.
    let isIn = false;
    for (const r of room) {
      if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) isIn = r.op === "add";
    }
    return isIn;
  };
  return { xs, ys, inside };
}

/** An upright rectangle that can go on for ever. */
export type Region = { left: number; right: number; top: number; bottom: number };

/** Everywhere that isn't room, gaps in it included, as regions side by side. */
export function outsideRoom(room: RoomRect[]): Region[] {
  const { xs, ys, inside } = cells(room);
  const regions: Region[] = [];
  for (let j = -1; j < ys.length; j++) {
    let open: Region | null = null; // the one being widened along this row
    for (let i = -1; i < xs.length; i++) {
      const right = xs[i + 1] ?? Infinity;
      if (inside(i, j)) open = null;
      else if (open) open.right = right;
      else {
        open = { left: xs[i] ?? -Infinity, right, top: ys[j] ?? -Infinity, bottom: ys[j + 1] ?? Infinity };
        regions.push(open);
      }
    }
  }
  return regions;
}

/**
 * The outlines of the combined shape, each a loop of corners: one round the
 * room, one for each separate part, and one round any gap enclosed by it.
 *
 * The outline is the edges between an inside cell and an outside one,
 * walked with the room always on the right.
 */
export function roomOutline(room: RoomRect[]): Vec[][] {
  const { xs, ys, inside } = cells(room);

  type Edge = { from: Vec; to: Vec };
  const edges: Edge[] = [];
  for (let j = 0; j < ys.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      if (!inside(i, j)) continue;
      const [l, r, t, b] = [xs[i]!, xs[i + 1]!, ys[j]!, ys[j + 1]!];
      if (!inside(i, j - 1)) edges.push({ from: { x: l, y: t }, to: { x: r, y: t } });
      if (!inside(i + 1, j)) edges.push({ from: { x: r, y: t }, to: { x: r, y: b } });
      if (!inside(i, j + 1)) edges.push({ from: { x: r, y: b }, to: { x: l, y: b } });
      if (!inside(i - 1, j)) edges.push({ from: { x: l, y: b }, to: { x: l, y: t } });
    }
  }

  const key = (p: Vec) => `${p.x},${p.y}`;
  const from = new Map<string, Edge[]>();
  for (const e of edges) from.set(key(e.from), [...(from.get(key(e.from)) ?? []), e]);
  // Positive when `b` turns right from `a` (y points down).
  const turn = (a: Edge, b: Edge) =>
    (a.to.x - a.from.x) * (b.to.y - b.from.y) - (a.to.y - a.from.y) * (b.to.x - b.from.x);

  const used = new Set<Edge>();
  const loops: Vec[][] = [];
  for (const first of edges) {
    if (used.has(first)) continue;
    const corners: Vec[] = [];
    let edge = first;
    for (;;) {
      used.add(edge);
      // Two loops can touch at a corner; turning right there keeps them apart.
      const next = from.get(key(edge.to))!
        .filter((e) => e === first || !used.has(e))
        .sort((p, q) => turn(edge, q) - turn(edge, p))[0]!;
      if (turn(edge, next) !== 0) corners.push(edge.to);
      if (next === first) break;
      edge = next;
    }
    loops.push([corners[corners.length - 1]!, ...corners.slice(0, -1)]);
  }
  return loops;
}

/** A wall, by how long it is, its middle, and which way is out of the room. */
export type Wall = { length: number; middle: Vec; outward: Vec };

/** The walls whose lengths the room's overall width and height don't give. */
export function wallLengths(room: RoomRect[]): Wall[] {
  const { w, h } = roomBounds(room);
  return roomOutline(room)
    .flatMap((loop) => loop.map((from, i) => ({ from, to: loop[(i + 1) % loop.length]! })))
    .map(({ from, to }) => {
      const along = { x: to.x - from.x, y: to.y - from.y };
      const length = Math.abs(along.x + along.y); // one of them is 0
      return {
        length,
        middle: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
        // The room is on the right, so out is to the left.
        outward: { x: Math.sign(along.y), y: -Math.sign(along.x) || 0 },
      };
    })
    .filter(({ length, outward }) => length !== (outward.x === 0 ? w : h));
}
