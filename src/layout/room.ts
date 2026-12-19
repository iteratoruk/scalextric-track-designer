import type { RoomRect, Vec } from "../types";
import type { Rect } from "./bounds";

/** Rectangles drawn for the room snap to this, in mm. */
export const ROOM_GRID_MM = 50;

export function rectangularRoom(w: number, h: number): RoomRect[] {
  return [{ op: "add", x: 0, y: 0, w, h }];
}

/** The room a new layout starts with. */
export const defaultRoom = () => rectangularRoom(4000, 3000);

/**
 * Adds a rectangle to the room. The first one drawn on an empty canvas replaces
 * the default room, as it describes the real one; once there is track down, or
 * the room has been drawn, it adds to what is there. A rectangle that wouldn't
 * change the room's shape isn't recorded.
 */
export function addToRoom(room: RoomRect[], rect: Rect, hasTrack: boolean): RoomRect[] {
  const added: RoomRect = { op: "add", ...rect };
  if (!hasTrack && same(room, defaultRoom())) return [added];
  const bigger = [...room, added];
  return same(roomOutline(bigger), roomOutline(room)) ? room : bigger;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The rectangle between two dragged corners, snapped to the grid, or null if
 *  it has no area. */
export function drawnRect(a: Vec, b: Vec): Rect | null {
  const snap = (v: number) => Math.round(v / ROOM_GRID_MM) * ROOM_GRID_MM;
  const [x0, x1] = [snap(a.x), snap(b.x)].sort((p, q) => p - q) as [number, number];
  const [y0, y1] = [snap(a.y), snap(b.y)].sort((p, q) => p - q) as [number, number];
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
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

/**
 * The outlines of the combined shape, each a loop of corners: one round the
 * room, one for each separate part, and one round any gap enclosed by it.
 *
 * The rectangles' edges cut the plane into cells, each wholly in or out of the
 * room. The outline is the edges between an inside cell and an outside one,
 * walked with the room always on the right.
 */
export function roomOutline(room: RoomRect[]): Vec[][] {
  const cuts = (values: number[]) => [...new Set(values)].sort((a, b) => a - b);
  const xs = cuts(room.flatMap((r) => [r.x, r.x + r.w]));
  const ys = cuts(room.flatMap((r) => [r.y, r.y + r.h]));
  const inside = (i: number, j: number) => {
    if (i < 0 || j < 0 || i >= xs.length - 1 || j >= ys.length - 1) return false;
    const x = (xs[i]! + xs[i + 1]!) / 2;
    const y = (ys[j]! + ys[j + 1]!) / 2;
    return room.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  };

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
